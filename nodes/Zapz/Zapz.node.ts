import type { INodeProperties, INodeType, INodeTypeDescription } from 'n8n-workflow';
import { NodeConnectionTypes } from 'n8n-workflow';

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
			name: 'Send Buttons',
			value: 'sendButtons',
			action: 'Send a message with buttons',
			description: 'Send an interactive message with up to 3 reply buttons',
			routing: { request: { method: 'POST', url: rota('message/sendButtons') } },
		},
		{
			name: 'Send Media',
			value: 'sendMedia',
			action: 'Send media from a URL',
			description: 'Send media from a public URL',
			routing: { request: { method: 'POST', url: rota('message/sendMedia') } },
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
	numero('message', ['sendText', 'sendMedia', 'sendTemplate', 'sendButtons'], 'Recipient phone number with country and area code'),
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
];

const operacoesDeConversa: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['chat'] } },
	options: [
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
	numero('chat', ['toggleBot'], 'Contact phone number'),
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
		description: 'ID of the form published in ZAPZ',
		displayOptions: mostrar('form', ['send']),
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
		},
		properties: [
			recursos,
			operacoesDeMensagem,
			...camposDeMensagem,
			operacoesDeConversa,
			...camposDeConversa,
			operacoesDeContato,
			...camposDeContato,
			operacoesDeFormulario,
			...camposDeFormulario,
			operacoesDeEtiqueta,
			...camposDeEtiqueta,
		],
	};
}
