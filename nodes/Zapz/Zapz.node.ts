import type {
	IExecuteSingleFunctions,
	IN8nHttpFullResponse,
	INodeExecutionData,
	INodeProperties,
	INodeType,
	INodeTypeDescription,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes } from 'n8n-workflow';

// Routes and fields from the ZAPZ API v2 reference (usezapz.com/docs, Endpoints). The path is
// {base}/{controller}/{action}/{instance}; the instance comes from the credential, since each key belongs to one connection.
const rota = (caminho: string) =>
	`={{"/${caminho}/" + encodeURIComponent($credentials.instanceName)}}`;

const mostrar = (resource: string, operation: string[]) => ({
	show: { resource: [resource], operation },
});

const numero = (resource: string, operation: string[], descricao: string): INodeProperties => ({
	displayName: 'Number',
	name: 'number',
	type: 'string',
	required: true,
	default: '',
	placeholder: '5511999999999',
	description: descricao,
	displayOptions: mostrar(resource, operation),
	routing: { send: { type: 'body', property: 'number' } },
});

const recursos: INodeProperties = {
	displayName: 'Resource',
	name: 'resource',
	type: 'options',
	noDataExpression: true,
	options: [
		{ name: 'Chat', value: 'chat' },
		{ name: 'Contact', value: 'contact' },
		{ name: 'Form', value: 'form' },
		{ name: 'Label', value: 'label' },
		{ name: 'Message', value: 'message' },
		{ name: 'Template', value: 'template' },
	],
	default: 'message',
};

const operacoesDeMensagem: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['message'] } },
	options: [
		{
			name: 'Delete',
			value: 'delete',
			action: 'Delete a message for everyone',
			description: 'Delete a sent message for everyone. Only on QR Code connections: the official API does not delete messages.',
			routing: { request: { method: 'DELETE', url: rota('chat/deleteMessage') } },
		},
		{
			name: 'Get Many',
			value: 'getAll',
			action: 'Get many messages from a chat',
			description: 'Get the messages of a chat, newest first',
			routing: { request: { method: 'POST', url: rota('chat/findMessages') } },
		},
		{
			name: 'Get Media',
			value: 'getMedia',
			action: 'Download the media of a message',
			description: 'Download the media of a received message as base64',
			routing: { request: { method: 'POST', url: rota('chat/getBase64FromMediaMessage') } },
		},
		{
			name: 'React',
			value: 'react',
			action: 'React to a message',
			description: 'React to a message with an emoji. An empty emoji removes the reaction.',
			routing: { request: { method: 'POST', url: rota('message/sendReaction') } },
		},
		{
			name: 'Send Buttons',
			value: 'sendButtons',
			action: 'Send a message with buttons',
			description: 'Send an interactive message with up to 3 reply buttons',
			routing: { request: { method: 'POST', url: rota('message/sendButtons') } },
		},
		{
			name: 'Send Contact',
			value: 'sendContact',
			action: 'Send a contact card',
			description: 'Send a contact card with name and phone number',
			routing: { request: { method: 'POST', url: rota('message/sendContact') } },
		},
		{
			name: 'Send Link Button',
			value: 'sendCtaUrl',
			action: 'Send a message with a link button',
			description: 'Send an interactive message with a button that opens a URL',
			routing: { request: { method: 'POST', url: rota('message/sendCTAUrl') } },
		},
		{
			name: 'Send List',
			value: 'sendList',
			action: 'Send a list message',
			description: 'Send an interactive list with up to 10 options',
			routing: { request: { method: 'POST', url: rota('message/sendList') } },
		},
		{
			name: 'Send Location',
			value: 'sendLocation',
			action: 'Send a location',
			description: 'Send a location pin',
			routing: { request: { method: 'POST', url: rota('message/sendLocation') } },
		},
		{
			name: 'Send Media',
			value: 'sendMedia',
			action: 'Send media from a URL',
			description: 'Send media from a public URL',
			routing: { request: { method: 'POST', url: rota('message/sendMedia') } },
		},
		{
			name: 'Send Poll',
			value: 'sendPoll',
			action: 'Send a poll',
			description: 'Send a question with 2 to 10 options: up to 3 short options become buttons, more become a list',
			routing: { request: { method: 'POST', url: rota('message/sendPoll') } },
		},
		{
			name: 'Send Template',
			value: 'sendTemplate',
			action: 'Send an approved template',
			description: 'Send a Meta-approved template, also outside the 24-hour window',
			routing: { request: { method: 'POST', url: rota('message/sendTemplate') } },
		},
		{
			name: 'Send Text',
			value: 'sendText',
			action: 'Send a text message',
			description: 'Send a text message',
			routing: { request: { method: 'POST', url: rota('message/sendText') } },
		},
	],
	default: 'sendText',
};

