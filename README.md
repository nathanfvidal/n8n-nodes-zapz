# ZAPZ for n8n

n8n nodes for [ZAPZ](https://usezapz.com), a WhatsApp customer service platform built on the official WhatsApp
Business API from Meta. With these nodes, an n8n workflow receives the messages and events of a phone number connected
to ZAPZ and replies through it.

- **ZAPZ Trigger**: starts the workflow when a message arrives or an event happens on the connection.
- **ZAPZ**: sends text, media, templates and buttons, turns the AI agent on or off in a chat, marks messages as read,
  normalizes phone numbers, sends WhatsApp forms and manages contact labels.

## Installation

In n8n, open **Settings > Community Nodes > Install** and enter `@usezapz/n8n-nodes-zapz`.
Official guide: [Install community nodes](https://docs.n8n.io/integrations/community-nodes/installation/).

## Credentials

1. In ZAPZ, open **Settings**, **API** tab, and create a key for the connection (phone number) n8n will use.
   The key starts with `zap_live_` and belongs to a single connection.
2. In n8n, create a **ZAPZ API** credential with the key (**API Key**) and the connection name as shown in ZAPZ
   (**Instance Name**).
3. Click **Test**: n8n checks the key against the connection status.

## ZAPZ Trigger

Choose the events and activate the workflow. On activation, the node registers an outgoing webhook on the connection,
named `n8n: <workflow name>`; on deactivation, it deletes it. In the ZAPZ **Webhooks** screen it shows the
"Criado pela API" badge.

| Event | When |
| --- | --- |
| Message Received | A text, media or reaction message arrives |
| Message Status | A message status changes (sent, delivered, read, failed) |
| Template Status | A template is approved, rejected or updated |
| Account Update | Something changes in the WhatsApp Business account |
| Phone Number Quality | The phone number quality rating changes |
| AI Agent Handoff | The AI agent hands the chat over to the team |
| New Conversation | A new conversation starts |
| Macro Run | A team member runs a macro with the webhook event action |

With no event selected, the workflow receives all of them except Macro Run.

Every event is signed (`X-Zapz-Signature`, HMAC SHA-256 of `Webhook-Id.Webhook-Timestamp.body`). The node checks the
signature and the timestamp (up to 5 minutes of drift) and answers 401 to anything that did not come from ZAPZ, without
starting the workflow.

The sender number is in `data.from` and the text in `data.message`.

## ZAPZ (actions)

| Resource | Operation | API v2 route |
| --- | --- | --- |
| Message | Send Text | `message/sendText` |
| Message | Send Media | `message/sendMedia` |
| Message | Send Template | `message/sendTemplate` |
| Message | Send Buttons | `message/sendButtons` |
| Chat | Toggle AI Agent | `chat/toggleBot` |
| Chat | Mark as Read | `chat/markMessageAsRead` |
| Contact | Normalize Number | `chat/checkIsWhatsApp` |
| Form | Send | `forms/send` |
| Label | Update | `label/updateLabels` |
| Label | Get Many | `label/getLabels` |

The full API reference is at [usezapz.com/docs](https://usezapz.com/docs). The node can also be used as a tool by an
n8n AI agent.

## Compatibility

Tested on n8n 3.4.3 (2026-12-03), with a real WhatsApp message going through the trigger and answered by Send Text.
Works on connections that use the official WhatsApp Business API from Meta.

## License

[MIT](LICENSE)
