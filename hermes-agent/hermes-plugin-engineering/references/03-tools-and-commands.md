# Tools and commands

Choose a model tool for an operation the agent may select, a session slash command for an explicit user's action, and a CLI subcommand for setup or multi-option administration. These entry points have different invocation and identity contexts.

The [native plugin API](https://github.com/NousResearch/hermes-agent/blob/a6d60eda2aa6d0bf59189a79647ca8e35600a141/hermes_cli/plugins_context.py) supplies `register_tool`, `register_command`, `register_cli_command`, and `dispatch_tool`. Built-in development in `tools/` is a separate core contribution path.

## Complete minimal tool plugin

Put the manifest from [discovery](02-discovery-and-manifests.md) beside this original `__init__.py` example:

```python
import json

SCHEMA = {
    "name": "text_metrics_count",
    "description": "Count characters and whitespace-separated words in supplied text.",
    "parameters": {
        "type": "object",
        "properties": {"text": {"type": "string", "maxLength": 20000}},
        "required": ["text"],
        "additionalProperties": False,
    },
}

def count_text(args, **kwargs):
    value = args.get("text")
    if not isinstance(value, str) or len(value) > 20000:
        return json.dumps({"ok": False, "error": "text must be at most 20000 characters"})
    return json.dumps({
        "ok": True,
        "characters": len(value),
        "words": len(value.split()),
    })

def register(ctx):
    ctx.register_tool(
        name="text_metrics_count",
        toolset="text_metrics",
        schema=SCHEMA,
        handler=count_text,
    )
    ctx.register_command(
        "textmetrics",
        handler=lambda raw: count_text({"text": raw}),
        description="Count characters and words in supplied text.",
    )
```

The schema description is what the model sees. Handler validation remains necessary even if the model or an upstream JSON-schema validator checks input. This example has no I/O, secrets, side effects, or dependencies; it establishes a narrow baseline.

For an asynchronous handler, check the installed `register_tool(..., is_async=True)` contract. Do not return a coroutine accidentally from a synchronous registration.

Signature at the pin: `register_tool(name, toolset, schema, handler, check_fn=None, requires_env=None, is_async=False, description="", emoji="", override=False, default_platforms=())` (`hermes_cli/plugins_context.py:282-325`). It returns `None` and logs a warning when the name belongs to another toolset and `override` is not set; `override=True` also needs `plugins.entries.<id>.allow_tool_override: true`. A plugin toolset is on for every platform until the user saves a choice in `hermes tools`; `default_platforms` limits that default.

## What the handler receives and how long it may run

- **Context kwargs.** The model-tool path passes `task_id`, `session_id`, `conversation_id`, `turn_id`, `user_task` and a few more (`tools/calls.py:242-255`), filtered to the names the handler's signature declares (`tools/registry.py:1028-1031`); `parent_agent` arrives only through `ctx.dispatch_tool`. These come from the host, not from the model: a `session_id` the model puts into the arguments stays in `args`. Take the calling session from the kwarg, never from arguments.
- **Deadline.** One call gets `timeouts.tools.sequential_call`, else `timeouts.tools.concurrent_batch`, default **420 s** (`agent/tool_executor.py:148`, `:869-875`). `ctx.register_tool` has no parameter for a longer one. Return a handle and a status before the deadline instead of blocking.
- **Stop.** A sync handler runs on a worker thread; `/stop` sets that thread's interrupt bit and abandons the call after a 3 s grace (`agent/tool_executor.py:986-992`). A long handler polls `tools.context.is_interrupted()` (`tools/context.py:118`, formerly `tools/interrupt.py`; not a documented plugin API) at least once a second.

## Production operation design

Define input limits, error categories, deadlines, cancellation, idempotency keys, and output bounds before adding network/file actions. Return machine-readable errors that distinguish refused, unavailable, failed, and successful outcomes. Do not turn a partial write into success.

Use `check_fn` and declared environment requirements for availability, while keeping probes passive. Missing credentials should produce a setup instruction, not silent substitution of another account.

## Commands

The [CLI extension guide](https://hermes-agent.nousresearch.com/docs/developer-guide/extending-the-cli) describes terminal subcommands. A session `register_command` handler accepts the raw argument string and may be async; `args_hint` gives adapters such as Discord an argument field, and `busy_policy="dispatch"` lets it run while a turn is running (`hermes_cli/plugins_context.py:510-538`). A `register_cli_command` setup function builds an argparse parser; the handler receives its Namespace. Built-in command names take precedence.

When a command needs host tool execution, prefer `ctx.dispatch_tool(name, args)` over direct imports of private dispatch helpers. Verify inherited workspace/model behavior on the target surface. A raw SDK handler is outside this path; gateway command authorization does not automatically protect it.

For child-agent orchestration, consult the explicit lifecycle service in [state and lifecycle](06-state-and-lifecycle.md) rather than assuming a command handler always has a live parent agent.

