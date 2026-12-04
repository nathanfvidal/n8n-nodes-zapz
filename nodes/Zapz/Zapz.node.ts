import type {
	IExecuteSingleFunctions,
	IN8nHttpFullResponse,
	INodeExecutionData,
	INodeProperties,
	INodePropertyOptions,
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
		{ name: 'AI Agent', value: 'agent' },
		{ name: 'Appointment', value: 'appointment' },
		{ name: 'Chat', value: 'chat' },
		{ name: 'Contact', value: 'contact' },
		{ name: 'Deal', value: 'deal' },
		{ name: 'Form', value: 'form' },
		{ name: 'Label', value: 'label' },
		{ name: 'Message', value: 'message' },
		{ name: 'Task', value: 'task' },
		{ name: 'Template', value: 'template' },
	],
	default: 'message',
};

// Dropdown filled from the API (declarative loadOptions): POST to the route, take the list property, map name and id.
const lista = (caminho: string, propriedade: string, nome: string, valor: string): INodeProperties['typeOptions'] => ({
	loadOptions: {
		routing: {
			request: { method: 'POST' as const, url: rota(caminho) },
			output: {
				postReceive: [
					{ type: 'rootProperty' as const, properties: { property: propriedade } },
					{ type: 'setKeyValue' as const, properties: { name: `={{$responseItem.${nome}}}`, value: `={{$responseItem.${valor}}}` } },
					{ type: 'sort' as const, properties: { key: 'name' } },
				],
			},
		},
	},
});

const DINAMICA = 'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>';

// Who answers the customer reply: an AI agent of this connection (agent/list) or the team. Valid on every send operation.
const campoDoAgente: INodeProperties = {
	displayName: 'Agent Name or ID',
	name: 'agent_id',
	type: 'options',
	typeOptions: lista('agent/list', 'agents', 'name', 'agent_id'),
	default: '',
	description: `AI agent that answers the reply. ${DINAMICA}.`,
	routing: { send: { type: 'body', property: 'agent_id' } },
};

const campoDoModo: INodeProperties = {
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
};

const quemResponde: INodeProperties = {
	displayName: 'Reply Handling',
	name: 'replyFields',
	type: 'collection',
	placeholder: 'Add Field',
	default: {},
	description: 'Who answers when the customer replies. Without it, a new chat follows the connection setup.',
	displayOptions: mostrar('message', ['sendMedia', 'sendTemplate', 'sendButtons', 'sendList', 'sendPoll', 'sendLocation', 'sendContact', 'sendCtaUrl']),
	options: [campoDoAgente, campoDoModo],
};

// JSON parameter sent as an object (accepts text or an object from an expression).
const json = (vazio: string) => `={{ typeof $value === "string" ? JSON.parse($value || "${vazio}") : $value }}`;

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
			campoDoAgente,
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
	quemResponde,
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

// ── CRM: deals, pipeline stages and tasks of this connection (crm/* routes) ──

const operacao = (name: string, value: string, action: string, caminho: string, description?: string, raiz?: string): INodePropertyOptions => ({
	name,
	value,
	action,
	...(description ? { description } : {}),
	routing: {
		request: { method: 'POST' as const, url: rota(caminho) },
		...(raiz ? { output: { postReceive: [{ type: 'rootProperty' as const, properties: { property: raiz } }] } } : {}),
	},
});

const idDe = (displayName: string, name: string, resource: string, operation: string[], description: string): INodeProperties => ({
	displayName,
	name,
	type: 'string',
	required: true,
	default: '',
	description,
	displayOptions: mostrar(resource, operation),
	routing: { send: { type: 'body', property: name } },
});

const MOTIVOS_DE_PERDA = ['Preço', 'Escolheu um concorrente', 'Parou de responder', 'Sem interesse agora', 'Fora do perfil', 'Sem orçamento', 'Outro'];
const NOMES_DOS_MOTIVOS = ['Price', 'Chose a Competitor', 'Stopped Replying', 'Not Interested Now', 'Not a Fit', 'No Budget', 'Other'];

