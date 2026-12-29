# Changelog

## 0.15.1

- Use an English catalog label in the Panel Name example. Includes the catalog changes from 0.15.0.

## 0.15.0 (unpublished)

- Product creation and updates now support SKU, stock quantity, purchase URL and custom field values. Custom Field can create and list product definitions. Panel Name documents the catalog key, `aba.produtos`.

- QR Code (unofficial) connections: the kind of connection comes from the API key, and the operations are the same. What exists only on the official Meta API (Send Template, Send Verification Code, Template Create, Delete and Get Many, Campaign Create, and Form Send for forms that read live data) is refused by ZAPZ with HTTP 403 and the code `so_api_oficial` on a QR Code connection. The node now shows that refusal as a clear message in Portuguese that says what to do (use a key of an official connection), and keeps only the code on the error instead of the raw response. README: new section Official and QR Code connections.
- Errors never carry the name of the server behind a QR Code connection: the `provider` field of the response is dropped and the "transport does not support" sentence is rewritten.
- New example workflow `examples/external-agent-ai-agent.json`: an n8n AI Agent answering as the ZAPZ external agent, with the signature check, the 401 for unsigned requests and the reply in `{ texto, acoes }`. It is not part of the npm package.

## 0.14.0

- Ad Spend, Cadence, Form, Link, Media, Note, Pix Charge, Template and Notification Get Many have Return All and Limit, and so do CSAT Get Many, Integration Get Activity, Contact Get Suggestions and Segment Get Contacts. These lists had a fixed cap in the ZAPZ API; since the API update of 2026-12-09 they page by offset, so Return All follows every page. Pix charges come 50 at a time, and Return All asks for that size.
- Limit left the Filters of CSAT, Integration Get Activity and Contact Get Suggestions, and Segment Get Contacts has the Return All and Limit pair instead of its own Limit. A workflow that had set the old Limit returns 50 items by default until Limit is set again.
- CSAT Get Many now returns one item per answer. The average and distribution of the period moved to the new CSAT Get Summary.
- Form Get Many returns one item per form and calls the API with POST, as documented.
- README: new Pagination section.

## 0.13.0

- Task and Appointment Get Many have Return All and Limit. With Return All on, the node follows the pages of the ZAPZ API itself.
- Get Many of AI Agent, Agent Nucleo, Connection, Custom Field, Group, Integration, Knowledge Base, Label, Macro, Quick Reply, Segment and Workflow have Return All and Limit. The ZAPZ API returns these lists whole, so Limit cuts the list in the node.
- Send Verification Code: Language moved into Options (without it the API uses pt_BR). Form Send: Message moved into Options.
- Training Get Summary: the Limit filter is now Errors and Questions per List, which is what it always set (the summary is one item). A workflow that had set it goes back to the API default of 20 until the new filter is set.
- Segment Filters (JSON) explains each API key and value in English.
- The package description is in English.

## 0.12.0

- Get Many operations of Message, Chat, Contact, Deal, Product and Workflow (Get Executions) now have Return All and Limit. With Return All on, the node follows the pages itself, so the Offset field is gone, and so is copying next_offset from one page to the next.
- Form Get Responses has Return All and Limit too (it pages by answer date). Its output is now one item per response instead of one item holding the list.
- Campaign Get Many has Return All and Limit. CSAT Get Many keeps Limit only (the ZAPZ API returns up to 200 answers and has no paging for it).
- Send Template: Language and Components (JSON) moved into Options. Send Typing: Duration (Ms) moved into Options.
- Placeholders of Button Text and Labels are in English now.

## 0.11.0

- New resources Custom Field and Segment: create, edit and delete the custom fields of contacts and deals, and the saved
  contact segments with their filters, including who is in a segment right now.
- New resource Agent Nucleo: group agents of a connection so they share the whole conversation memory (history, summary,
  notes and files), put agents in and take them out, and choose the memory each agent uses.
