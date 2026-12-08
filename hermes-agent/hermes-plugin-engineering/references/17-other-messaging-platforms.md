# Other messaging platforms

Each channel has its own guide under `website/docs/user-guide/messaging/` (find it with skill `hermes-agent-docs`) and its adapter under `plugins/platforms/<name>/`. Read both for the target build rather than transferring Telegram settings to another platform. The differences that change an extension's design:

- **Slack** identity includes the team/workspace ID; slash commands and Block Kit callbacks are different entry points.
- **WhatsApp** has two unrelated adapters: a linked-device Node bridge (`whatsapp`, Hermes owns pairing and bridge lifecycle) and the Meta Cloud API (`whatsapp_cloud`, webhook authentication, message-window and template rules).
- **Signal** runs through an external signal-cli daemon whose availability and account storage Hermes does not own.
- **Discord** needs intents, role/channel permissions and thread identity checked per guild.

Live calls and file sending can require permissions beyond basic text.

## Choose the lowest necessary layer

Reuse a platform's configuration for mentions, allowed users, channel-specific model/prompt behavior, and voice settings when available. Reuse session commands for explicit user actions. Add a native handler for unsupported channel events. Build a new adapter only for an unrepresented transport.

For a business integration independent of chat transport, put the operation behind a tool/backend service and expose thin channel-specific presentation. This avoids separate implementations of the same authorization and idempotency in Telegram, Slack, and Desktop.

## Cross-channel identity

Do not equate matching display names, email-like strings, or phone formatting with a shared identity. Require an explicit mapping if a workflow needs continuity across services. Use workspace/team IDs as part of Slack identity; preserve group/thread scopes elsewhere.

Chat visibility, agent tool permissions, and access to an external business system are separate. A user admitted to Slack chat does not automatically have the right to administer the backend service.

## Format and delivery fallback

Design one semantic outcome and several presentation adapters: text summary, structured attachment, button where supported, or link to an authenticated UI. Keep the necessary action accessible when rich UI is unavailable.

Test rate limits, message-length splitting, attachment limits, edit/reaction permissions, missing native APIs, network loss, and delivery acknowledgement. Avoid a universal “send any object to any platform” abstraction that silently discards unsupported fields.

