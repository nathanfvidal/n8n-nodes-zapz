# ZAPZ for n8n

n8n nodes for [ZAPZ](https://usezapz.com), a WhatsApp customer service platform built on the official WhatsApp
Business API from Meta. With these nodes, an n8n workflow receives the messages and events of a phone number connected
to ZAPZ and replies through it.

- **ZAPZ Trigger**: starts the workflow when a message arrives or an event happens on the connection.
- **ZAPZ**: sends text, media, templates, buttons, lists, polls, locations, contacts and link buttons, reacts to
  messages, reads the chat history and downloads media, shows typing, turns the AI agent on or off in a chat, marks
  messages as read, normalizes phone numbers, sends WhatsApp forms and reads their responses, lists templates and
  manages contact labels.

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
"Criado pela API" (Created by API) badge.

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
| Message | Send List | `message/sendList` |
| Message | Send Poll | `message/sendPoll` |
| Message | Send Location | `message/sendLocation` |
| Message | Send Contact | `message/sendContact` |
| Message | Send Link Button | `message/sendCTAUrl` |
| Message | React | `message/sendReaction` |
| Message | Get Many | `chat/findMessages` |
| Message | Get Media | `chat/getBase64FromMediaMessage` |
| Message | Delete (QR Code connections only) | `chat/deleteMessage` |
| Chat | Send Typing | `chat/sendPresence` |
| Chat | Toggle AI Agent | `chat/toggleBot` |
| Chat | Mark as Read | `chat/markMessageAsRead` |
| Chat | Assign | `chat/assign` |
| Chat | Unassign | `chat/assign` |
| Chat | Transfer to Team | `chat/transfer` |
| Chat | Set Priority | `chat/setPriority` |
| Chat | End Support | `chat/endSupport` |
| Contact | Normalize Number | `chat/checkIsWhatsApp` |
| Contact | Create | `contacts/create` |
| Contact | Get | `contacts/get` |
| Contact | Get Many | `contacts/list` |
| Contact | Update | `contacts/update` |
| Contact | Delete | `contacts/delete` |
| Contact | Merge | `contacts/merge` |
| Contact | Import | `contacts/import` |
| Form | Send | `forms/send` |
| Form | Get Many | `forms/list` |
| Form | Get Responses | `forms/responses` |
| Label | Update | `label/updateLabels` |
| Label | Get Many | `label/getLabels` |
| Label | Create | `tags/create` |
| Label | Rename | `tags/update` |
| Label | Delete | `tags/delete` |
| Template | Get Many | `business/getTemplates` |
| Deal | Create | `crm/createDeal` |
| Deal | Get | `crm/getDeal` |
| Deal | Get Many | `crm/listDeals` |
| Deal | Update | `crm/updateDeal` |
| Deal | Move | `crm/moveDeal` |
| Deal | Get Stages | `crm/listStages` |
| Deal | Get Report | `crm/report` |
| Task | Create | `crm/createTask` |
| Task | Update | `crm/updateTask` |
| Task | Get Many | `crm/listTasks` |
| Task | Delete | `crm/deleteTask` |
| Appointment | Get Free Slots | `agenda/availableSlots` |
| Appointment | Create | `agenda/create` |
| Appointment | Reschedule | `agenda/reschedule` |
| Appointment | Cancel | `agenda/cancel` |
| Appointment | Set Attendance | `agenda/attendance` |
| Appointment | Get Many | `agenda/listAppointments` |
| AI Agent | Get Many | `agent/list` |
| AI Agent | Get, Get Models, Set Active, Update | `agent/get`, `agent/listModels`, `agent/setActive`, `agent/update` |
| Knowledge Base | Create, Add Text, Get, Get Many, Link to Agent, Unlink From Agent | `knowledge/*` |
| Workflow | Get, Get Many, Set Active, Run, Get Executions | `workflow/*` |
| Quick Reply | Create, Get Many, Update, Delete | `quickReplies/*` |
| Team | Get Members, Get Teams | `team/list` |
| Note | Create, Get Many | `notes/create`, `notes/list` |
| Macro | Get Many, Run | `macros/list`, `macros/run` |
| Pix Charge | Create, Get Many, Mark as Paid, Cancel | `pix/charge`, `pix/list`, `pix/markPaid`, `pix/cancel` |
| Link | Create Campaign Link, Create Redirect Link, Get Many, Get Stats, Update, Delete | `links/*` |
| Product | Create, Get Many, Update, Delete (SKU, stock, purchase URL, custom fields) | `products/*` |
| Media | Upload, Get Many, Delete | `media/*` |
| Form | Create, Get, Update, Validate, Publish | `forms/create`, `forms/get`, `forms/update`, `forms/validate`, `forms/publish` |
| Cadence | Get, Get Many, Enroll, Unenroll | `cadence/*` |
| Auto Reply | Get, Update | `autoReply/*` |
| Follow-Up | Get Settings, Update Settings, Get Queue, Dismiss | `followUp/*` |
| Notification | Get Many, Mark as Read | `notifications/*` |
| Metric | Get Overview | `metrics/overview` |
| Backup | Export | `backup/export` |
| Ad Spend | Set, Get Many, Delete | `ads/*` |
| Training | Get Summary, Mark Error, Dismiss Error, Update Gap | `training/*` |
| AI Agent | Get Voice, Set Voice Mode, Set Tool Active | `agent/getVoice`, `agent/setVoiceMode`, `agent/setToolActive` |
| Contact | Get Suggestions, Decide Suggestion | `contacts/suggestions`, `contacts/decideSuggestion` |
| CSAT | Get Many, Get Summary | `csat/list` |
| Integration | Get Many, Get Activity | `integrations/list`, `integrations/activity` |
| Custom Field | Create, Get Many, Update, Delete (contact, deal or product) | `fields/*` |
| Segment | Create, Get, Get Many, Get Contacts, Update, Delete | `segments/*` |
| Panel Name | Get, Set (catalog key: `aba.produtos`) | `account/getLabels`, `account/setLabels` |
| Agent Nucleo | Create, Get Many, Update, Delete, Add Agent, Remove Agent, Set Agent Memory, Use Own Memory Only | `nucleo/*` |
| Message | Send Audio, Send Sticker | `message/sendAudio`, `message/sendSticker` |
| Message | Send Product, Send Catalog, Send Flow | `message/sendProduct`, `message/sendCatalog`, `message/sendFlow` |
| Message | Send Verification Code | `message/sendOtp` |
| Message | Send Drip Sequence | `message/sendDrip` |
| Message | Send Correction | `chat/updateMessage` |
| Chat | Archive, Get Many, Get Profile Picture, Update | `chat/archiveChat`, `chat/findContacts`, `chat/fetchProfilePictureUrl`, `chat/updateConversation` |
| Deal | Get Custom Fields | `crm/listCustomFields` |
| Template | Create, Delete | `business/createTemplate`, `business/deleteTemplate` |
| Business Account | Get Profile, Update Profile, Get Phone Numbers, Get Usage, Get Analytics | `business/*` |
| Campaign | Create, Add Contacts, Get, Get Many, Start, Pause, Delete | `campaign/*` |
| Group | Get, Get Many, Get Participants | `group/findGroupInfos`, `group/fetchAllGroups`, `group/fetchParticipants` |
| Connection | Get Many, Get State | `instance/fetchInstances`, `instance/connectionState` |

A poll with up to 3 short options arrives as reply buttons; with 4 to 10 options it arrives as a list. The customer's
choice comes back in the trigger with the ID `poll_0`, `poll_1` and so on, in the order of the options. The official
WhatsApp Business API does not delete sent messages, so Delete answers with an error on those connections.

Every send operation has Reply Handling: pick the AI agent of the connection from a list (filled by `agent/list`) or
send the reply to the team. Stages, calendars and service types are also picked from lists. Moving a deal to a won or
lost stage closes it; a lost reason is one of the reasons used in the ZAPZ CRM. Dates and times of appointments need a
time zone (for example `2026-12-10T08:00:00-03:00`); a taken time fails with the next free times in the error.

Assign greets the customer as the inbox does and End Support sends the goodbye (and the satisfaction survey if
asked), then hands the chat back to the AI agent. Team members, teams, labels, quick replies and macros are picked from
lists. A Pix charge sends the customer the QR code and the copy and paste code; it needs the Pix key set in ZAPZ and the
24-hour window open. Use an Idempotency Key to repeat a charge request without charging twice.

Updating an AI agent publishes the change right away; turn Publish off to keep it as a draft for review in ZAPZ. A
model is set with the AI connection and model IDs listed by Get Models. Workflow Run starts a ZAPZ workflow (not an n8n
one) for a customer on WhatsApp, at its external start block; the workflow must be on, and Data reaches it as values.

Products, media, auto reply and follow-up settings, backup and ad spend changes need the account owner key. Enrolling in
a cadence sends its first step after the step delay, through the connection number.

The official API does not edit sent messages: Send Correction sends the corrected text quoting the original message,
and it counts as a new message. Send Verification Code needs an approved authentication template. Send Product and Send
Catalog need a catalog linked in the Meta Commerce Manager, and Send Flow a published WhatsApp Flow. Update Profile needs
the token of the connection to have permission to manage the WhatsApp Business account. Groups work on QR Code
connections only.

The full API reference is at [usezapz.com/docs](https://usezapz.com/docs). The node can also be used as a tool by an
n8n AI agent.

## External agent example

[`examples/external-agent-ai-agent.json`](examples/external-agent-ai-agent.json) is a workflow to import in n8n
(**Workflows > Import from File**). It makes an n8n AI Agent answer the WhatsApp chats of a ZAPZ connection, using the
ZAPZ "Agente externo" (external agent) mode: ZAPZ sends a signed POST for every customer message and reads the reply.

1. **ZAPZ Webhook** receives the POST, with Raw Body on and Respond set to "Using Respond to Webhook Node".
2. **Verify signature** (Code) checks `X-Zapz-Signature`: `sha256=` plus the HMAC SHA-256, in hex, of
   `Webhook-Id.Webhook-Timestamp.raw body`, with the `zx_ext_` key, and refuses anything older than 5 minutes.
   A request that fails the check gets 401 from **Reject (401)**.
3. **AI Agent** gets the message text, the contact, the funnel stage, the labels and the last messages of the chat.
4. **Build reply** and **Reply to ZAPZ** return `{ "texto": [...], "acoes": [...] }`. When the agent ends its answer
   with `[HANDOFF]`, the reply carries the `transferir_para_humano` action and ZAPZ hands the chat to the team.

Setup: activate the workflow, paste its Production URL in ZAPZ (**Agente de IA > Tipo de agente > Agente externo**),
generate the key there, paste it into `SECRET` in **Verify signature**, add your chat model credential and click
**Testar** in ZAPZ. On self-hosted n8n, allow the crypto module with `NODE_FUNCTION_ALLOW_BUILTIN=crypto`.

ZAPZ waits up to 25 seconds. For a slower agent, answer 202 right away and send the reply within 5 minutes with the
ZAPZ node (Message > Send Text, number in `{{ $json.body.contato.telefone }}`). The full contract, with every field,
action and limit, is at [usezapz.com/docs/agente-externo](https://usezapz.com/docs/agente-externo).

## Pagination

Every list operation (Get Many and the other lists, such as Get Activity, Get Suggestions and Get Contacts of a segment)
has Return All and Limit. With Return All on, the node follows the pages of the ZAPZ API itself and returns every item;
with it off, Limit sets how many items come back. There is no offset to copy from one run to the next.

Training > Get Summary is not a list: it always returns a single summary item. Its "Errors and Questions per List" filter
only sets how many of the latest open errors and unanswered questions that summary includes. CSAT > Get Summary is also
a single item, with the number of answers, the average and the distribution of the period.

## Official and QR Code connections

ZAPZ has two kinds of connection: the official WhatsApp Business API from Meta, and an unofficial connection by QR Code.
The kind comes from the API key: each key belongs to one connection, so the kind of the key is the kind of the
connection. The credential, the nodes and the operations are the same for both. To use the other kind, create a key for
that connection and put it in the credential.

On a QR Code connection, the operations that exist only on the official Meta API are refused by ZAPZ with HTTP 403 and
the code `so_api_oficial`. The node stops with a clear message (in Portuguese, like the ZAPZ API) that says what is not
available and to use a key of an official connection, and shows only the code, not the raw response. These operations
are refused on a QR Code connection:

| Resource | Operation |
| --- | --- |
| Message | Send Template |
| Message | Send Verification Code (code by template) |
| Template | Create, Delete and Get Many |
| Campaign | Create (a campaign sends an approved template) |
| Form | Send, when the form reads live data |

Send Flow also needs the official API, since a Flow form is a Meta feature. Everything else runs the same on both
kinds, and QR Code connections add groups (create, invite link, participants, rules, leave) and deleting
a sent message. Check `message/sendFlow` on a QR Code connection before relying on it.

## Compatibility

Tested on n8n 3.4.3 (2026-12-03), with a real WhatsApp message going through the trigger and answered by Send Text.
Version 0.4.0 was tested on n8n 3.4.3 (2026-12-04), with every new operation run against a real phone.
Works on connections that use the official WhatsApp Business API from Meta and on QR Code connections (see above for what the QR Code kind refuses).

## License

[MIT](LICENSE)