const operacoesDeNegocio: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['deal'] } },
	options: [
		operacao('Create', 'create', 'Create a deal', 'crm/createDeal', 'Create a deal in the pipeline of this connection. A chat with the same number is linked.', 'deal'),
		operacao('Get', 'get', 'Get a deal', 'crm/getDeal', 'Get a deal with its stage history and tasks', 'deal'),
		operacao('Get Many', 'getAll', 'Get many deals', 'crm/listDeals', 'List deals, newest first', 'deals'),
		operacao('Get Report', 'report', 'Get the pipeline report', 'crm/report', 'Won, lost, win rate, average ticket and deals per stage and source', 'report'),
		operacao('Get Stages', 'getStages', 'Get the pipeline stages', 'crm/listStages', 'List the pipeline stages of this connection, in board order', 'stages'),
		operacao('Move', 'move', 'Move a deal to another stage', 'crm/moveDeal', 'Move to another stage. A won or lost stage closes the deal; an open stage reopens it.', 'deal'),
		operacao('Update', 'update', 'Update a deal', 'crm/updateDeal', 'Change value, contact, notes, close date or custom fields', 'deal'),
	],
	default: 'create',
};

const etapa = (obrigatoria: boolean): INodeProperties => ({
	displayName: 'Stage Name or ID',
	name: 'stage_id',
	type: 'options',
	typeOptions: lista('crm/listStages', 'stages', 'name', 'stage_id'),
	required: obrigatoria,
	default: '',
	description: DINAMICA,
	routing: { send: { type: 'body', property: 'stage_id' } },
});

const camposDoNegocio = (edicao: boolean): INodeProperties[] => [
	{ displayName: 'Contact Name', name: 'contact_name', type: 'string', default: '', routing: { send: { type: 'body', property: 'contact_name' } } },
	{ displayName: 'Custom Fields (JSON)', name: 'custom_fields', type: 'json', default: '{}', description: edicao ? 'Custom fields as key and value. Fields sent are merged; a null value removes the field.' : 'Custom fields as key and value.', routing: { send: { type: 'body', property: 'custom_fields', value: json('{}') } } },
	{ displayName: 'Expected Close Date', name: 'expected_close_date', type: 'string', default: '', placeholder: '2026-12-31', description: 'Date as YYYY-MM-DD', routing: { send: { type: 'body', property: 'expected_close_date' } } },
	{ displayName: 'Notes', name: 'notes', type: 'string', typeOptions: { rows: 3 }, default: '', routing: { send: { type: 'body', property: 'notes' } } },
	{ displayName: 'Value', name: 'value', type: 'number', typeOptions: { minValue: 0, numberPrecision: 2 }, default: 0, routing: { send: { type: 'body', property: 'value' } } },
];