- New resource Panel Name: read and set the names the account gave to the menu tabs and groups.
- Campaign: create a campaign or add contacts from a saved segment, with name, first name and each custom field as
  template variables. The contact list can stay empty when you pick a segment.
- Contact: create and update can set the values of your custom fields (Custom Fields JSON), which is what segments filter on.
- Dropdowns for segments, nucleos and custom fields are filled from your account.

## 0.10.0

- Message: send audio (as a voice message), sticker, product, catalog, WhatsApp Flow, verification code (approved
  authentication template) and a drip sequence of up to 20 messages; Send Correction sends the corrected text quoting
  the original message. Reply Handling covers the new sends.
- Chat: archive, list chats, get the profile picture and update a chat (labels, notes, AI memory, contact name,
  archived, pinned, AI or team).
- Deal: get the custom fields. Template: create and delete.
- New resources Business Account (profile, phone numbers, usage, analytics), Campaign (create, add contacts, get, list,
  start, pause, delete), Group (QR Code connections) and Connection (list and state).

## 0.9.0

- New resource Training: AI training summary per week, mark a wrong AI answer, dismiss a marked error and update an
  unanswered question.
- AI Agent: get the voice, change the voice mode (text, audio or AI decides) and turn a tool of the agent on or off.
- Contact: profile fields (decision role, main pain, street, number, complement, district), AI suggestions for the
  profile and accept or reject a suggestion.
- New resources CSAT (satisfaction answers with average and distribution) and Integration (integrations and their
  activity, without the secret URL).

## 0.8.0

- New resources Link, Product and Media: campaign and redirect links (create, update, delete, list, clicks), catalog
  products and the media library (upload by URL or base64, list, delete).
- Form: create, get, update, validate and publish forms.
- New resources Cadence, Auto Reply, Follow-Up, Notification, Metric, Backup and Ad Spend: enroll and remove contacts
  from cadences, read and change auto replies and AI follow-up, the follow-up queue, notifications, metrics overview,
  connection backup and monthly ad spend.

## 0.7.0

- AI Agent: get an agent, list the AI models, turn it on or off and update name, prompt, model and settings (published
  right away or kept as a draft).
- New resource Knowledge Base: create a base, add a text, read a base or a file, list bases, link and unlink a base to
  an AI agent.
- New resource Workflow: list, read, turn on or off and run a ZAPZ workflow for a customer, and list its executions.

## 0.6.0

- Contact: create, get, list, update, delete, merge and import contacts; the CPF or CNPJ goes to the protected area.
- Label: create, rename and delete labels.
- Chat: assign to a team member, unassign, transfer to a team, set priority and end support.
- New resources Quick Reply, Team, Note, Macro and Pix Charge.

## 0.5.0

- New resources Deal, Task, Appointment and AI Agent: create, update and move deals (won, lost with reason, reopen),
  pipeline stages and report; tasks; free time slots, booking, rescheduling, canceling and attendance of appointments;
  list of AI agents of the connection.
- Reply Handling (AI agent from a list, or the team) on every send operation, not only Send Text. The Agent ID field of
  Send Text is now a list filled by the API; IDs set before keep working.

## 0.4.0

- New Message operations: Send List, Send Poll, Send Location, Send Contact, Send Link Button, React, Get Many (chat
  history), Get Media (download as base64) and Delete (QR Code connections only).
- New Chat operation: Send Typing.
- New Form operations: Get Many and Get Responses.
- New Template resource with Get Many.
- Errors now show the ZAPZ API explanation and code (for example `nao_suportado`) instead of n8n's generic
  "Your request is invalid" text, also when the node runs as an AI agent tool.

## 0.3.0

- Node interface, messages and README in English, as required for n8n verification.
- Renamed Form parameters to `formId` and `formMessage` (the API fields are unchanged). Workflows built with 0.2.x
  need these two fields filled again.

## 0.2.1

- First release published from GitHub Actions with npm provenance. No code changes since 0.2.0.

## 0.2.0

- First release: ZAPZ API credential, ZAPZ node (10 operations) and ZAPZ Trigger with signature verification.