const camposDeMensagem: INodeProperties[] = [
	numero(
		'message',
		['sendText', 'sendMedia', 'sendTemplate', 'sendButtons', 'sendList', 'sendPoll', 'sendLocation', 'sendContact', 'sendCtaUrl'],
		'Recipient phone number with country and area code',
	),
	numero('message', ['react', 'delete', 'getAll'], 'Phone number of the chat'),
	{
		displayName: 'Text',
		name: 'text',
		type: 'string',
		typeOptions: { rows: 4 },
		required: true,
		default: '',
		description: 'Message text',
		displayOptions: mostrar('message', ['sendText']),
		routing: { send: { type: 'body', property: 'text' } },
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: mostrar('message', ['sendText']),
		options: [
			{
				displayName: 'Agent ID',
				name: 'agent_id',
				type: 'string',
				default: '',
				description: 'AI agent that answers the reply. Must be an active agent of this connection.',
				routing: { send: { type: 'body', property: 'agent_id' } },
			},
			{
				displayName: 'Delay (Ms)',
				name: 'delay',
				type: 'number',
				typeOptions: { minValue: 0, maxValue: 10000 },
				default: 0,
				description: 'Wait before sending, in milliseconds (up to 10000)',
				routing: { send: { type: 'body', property: 'delay' } },
			},
			{
				displayName: 'Reply Mode',
				name: 'reply_mode',
				type: 'options',
				options: [
					{ name: 'AI Agent', value: 'agent' },
					{ name: 'Team', value: 'team' },
				],
				default: 'agent',
				description: 'Who handles the customer reply',
				routing: { send: { type: 'body', property: 'reply_mode' } },
			},
		],
	},
	{
		displayName: 'Media Type',
		name: 'mediatype',
		type: 'options',
		required: true,
		options: [
			{ name: 'Audio', value: 'audio' },
			{ name: 'Document', value: 'document' },
			{ name: 'Image', value: 'image' },
			{ name: 'Video', value: 'video' },
		],
		default: 'image',
		displayOptions: mostrar('message', ['sendMedia']),
		routing: { send: { type: 'body', property: 'mediatype' } },
	},
	{
		displayName: 'Media URL',
		name: 'media',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'https://example.com/file.jpg',
		description: 'Public URL of the media',
		displayOptions: mostrar('message', ['sendMedia']),
		routing: { send: { type: 'body', property: 'media' } },
	},
	{
		displayName: 'Additional Fields',
		name: 'mediaFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: mostrar('message', ['sendMedia']),
		options: [
			{
				displayName: 'Caption',
				name: 'caption',
				type: 'string',
				default: '',
				description: 'Media caption',
				routing: { send: { type: 'body', property: 'caption' } },
			},
			{
				displayName: 'File Name',
				name: 'fileName',
				type: 'string',
				default: '',
				description: 'File name, for documents',
				routing: { send: { type: 'body', property: 'fileName' } },
			},
			{
				displayName: 'MIME Type',
				name: 'mimetype',
				type: 'string',
				default: '',
				placeholder: 'image/jpeg',
				routing: { send: { type: 'body', property: 'mimetype' } },
			},
		],
	},
	{
		displayName: 'Template Name',
		name: 'name',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'hello_world',
		description: 'Name of the approved template',
		displayOptions: mostrar('message', ['sendTemplate']),
		routing: { send: { type: 'body', property: 'name' } },
	},
	{
		displayName: 'Language',
		name: 'language',
		type: 'string',
		default: 'pt_BR',
		description: 'Template language code',
		displayOptions: mostrar('message', ['sendTemplate']),
		routing: { send: { type: 'body', property: 'language' } },
	},
	{
		displayName: 'Components (JSON)',
		name: 'components',
		type: 'json',
		default: '[]',
		description: 'Template components with the variables, in Meta format',
		displayOptions: mostrar('message', ['sendTemplate']),
		routing: {
			send: {
				type: 'body',
				property: 'components',
				value: '={{ typeof $value === "string" ? JSON.parse($value || "[]") : $value }}',
			},
		},
	},
	{
		displayName: 'Text',
		name: 'buttonText',
		type: 'string',
		typeOptions: { rows: 3 },
		required: true,
		default: '',
		description: 'Message body text',
		displayOptions: mostrar('message', ['sendButtons']),
		routing: { send: { type: 'body', property: 'text' } },
	},
	{
		displayName: 'Buttons',
		name: 'buttons',
		type: 'fixedCollection',
		typeOptions: { multipleValues: true, maxAllowedFields: 3 },
		required: true,
		default: {},
		placeholder: 'Add Button',
		description: 'Up to 3 buttons',
		displayOptions: mostrar('message', ['sendButtons']),
		options: [
			{
				displayName: 'Button',
				name: 'button',
				values: [
					{ displayName: 'ID', name: 'id', type: 'string', default: '', description: 'ID returned when the customer taps the button' },
					{ displayName: 'Title', name: 'title', type: 'string', default: '', description: 'Button text (up to 20 characters)' },
				],
			},
		],
		routing: {
			send: { type: 'body', property: 'buttons', value: '={{ $value.button ?? [] }}' },
		},
	},
	{
		displayName: 'Additional Fields',
		name: 'buttonFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: mostrar('message', ['sendButtons']),
		options: [
			{
				displayName: 'Footer',
				name: 'footer',
				type: 'string',
				default: '',
				routing: { send: { type: 'body', property: 'footer' } },
			},
			{
				displayName: 'Title',
				name: 'title',
				type: 'string',
				default: '',
				description: 'Message header',
				routing: { send: { type: 'body', property: 'title' } },
			},
		],
	},

	// Message ID of a message in the chat (data.message_id in the trigger output, or key.id from Get Many).
	{
		displayName: 'Message ID',
		name: 'messageId',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'wamid.HBgM...',
		description: 'ID of the message (data.message_id in the trigger output)',
		displayOptions: mostrar('message', ['react']),
		routing: { send: { type: 'body', property: 'key.id' } },
	},
	{
		displayName: 'Emoji',
		name: 'reaction',
		type: 'string',
		default: '',
		placeholder: '👍',
		description: 'Reaction emoji. Empty removes the reaction.',
		displayOptions: mostrar('message', ['react']),
		routing: { send: { type: 'body', property: 'reaction' } },
	},
	{
		displayName: 'Message ID',
		name: 'messageId',
		type: 'string',
		required: true,
		default: '',
		description: 'ID of the message to delete, as returned by Get Many or by the send operation',
		displayOptions: mostrar('message', ['delete']),
		routing: { send: { type: 'body', property: 'messageId' } },
	},
	{
		displayName: 'Additional Fields',
		name: 'deleteFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: mostrar('message', ['delete']),
		options: [
			{
				displayName: 'From Me',
				name: 'fromMe',
				type: 'boolean',
				default: true,
				description: 'Whether the message was sent by this connection. Messages from others can only be deleted in groups where you are an admin.',
				routing: { send: { type: 'body', property: 'fromMe' } },
			},
			{
				displayName: 'Participant',
				name: 'participant',
				type: 'string',
				default: '',
				description: 'In a group, the JID of who sent the message',
				routing: { send: { type: 'body', property: 'participant' } },
			},
		],
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		typeOptions: { minValue: 1, maxValue: 500 },
		default: 50,
		description: 'Max number of results to return',
		displayOptions: mostrar('message', ['getAll']),
		routing: { send: { type: 'body', property: 'limit' } },
	},
	{
		displayName: 'Offset',
		name: 'offset',
		type: 'number',
		typeOptions: { minValue: 0 },
		default: 0,
		description: 'How many messages to skip, from newest to oldest',
		displayOptions: mostrar('message', ['getAll']),
		routing: { send: { type: 'body', property: 'offset' } },
	},
	{
		displayName: 'Message ID',
		name: 'messageId',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'wamid.HBgM...',
		description: 'ID of the received message with media (data.message_id in the trigger output)',
		displayOptions: mostrar('message', ['getMedia']),
		routing: { send: { type: 'body', property: 'message.key.id' } },
	},
	{
		displayName: 'Text',
		name: 'listText',
		type: 'string',
		typeOptions: { rows: 3 },
		required: true,
		default: '',
		description: 'Message body text',
		displayOptions: mostrar('message', ['sendList']),
		routing: { send: { type: 'body', property: 'text' } },
	},
	{
		displayName: 'Options',
		name: 'rows',
		type: 'fixedCollection',
		typeOptions: { multipleValues: true, maxAllowedFields: 10 },
		required: true,
		default: {},
		placeholder: 'Add Option',
		description: 'Up to 10 options',
		displayOptions: mostrar('message', ['sendList']),
		options: [
			{
				displayName: 'Option',
				name: 'row',
				values: [
					{ displayName: 'ID', name: 'id', type: 'string', default: '', description: 'ID returned when the customer picks the option' },
					{ displayName: 'Title', name: 'title', type: 'string', default: '', description: 'Option text (up to 24 characters)' },
					{ displayName: 'Description', name: 'description', type: 'string', default: '', description: 'Text under the option (up to 72 characters)' },
				],
			},
		],
		routing: {
			send: {
				type: 'body',
				property: 'sections',
				value: '={{ [{ title: "Options", rows: ($value.row ?? []).map(r => Object.fromEntries(Object.entries(r).filter(([, v]) => v !== ""))) }] }}',
			},
		},
	},
	{
		displayName: 'Additional Fields',
		name: 'listFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: mostrar('message', ['sendList']),
		options: [
			{
				displayName: 'Button Text',
				name: 'buttonText',
				type: 'string',
				default: '',
				placeholder: 'See options',
				description: 'Text of the button that opens the list',
				routing: { send: { type: 'body', property: 'buttonText' } },
			},
			{
				displayName: 'Footer',
				name: 'footer',
				type: 'string',
				default: '',
				routing: { send: { type: 'body', property: 'footer' } },
			},
			{
				displayName: 'Title',
				name: 'title',
				type: 'string',
				default: '',
				description: 'Message header',
				routing: { send: { type: 'body', property: 'title' } },
			},
		],
	},
	{
		displayName: 'Question',
		name: 'pollQuestion',
		type: 'string',
		required: true,
		default: '',
		displayOptions: mostrar('message', ['sendPoll']),
		routing: { send: { type: 'body', property: 'name' } },
	},
	{
		displayName: 'Options',
		name: 'pollOptions',
		type: 'fixedCollection',
		typeOptions: { multipleValues: true, maxAllowedFields: 10 },
		required: true,
		default: {},
		placeholder: 'Add Option',
		description: '2 to 10 options, without repeats. The reply comes with the ID poll_0, poll_1 and so on, in this order.',
		displayOptions: mostrar('message', ['sendPoll']),
		options: [
			{
				displayName: 'Option',
				name: 'option',
				values: [{ displayName: 'Text', name: 'value', type: 'string', default: '' }],
			},
		],
		routing: {
			send: { type: 'body', property: 'values', value: '={{ ($value.option ?? []).map(o => o.value) }}' },
		},
	},
	{
		displayName: 'Latitude',
		name: 'latitude',
		type: 'number',
		typeOptions: { numberPrecision: 6 },
		required: true,
		default: 0,
		displayOptions: mostrar('message', ['sendLocation']),
		routing: { send: { type: 'body', property: 'latitude' } },
	},
	{
		displayName: 'Longitude',
		name: 'longitude',
		type: 'number',
		typeOptions: { numberPrecision: 6 },
		required: true,
		default: 0,
		displayOptions: mostrar('message', ['sendLocation']),
		routing: { send: { type: 'body', property: 'longitude' } },
	},
	{
		displayName: 'Additional Fields',
		name: 'locationFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: mostrar('message', ['sendLocation']),
		options: [
			{
				displayName: 'Address',
				name: 'address',
				type: 'string',
				default: '',
				routing: { send: { type: 'body', property: 'address' } },
			},
			{
				displayName: 'Name',
				name: 'name',
				type: 'string',
				default: '',
				description: 'Name of the place',
				routing: { send: { type: 'body', property: 'name' } },
			},
		],
	},
	{
		displayName: 'Contact Name',
		name: 'contactName',
		type: 'string',
		required: true,
		default: '',
		displayOptions: mostrar('message', ['sendContact']),
		routing: { send: { type: 'body', property: 'contact.fullName' } },
	},
	{
		displayName: 'Contact Phone',
		name: 'contactPhone',
		type: 'string',
		required: true,
		default: '',
		placeholder: '5511888888888',
		displayOptions: mostrar('message', ['sendContact']),
		routing: { send: { type: 'body', property: 'contact.phoneNumber' } },
	},
	{
		displayName: 'Text',
		name: 'ctaText',
		type: 'string',
		typeOptions: { rows: 3 },
		required: true,
		default: '',
		description: 'Message body text',
		displayOptions: mostrar('message', ['sendCtaUrl']),
		routing: { send: { type: 'body', property: 'text' } },
	},
	{
		displayName: 'URL',
		name: 'url',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'https://example.com',
		description: 'Page the button opens',
		displayOptions: mostrar('message', ['sendCtaUrl']),
		routing: { send: { type: 'body', property: 'url' } },
	},
	{
		displayName: 'Button Text',
		name: 'displayText',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'Open',
		displayOptions: mostrar('message', ['sendCtaUrl']),
		routing: { send: { type: 'body', property: 'displayText' } },
	},
	{
		displayName: 'Additional Fields',
		name: 'ctaFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: mostrar('message', ['sendCtaUrl']),
		options: [
			{
				displayName: 'Footer',
				name: 'footer',
				type: 'string',
				default: '',
				routing: { send: { type: 'body', property: 'footer' } },
			},
			{
				displayName: 'Title',
				name: 'title',
				type: 'string',
				default: '',
				description: 'Message header',
				routing: { send: { type: 'body', property: 'title' } },
			},
		],
	},
];