const camposDeNegocio: INodeProperties[] = [
	{
		displayName: 'Contact Phone',
		name: 'contact_phone',
		type: 'string',
		required: true,
		default: '',
		placeholder: '5511999999999',
		description: 'Phone number with country and area code',
		displayOptions: mostrar('deal', ['create']),
		routing: { send: { type: 'body', property: 'contact_phone' } },
	},
	{
		displayName: 'Additional Fields',
		name: 'dealFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: mostrar('deal', ['create']),
		options: [...camposDoNegocio(false), etapa(false)],
	},
	idDe('Deal ID', 'deal_id', 'deal', ['get', 'update', 'move'], 'ID of the deal (Get Many lists them)'),
	{
		displayName: 'Update Fields',
		name: 'dealUpdate',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: mostrar('deal', ['update']),
		options: [
			...camposDoNegocio(true),
			{ displayName: 'Contact Phone', name: 'contact_phone', type: 'string', default: '', routing: { send: { type: 'body', property: 'contact_phone' } } },
		],
	},
	{ ...etapa(true), displayOptions: mostrar('deal', ['move']) },
	{
		displayName: 'Additional Fields',
		name: 'moveFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: mostrar('deal', ['move']),
		options: [
			{
				displayName: 'Lost Reason',
				name: 'lost_reason',
				type: 'options',
				options: MOTIVOS_DE_PERDA.map((value, i) => ({ name: NOMES_DOS_MOTIVOS[i], value })),
				default: 'Outro',
				description: 'Only when moving to a lost stage',
				routing: { send: { type: 'body', property: 'lost_reason' } },
			},
			{ displayName: 'Lost Reason Detail', name: 'lost_reason_detail', type: 'string', default: '', routing: { send: { type: 'body', property: 'lost_reason_detail' } } },
		],
	},
	{
		displayName: 'Filters',
		name: 'dealFilters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: mostrar('deal', ['getAll']),
		options: [
			{ displayName: 'Search', name: 'busca', type: 'string', default: '', description: 'Part of the contact name or phone number', routing: { send: { type: 'body', property: 'busca' } } },
			{
				displayName: 'Situation',
				name: 'situacao',
				type: 'options',
				options: [
					{ name: 'Open', value: 'aberto' },
					{ name: 'Won', value: 'ganho' },
					{ name: 'Lost', value: 'perdido' },
				],
				default: 'aberto',
				routing: { send: { type: 'body', property: 'situacao' } },
			},
			etapa(false),
		],
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		typeOptions: { minValue: 1, maxValue: 500 },
		default: 50,
		description: 'Max number of results to return',
		displayOptions: mostrar('deal', ['getAll']),
		routing: { send: { type: 'body', property: 'limit' } },
	},
	{
		displayName: 'Days',
		name: 'days',
		type: 'number',
		typeOptions: { minValue: 1, maxValue: 365 },
		default: 30,
		description: 'Report period in days',
		displayOptions: mostrar('deal', ['report']),
		routing: { send: { type: 'body', property: 'days' } },
	},
];

const operacoesDeTarefa: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['task'] } },
	options: [
		operacao('Create', 'create', 'Create a task', 'crm/createTask', 'Create a task, alone or linked to a deal', 'task'),
		operacao('Delete', 'delete', 'Delete a task', 'crm/deleteTask', 'Delete a task. Only the account owner key can delete.'),
		operacao('Get Many', 'getAll', 'Get many tasks', 'crm/listTasks', undefined, 'tasks'),
		operacao('Update', 'update', 'Update or complete a task', 'crm/updateTask', 'Change a task. Status Done records when it was completed.', 'task'),
	],
	default: 'create',
};

const prioridade: INodeProperties = {
	displayName: 'Priority',
	name: 'priority',
	type: 'options',
	options: [
		{ name: 'Low', value: 'baixa' },
		{ name: 'Medium', value: 'media' },
		{ name: 'High', value: 'alta' },
	],
	default: 'media',
	routing: { send: { type: 'body', property: 'priority' } },
};

const situacaoDaTarefa: INodeProperties = {
	displayName: 'Status',
	name: 'status',
	type: 'options',
	options: [
		{ name: 'Open', value: 'aberta' },
		{ name: 'In Progress', value: 'em_andamento' },
		{ name: 'Done', value: 'concluida' },
	],
	default: 'concluida',
	routing: { send: { type: 'body', property: 'status' } },
};

const camposDaTarefa: INodeProperties[] = [
	{ displayName: 'Description', name: 'description', type: 'string', typeOptions: { rows: 3 }, default: '', routing: { send: { type: 'body', property: 'description' } } },
	{ displayName: 'Due Date', name: 'due_date', type: 'string', default: '', placeholder: '2026-12-20', description: 'YYYY-MM-DD (noon in Brazil time) or a date and time with time zone', routing: { send: { type: 'body', property: 'due_date' } } },
	prioridade,
];

