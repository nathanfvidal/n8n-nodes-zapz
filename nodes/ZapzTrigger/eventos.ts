import type { INodePropertyOptions } from 'n8n-workflow';

/** ZAPZ outgoing webhook events (the server's EVENT_UI_MAP). */
export const EVENTOS: INodePropertyOptions[] = [
	{ name: 'Account Update', value: 'account_update', description: 'Changes to the WhatsApp Business account' },
	{ name: 'AI Agent Handoff', value: 'bot_handoff', description: 'The AI agent hands the chat over to the team' },
	{ name: 'Macro Run', value: 'macro_executada', description: 'A team member runs a macro with the webhook event action' },
	{ name: 'Message Received', value: 'message_received', description: 'A text, media or reaction message arrives' },
	{ name: 'Message Status', value: 'message_status', description: 'A message status changes (sent, delivered, read, failed)' },
	{ name: 'New Conversation', value: 'conversation_created', description: 'A new conversation starts' },
	{ name: 'Phone Number Quality', value: 'phone_number_quality', description: 'The phone number quality rating changes' },
	{ name: 'Template Status', value: 'message_template_status', description: 'A template is approved, rejected or updated' },
];