const operacoesDeConversa: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['chat'] } },
	options: [
		{
			name: 'Send Typing',
			value: 'sendPresence',
			action: 'Show typing in a chat',
			description: 'Show "typing..." to the contact. The official API only shows typing, and only after a message from the contact.',
			routing: { request: { method: 'POST', url: rota('chat/sendPresence') } },
		},
		{
			name: 'Toggle AI Agent',
			value: 'toggleBot',
			action: 'Turn the AI agent on or off in a chat',
			routing: { request: { method: 'POST', url: rota('chat/toggleBot') } },
		},
		{
			name: 'Mark as Read',
			value: 'markAsRead',
			action: 'Mark a message as read',
			routing: { request: { method: 'POST', url: rota('chat/markMessageAsRead') } },
		},
	],
	default: 'toggleBot',
};

const camposDeConversa: INodeProperties[] = [
	numero('chat', ['toggleBot', 'sendPresence'], 'Contact phone number'),
	{
		displayName: 'Presence',
		name: 'presence',
		type: 'options',
		options: [
			{ name: 'Typing', value: 'composing' },
			{ name: 'Recording Audio (QR Code Only)', value: 'recording' },
			{ name: 'Paused (QR Code Only)', value: 'paused' },
		],
		default: 'composing',
		displayOptions: mostrar('chat', ['sendPresence']),
		routing: { send: { type: 'body', property: 'presence' } },
	},
	{
		displayName: 'Duration (Ms)',
		name: 'delay',
		type: 'number',
		typeOptions: { minValue: 0, maxValue: 25000 },
		default: 3000,
		description: 'How long to show it, in milliseconds (QR Code connections)',
		displayOptions: mostrar('chat', ['sendPresence']),
		routing: { send: { type: 'body', property: 'delay' } },
	},
	{
		displayName: 'Agent Active',
		name: 'bot_active',
		type: 'boolean',
		default: false,
		description: 'Whether the AI agent answers this conversation (off hands it to the team)',
		displayOptions: mostrar('chat', ['toggleBot']),
		routing: { send: { type: 'body', property: 'bot_active' } },
	},
	{
		displayName: 'Message ID',
		name: 'messageId',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'wamid.HBgM...',
		description: 'ID of the received message (data.message_id in the trigger output)',
		displayOptions: mostrar('chat', ['markAsRead']),
		routing: { send: { type: 'body', property: 'readMessages', value: '={{ [{ id: $value }] }}' } },
	},
];