const camposDeTarefa: INodeProperties[] = [
	{
		displayName: 'Title',
		name: 'title',
		type: 'string',
		required: true,
		default: '',
		displayOptions: mostrar('task', ['create']),
		routing: { send: { type: 'body', property: 'title' } },
	},
	{
		displayName: 'Additional Fields',
		name: 'taskFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: mostrar('task', ['create']),
		options: [
			{ displayName: 'Deal ID', name: 'deal_id', type: 'string', default: '', description: 'Deal of the task', routing: { send: { type: 'body', property: 'deal_id' } } },
			...camposDaTarefa,
		],
	},
	idDe('Task ID', 'task_id', 'task', ['update', 'delete'], 'ID of the task (Get Many lists them)'),
	{
		displayName: 'Update Fields',
		name: 'taskUpdate',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: mostrar('task', ['update']),
		options: [
			...camposDaTarefa,
			situacaoDaTarefa,
			{ displayName: 'Title', name: 'title', type: 'string', default: '', routing: { send: { type: 'body', property: 'title' } } },
		],
	},
	{
		displayName: 'Filters',
		name: 'taskFilters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: mostrar('task', ['getAll']),
		options: [
			{ displayName: 'Deal ID', name: 'deal_id', type: 'string', default: '', routing: { send: { type: 'body', property: 'deal_id' } } },
			{ ...situacaoDaTarefa, default: 'aberta' },
		],
	},
];

// ── Agenda: appointments, free slots, calendars and service types (agenda/* routes) ──

const operacoesDeCompromisso: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['appointment'] } },
	options: [
		operacao('Cancel', 'cancel', 'Cancel an appointment', 'agenda/cancel', undefined, 'appointment'),
		operacao('Create', 'create', 'Book an appointment', 'agenda/create', 'Book a time for a contact. A taken time fails with the next free times in the error.', 'appointment'),
		operacao('Get Free Slots', 'slots', 'Get free time slots', 'agenda/availableSlots', 'Next free times, following working hours and booked appointments', 'slots'),
		operacao('Get Many', 'getAll', 'Get many appointments', 'agenda/listAppointments', 'Appointments in a period (next 30 days by default, up to 93)', 'appointments'),
		operacao('Reschedule', 'reschedule', 'Reschedule an appointment', 'agenda/reschedule', undefined, 'appointment'),
		operacao('Set Attendance', 'attendance', 'Set the attendance of an appointment', 'agenda/attendance', undefined, 'appointment'),
	],
	default: 'slots',
};

const agenda: INodeProperties = {
	displayName: 'Calendar Name or ID',
	name: 'agenda_id',
	type: 'options',
	typeOptions: lista('agenda/listAgendas', 'agendas', 'name', 'agenda_id'),
	default: '',
	description: `Required when the account has more than one calendar. ${DINAMICA}.`,
	routing: { send: { type: 'body', property: 'agenda_id' } },
};

const tipo: INodeProperties = {
	displayName: 'Service Type Name or ID',
	name: 'tipo_id',
	type: 'options',
	typeOptions: lista('agenda/listTypes', 'types', 'name', 'type_id'),
	default: '',
	description: `Sets the duration. ${DINAMICA}.`,
	routing: { send: { type: 'body', property: 'tipo_id' } },
};

const inicio = (operation: string[], displayName: string): INodeProperties => ({
	displayName,
	name: 'starts_at',
	type: 'string',
	required: true,
	default: '',
	placeholder: '2026-12-10T08:00:00-03:00',
	description: 'Date and time with time zone (ISO 8601). Without a time zone it is refused.',
	displayOptions: mostrar('appointment', operation),
	routing: { send: { type: 'body', property: 'starts_at' } },
});

