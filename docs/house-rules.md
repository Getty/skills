# House rules

Besides skills, the repo ships the rules every Getty repo with an agent team loads on
every turn — `rules/`, grouped by `bundles/`. A project declares one bundle in
`install.bundles` of its `skilletor.json`; its own `.claude/rules/<prefix>-rules.md` then
holds only what is true there.

| Rule | Holds |
|---|---|
| [engineering-discipline](../rules/engineering-discipline.md) | How to think, change, test and report — for any coding agent |
| [agent-delegation](../rules/agent-delegation.md) | The delegation lock: the main agent delegates, only team agents are spawned, only the release-manager (or the committer the project names) commits, implementers run the targeted tests, the reviewer runs the full suite on the exact candidate before done |
| [publish-gate](../rules/publish-gate.md) | Nothing leaves the machine or speaks in the maintainer's name without a go-ahead; a standing go-ahead covers only its named scope, an approved release goes straight to `main`, a catalog entry pinned to a tag moves only with its `ref` |
| [git-shared-tree](../rules/git-shared-tree.md) | Several agents share one working tree: no stash, reset, checkout/restore, clean, HEAD moves or deleting others' files; only the committer lands work, after the other writers stopped; stage by name, undo only your own edits; isolation in a separate worktree |
| [getty-cpan-release](../rules/getty-cpan-release.md) | CPAN distributions: what is safe to run, why the CPAN state never blocks |
| [board-karr](../rules/board-karr.md) | Working the karr board: always in scope and pushed, claimed cards answer only their claimer, serialized writes, cross-repo tickets |

| Bundle | Contents |
|---|---|
| [house](../bundles/house.yaml) | engineering-discipline, agent-delegation, publish-gate, git-shared-tree |
| [getty-house](../bundles/getty-house.yaml) | house + board-karr, and the skills getty-git-commit-style and getty-git-usage |
| [getty-cpan-dist](../bundles/getty-cpan-dist.yaml) | getty-house + getty-cpan-release, and the skills getty-perl-pod and getty-perl-release-author-getty |

A change here reaches every consuming repo at its next sync — review it like a release.