const operacoesDeContato: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['contact'] } },
	options: [
		{
			name: 'Normalize Number',
			value: 'normalize',
			action: 'Normalize a phone number',
			description: 'Return the number in the format WhatsApp uses (JID)',
			routing: { request: { method: 'POST', url: rota('chat/checkIsWhatsApp') } },
		},
	],
	default: 'normalize',
};

const camposDeContato: INodeProperties[] = [numero('contact', ['normalize'], 'Phone number to normalize')];

const operacoesDeFormulario: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['form'] } },
	options: [
		{
			name: 'Get Many',
			value: 'list',
			action: 'Get many forms',
			description: 'List the forms published on this connection',
			routing: { request: { method: 'GET', url: rota('forms/list') } },
		},
		{
			name: 'Get Responses',
			value: 'responses',
			action: 'Get the responses of a form',
			routing: { request: { method: 'POST', url: rota('forms/responses') } },
		},
		{
			name: 'Send',
			value: 'send',
			action: 'Send a form in a chat',
			description: 'Send a published WhatsApp form to the chat with this number',
			routing: { request: { method: 'POST', url: rota('forms/send') } },
		},
	],
	default: 'send',
};

const camposDeFormulario: INodeProperties[] = [
	numero('form', ['send'], 'Contact phone number. The contact must have a chat on this connection.'),
	{
		displayName: 'Form ID',
		name: 'formId',
		type: 'string',
		required: true,
		default: '',
		description: 'ID of the form published in ZAPZ (Get Many lists them)',
		displayOptions: mostrar('form', ['send', 'responses']),
		routing: { send: { type: 'body', property: 'formulario_id' } },
	},
	{
		displayName: 'Message',
		name: 'formMessage',
		type: 'string',
		default: '',
		description: 'Text sent with the form (up to 1024 characters)',
		displayOptions: mostrar('form', ['send']),
		routing: { send: { type: 'body', property: 'mensagem' } },
	},
];