const camposDeCompromisso: INodeProperties[] = [
	numero('appointment', ['create'], 'Contact phone number with country and area code'),
	inicio(['create'], 'Start'),
	{
		displayName: 'Additional Fields',
		name: 'appointmentFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: mostrar('appointment', ['create']),
		options: [
			agenda,
			{ displayName: 'Contact Name', name: 'contact_name', type: 'string', default: '', routing: { send: { type: 'body', property: 'contact_name' } } },
			{ displayName: 'Deal ID', name: 'deal_id', type: 'string', default: '', description: 'CRM deal linked to the appointment', routing: { send: { type: 'body', property: 'deal_id' } } },
			{ displayName: 'Duration (Minutes)', name: 'duration_min', type: 'number', typeOptions: { minValue: 5, maxValue: 480 }, default: 30, description: 'When there is no service type', routing: { send: { type: 'body', property: 'duration_min' } } },
			{ displayName: 'Notes', name: 'notes', type: 'string', typeOptions: { rows: 3 }, default: '', routing: { send: { type: 'body', property: 'notes' } } },
			tipo,
			{ displayName: 'Title', name: 'title', type: 'string', default: '', description: 'Defaults to the service type name', routing: { send: { type: 'body', property: 'title' } } },
		],
	},
	idDe('Appointment ID', 'appointment_id', 'appointment', ['cancel', 'reschedule', 'attendance'], 'ID of the appointment (Get Many lists them)'),
	inicio(['reschedule'], 'New Start'),
	{
		displayName: 'Attendance',
		name: 'presenca',
		type: 'options',
		required: true,
		options: [
			{ name: 'Pending', value: 'pendente' },
			{ name: 'Confirmed', value: 'confirmada' },
			{ name: 'Wants to Reschedule', value: 'remarcar' },
			{ name: 'No Show', value: 'faltou' },
		],
		default: 'confirmada',
		displayOptions: mostrar('appointment', ['attendance']),
		routing: { send: { type: 'body', property: 'presenca' } },
	},
	{
		displayName: 'Filters',
		name: 'slotFilters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: mostrar('appointment', ['slots']),
		options: [
			agenda,
			{ displayName: 'From', name: 'from', type: 'string', default: '', placeholder: '2026-12-10T08:00:00-03:00', description: 'Search from this date and time, with time zone. Defaults to now.', routing: { send: { type: 'body', property: 'from' } } },
			tipo,
		],
	},
	{
		displayName: 'Number of Slots',
		name: 'slotCount',
		type: 'number',
		typeOptions: { minValue: 1, maxValue: 30 },
		default: 10,
		description: 'How many free times to return, up to 30',
		displayOptions: mostrar('appointment', ['slots']),
		routing: { send: { type: 'body', property: 'limit' } },
	},
	{
		displayName: 'Filters',
		name: 'appointmentFilters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: mostrar('appointment', ['getAll']),
		options: [
			agenda,
			{ displayName: 'From', name: 'from', type: 'string', default: '', placeholder: '2026-12-01T00:00:00-03:00', description: 'Start of the period, with time zone', routing: { send: { type: 'body', property: 'from' } } },
			{ displayName: 'Phone Number', name: 'number', type: 'string', default: '', routing: { send: { type: 'body', property: 'number' } } },
			{
				displayName: 'Status',
				name: 'status',
				type: 'options',
				options: [
					{ name: 'Booked', value: 'agendado' },
					{ name: 'Canceled', value: 'cancelado' },
					{ name: 'Done', value: 'concluido' },
				],
				default: 'agendado',
				routing: { send: { type: 'body', property: 'status' } },
			},
			{ displayName: 'To', name: 'to', type: 'string', default: '', placeholder: '2026-12-31T23:59:59-03:00', description: 'End of the period, with time zone', routing: { send: { type: 'body', property: 'to' } } },
		],
	},
];

const operacoesDeAgente: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['agent'] } },
	options: [
		operacao('Get Many', 'getAll', 'Get many AI agents', 'agent/list', 'Active AI agents of this connection and the ones for all connections', 'agents'),
	],
	default: 'getAll',
};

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
			comErroDaApi(operacoesDeNegocio),
			...camposDeNegocio,
			comErroDaApi(operacoesDeTarefa),
			...camposDeTarefa,
			comErroDaApi(operacoesDeCompromisso),
			...camposDeCompromisso,
			comErroDaApi(operacoesDeAgente),
		],
	};
}