camposDeFormulario.push({
	displayName: 'Limit',
	name: 'limit',
	type: 'number',
	typeOptions: { minValue: 1, maxValue: 100 },
	default: 50,
	description: 'Max number of results to return',
	displayOptions: mostrar('form', ['responses']),
	routing: { send: { type: 'body', property: 'limit' } },
});

const operacoesDeModelo: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['template'] } },
	options: [
		{
			name: 'Get Many',
			value: 'list',
			action: 'Get many templates',
			description: 'List the message templates of the WhatsApp Business account, with their status',
			routing: { request: { method: 'GET', url: rota('business/getTemplates') } },
		},
	],
	default: 'list',
};

const operacoesDeEtiqueta: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['label'] } },
	options: [
		{
			name: 'Update',
			value: 'update',
			action: 'Add or remove labels on a contact',
			routing: { request: { method: 'POST', url: rota('label/updateLabels') } },
		},
		{
			name: 'Get Many',
			value: 'list',
			action: 'Get many labels',
			routing: { request: { method: 'GET', url: rota('label/getLabels') } },
		},
	],
	default: 'update',
};

const camposDeEtiqueta: INodeProperties[] = [
	numero('label', ['update'], 'Contact phone number'),
	{
		displayName: 'Labels',
		name: 'labels',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'VIP, Support',
		description: 'Comma-separated labels',
		displayOptions: mostrar('label', ['update']),
		routing: {
			send: {
				type: 'body',
				property: 'labels',
				value: '={{ $value.split(",").map(e => e.trim()).filter(e => e) }}',
			},
		},
	},
	{
		displayName: 'Action',
		name: 'action',
		type: 'options',
		options: [
			{ name: 'Add', value: 'add' },
			{ name: 'Remove', value: 'remove' },
		],
		default: 'add',
		displayOptions: mostrar('label', ['update']),
		routing: { send: { type: 'body', property: 'action' } },
	},
];

// The node receives error responses itself (ignoreHttpStatusErrors) so the ZAPZ API explanation reaches the person or
// the AI agent using it. Without this, n8n replaced it with a generic text on 4xx (bug seen on n8n 3.4.3, 2026-12-04).
async function erroDaApi(
	this: IExecuteSingleFunctions,
	items: INodeExecutionData[],
	response: IN8nHttpFullResponse,
): Promise<INodeExecutionData[]> {
	if (response.statusCode < 400) {
		// With a postReceive, n8n hands a list response as one item; split it as n8n does without one.
		const lista = items.length === 1 && Array.isArray(items[0].json) ? (items[0].json as unknown as JsonObject[]) : null;
		return lista ? lista.map((json) => ({ json })) : items;
	}
	const corpo = (items[0]?.json ?? {}) as JsonObject;
	const explicacao = typeof corpo.error === 'string' && corpo.error ? corpo.error : `ZAPZ API returned HTTP ${response.statusCode}`;
	const codigo = typeof corpo.code === 'string' ? ` (${corpo.code})` : '';
	throw new NodeApiError(this.getNode(), corpo, {
		message: explicacao + codigo,
		httpCode: String(response.statusCode),
	});
}

const comErroDaApi = (operacoes: INodeProperties): INodeProperties => ({
	...operacoes,
	options: (operacoes.options as Array<{ routing?: NonNullable<INodeProperties['routing']> }>).map((op) =>
		op.routing
			? {
					...op,
					routing: {
						...op.routing,
						output: { ...op.routing.output, postReceive: [erroDaApi, ...(op.routing.output?.postReceive ?? [])] },
					},
				}
			: op,
	) as INodeProperties['options'],
});

export class Zapz implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'ZAPZ',
		name: 'zapz',
		icon: { light: 'file:../../icons/zapz.svg', dark: 'file:../../icons/zapz.svg' },
		group: ['output'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description: 'Send WhatsApp messages and manage chats through the official WhatsApp Business API with ZAPZ',
		defaults: { name: 'ZAPZ' },
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'zapzApi', required: true }],
		requestDefaults: {
			baseURL: 'https://usezapz.com/api/v2',
			headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
			ignoreHttpStatusErrors: true,
		},
		properties: [
			recursos,
			comErroDaApi(operacoesDeMensagem),
			...camposDeMensagem,
			comErroDaApi(operacoesDeConversa),
			...camposDeConversa,
			comErroDaApi(operacoesDeContato),
			...camposDeContato,
			comErroDaApi(operacoesDeFormulario),
			...camposDeFormulario,
			comErroDaApi(operacoesDeEtiqueta),
			...camposDeEtiqueta,
			comErroDaApi(operacoesDeModelo),
		],
	};
}
