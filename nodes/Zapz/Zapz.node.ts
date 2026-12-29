import type {
	DeclarativeRestApiSettings,
	IExecutePaginationFunctions,
	IExecuteSingleFunctions,
	IHttpRequestOptions,
	IN8nHttpFullResponse,
	INodeExecutionData,
	INodeProperties,
	INodePropertyOptions,
	INodeType,
	INodeTypeDescription,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes } from 'n8n-workflow';
import { paginarPorData, paginarPorOffset, paginarPorOffsetDe } from './paginacao';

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

// Same as operacao, for routes that are not POST.
const operacaoCom = (metodo: 'GET' | 'PUT' | 'DELETE', name: string, value: string, action: string, caminho: string, description?: string, raiz?: string): INodePropertyOptions => {
	const op = operacao(name, value, action, caminho, description, raiz);
	return { ...op, routing: { ...op.routing, request: { method: metodo, url: rota(caminho) } } };
};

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

type Paginador = (this: IExecutePaginationFunctions, requestOptions: DeclarativeRestApiSettings.ResultOptions) => Promise<INodeExecutionData[]>;

// Return All + Limit pair. Limit only shows (and is only sent) while Return All is off. A route that already returns
// the whole list when no limit is sent passes no paginator: Return All then just leaves the limit out.
const paginacao = (resource: string, operation: string[], paginador?: Paginador, maximo = 500, envio: 'body' | 'query' = 'body'): INodeProperties[] => [
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		default: false,
		description: 'Whether to return all results or only up to a given limit',
		displayOptions: mostrar(resource, operation),
		routing: paginador ? { send: { paginate: '={{ $value }}' }, operations: { pagination: paginador } } : undefined,
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		typeOptions: { minValue: 1, maxValue: maximo },
		default: 50,
		description: 'Max number of results to return',
		displayOptions: { show: { resource: [resource], operation, returnAll: [false] } },
		routing: { send: { type: envio, property: 'limit' } },
	},
];

// Return All + Limit for routes that always return the whole list and take no limit (n8n review, 2026-12-09). The API
// has no pages to follow there: Return All gives the list as it comes and Limit cuts it in the node, after the list is
// split into items, so nothing extra is sent to the API.
const cortarNoNode = (resource: string, operation: string[]): INodeProperties[] => {
	const [todos, limite] = paginacao(resource, operation);
	return [todos, { ...limite, typeOptions: { minValue: 1 }, routing: { output: { maxResults: '={{ $value }}' } } }];
};

const recursos: INodeProperties = {
	displayName: 'Resource',
	name: 'resource',
	type: 'options',
	noDataExpression: true,
	options: [
		{ name: 'Ad Spend', value: 'adSpend' },
		{ name: 'Agent Nucleo', value: 'nucleo' },
		{ name: 'AI Agent', value: 'agent' },
		{ name: 'Appointment', value: 'appointment' },
		{ name: 'Auto Reply', value: 'autoReply' },
		{ name: 'Backup', value: 'backup' },
		{ name: 'Business Account', value: 'business' },
		{ name: 'Cadence', value: 'cadence' },
		{ name: 'Campaign', value: 'campaign' },
		{ name: 'Chat', value: 'chat' },
		{ name: 'Connection', value: 'connection' },
		{ name: 'Contact', value: 'contact' },
		{ name: 'CSAT', value: 'csat' },
		{ name: 'Custom Field', value: 'customField' },
		{ name: 'Deal', value: 'deal' },
		{ name: 'Follow-Up', value: 'followUp' },
		{ name: 'Form', value: 'form' },
		{ name: 'Group', value: 'group' },
		{ name: 'Integration', value: 'integration' },
		{ name: 'Knowledge Base', value: 'knowledgeBase' },
		{ name: 'Label', value: 'label' },
		{ name: 'Link', value: 'link' },
		{ name: 'Macro', value: 'macro' },
		{ name: 'Media', value: 'media' },
		{ name: 'Message', value: 'message' },
		{ name: 'Metric', value: 'metrics' },
		{ name: 'Note', value: 'note' },
		{ name: 'Notification', value: 'notification' },
		{ name: 'Panel Name', value: 'panelName' },
		{ name: 'Pix Charge', value: 'pixCharge' },
		{ name: 'Product', value: 'product' },
		{ name: 'Quick Reply', value: 'quickReply' },
		{ name: 'Segment', value: 'segment' },
		{ name: 'Task', value: 'task' },
		{ name: 'Team', value: 'team' },
		{ name: 'Template', value: 'template' },
		{ name: 'Training', value: 'training' },
		{ name: 'Workflow', value: 'workflow' },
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
	displayOptions: mostrar('message', ['sendMedia', 'sendTemplate', 'sendButtons', 'sendList', 'sendPoll', 'sendLocation', 'sendContact', 'sendCtaUrl', 'sendAudio', 'sendSticker', 'sendProduct', 'sendCatalog', 'sendFlow', 'sendOtp', 'sendDrip']),
	options: [campoDoAgente, campoDoModo],
};

// JSON parameter sent as an object (accepts text or an object from an expression).
const json = (vazio: string) => `={{ typeof $value === "string" ? JSON.parse($value || "${vazio}") : $value }}`;
const vazioVira = '={{ $value === "" || $value === null ? undefined : $value }}';
const jsonOpcional = '={{ $value === "" || $value === "{}" || $value === "[]" ? undefined : (typeof $value === "string" ? JSON.parse($value) : $value) }}';
const csv = '={{ $value ? String($value).split(",").map((t) => t.trim()).filter((t) => t) : undefined }}';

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
			name: 'Send Audio',
			value: 'sendAudio',
			action: 'Send a voice message',
			description: 'Send an audio from a URL or base64. It arrives as a voice message.',
			routing: { request: { method: 'POST', url: rota('message/sendAudio') } },
		},
		{
			name: 'Send Buttons',
			value: 'sendButtons',
			action: 'Send a message with buttons',
			description: 'Send an interactive message with up to 3 reply buttons',
			routing: { request: { method: 'POST', url: rota('message/sendButtons') } },
		},
		{
			name: 'Send Catalog',
			value: 'sendCatalog',
			action: 'Send the product catalog',
			description: 'Send the catalog of the Meta Commerce Manager, or a list of products by section',
			routing: { request: { method: 'POST', url: rota('message/sendCatalog') } },
		},
		{
			name: 'Send Contact',
			value: 'sendContact',
			action: 'Send a contact card',
			description: 'Send a contact card with name and phone number',
			routing: { request: { method: 'POST', url: rota('message/sendContact') } },
		},
		{
			name: 'Send Correction',
			value: 'edit',
			action: 'Send a correction of a message',
			description: 'Send the corrected text quoting the original message. The official API does not edit sent messages, so it counts as a new message.',
			routing: { request: { method: 'PUT', url: rota('chat/updateMessage') } },
		},
		{
			name: 'Send Drip Sequence',
			value: 'sendDrip',
			action: 'Send a sequence of messages',
			description: 'Send up to 20 messages in order, with a delay between them (up to 120 seconds in total)',
			routing: { request: { method: 'POST', url: rota('message/sendDrip') } },
		},
		{
			name: 'Send Flow',
			value: 'sendFlow',
			action: 'Send a flow form',
			description: 'Send a form built and published in the WhatsApp Manager',
			routing: { request: { method: 'POST', url: rota('message/sendFlow') } },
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
			name: 'Send Product',
			value: 'sendProduct',
			action: 'Send a product',
			description: 'Send one product of the Meta Commerce Manager catalog',
			routing: { request: { method: 'POST', url: rota('message/sendProduct') } },
		},
		{
			name: 'Send Sticker',
			value: 'sendSticker',
			action: 'Send a sticker',
			description: 'Send a WebP sticker from a URL or base64',
			routing: { request: { method: 'POST', url: rota('message/sendSticker') } },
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
		{
			name: 'Send Verification Code',
			value: 'sendOtp',
			action: 'Send a verification code',
			description: 'Send a one-time code with an approved authentication template',
			routing: { request: { method: 'POST', url: rota('message/sendOtp') } },
		},
	],
	default: 'sendText',
};

const camposDeMensagem: INodeProperties[] = [
	numero(
		'message',
		['sendText', 'sendMedia', 'sendTemplate', 'sendButtons', 'sendList', 'sendPoll', 'sendLocation', 'sendContact', 'sendCtaUrl', 'sendAudio', 'sendSticker', 'sendProduct', 'sendCatalog', 'sendFlow', 'sendOtp', 'sendDrip'],
		'Recipient phone number with country and area code',
	),
	numero('message', ['react', 'delete', 'getAll', 'edit'], 'Phone number of the chat'),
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
		displayName: 'Options',
		name: 'templateOptions',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: mostrar('message', ['sendTemplate']),
		options: [
			{
				displayName: 'Components (JSON)',
				name: 'components',
				type: 'json',
				default: '[]',
				description: 'Template components with the variables, in Meta format',
				routing: {
					send: {
						type: 'body',
						property: 'components',
						value: '={{ typeof $value === "string" ? JSON.parse($value || "[]") : $value }}',
					},
				},
			},
			{
				displayName: 'Language',
				name: 'language',
				type: 'string',
				default: 'pt_BR',
				description: 'Template language code',
				routing: { send: { type: 'body', property: 'language' } },
			},
		],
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
	...paginacao('message', ['getAll'], paginarPorOffset),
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
		operacao('Archive', 'archive', 'Archive or unarchive a chat', 'chat/archiveChat'),
		operacao('Get Many', 'getAll', 'Get many chats', 'chat/findContacts', 'Chats of this connection, newest first'),
		operacao('Get Profile Picture', 'getProfilePicture', 'Get the profile picture of a contact', 'chat/fetchProfilePictureUrl', 'The official API rarely shares the picture: most of the time it comes back null'),
		operacao('Update', 'update', 'Update a chat', 'chat/updateConversation', 'Change labels, notes, AI memory, contact name, AI agent, archived or pinned'),
		operacao('Send Typing', 'sendPresence', 'Show typing in a chat', 'chat/sendPresence', 'Show "typing..." to the contact. The official API only shows typing, and only after a message from the contact.'),
		operacao('Toggle AI Agent', 'toggleBot', 'Turn the AI agent on or off in a chat', 'chat/toggleBot'),
		operacao('Mark as Read', 'markAsRead', 'Mark a message as read', 'chat/markMessageAsRead'),
		operacao('Assign', 'assign', 'Assign a chat to a team member', 'chat/assign', 'Hand the chat to a person, who greets the customer as in the inbox', 'conversation'),
		operacao('End Support', 'endSupport', 'End the human support of a chat', 'chat/endSupport', 'Send the goodbye (and the satisfaction survey if asked) and hand the chat back to the AI agent', 'conversation'),
		operacao('Set Priority', 'setPriority', 'Set the priority of a chat', 'chat/setPriority', undefined, 'conversation'),
		operacao('Transfer to Team', 'transfer', 'Transfer a chat to a team', 'chat/transfer', undefined, 'conversation'),
		operacao('Unassign', 'unassign', 'Remove the team member from a chat', 'chat/assign', 'Put the chat back in the queue', 'conversation'),
	],
	default: 'toggleBot',
};

const camposDeConversa: INodeProperties[] = [
	numero('chat', ['toggleBot', 'sendPresence', 'archive', 'getProfilePicture', 'update'], 'Contact phone number'),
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
		displayName: 'Options',
		name: 'presenceOptions',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: mostrar('chat', ['sendPresence']),
		options: [
			{
				displayName: 'Duration (Ms)',
				name: 'delay',
				type: 'number',
				typeOptions: { minValue: 0, maxValue: 25000 },
				default: 3000,
				description: 'How long to show it, in milliseconds (QR Code connections)',
				routing: { send: { type: 'body', property: 'delay' } },
			},
		],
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
		operacao('Normalize Number', 'normalize', 'Normalize a phone number', 'chat/checkIsWhatsApp', 'Return the number in the format WhatsApp uses (JID)'),
		operacao('Create', 'create', 'Create a contact', 'contacts/create', 'Phone keeps only digits; the CPF or CNPJ goes to the protected documents area', 'contact'),
		operacao('Decide Suggestion', 'decideSuggestion', 'Accept or reject a suggestion of the AI', 'contacts/decideSuggestion', 'Accept writes the value on the contact profile'),
		operacao('Delete', 'delete', 'Delete a contact', 'contacts/delete', 'Chats are kept'),
		operacao('Get', 'get', 'Get a contact', 'contacts/get', 'Contact with its chats on this connection', 'contact'),
		operacao('Get Many', 'getAll', 'Get many contacts', 'contacts/list', undefined, 'contacts'),
		operacao('Get Suggestions', 'getSuggestions', 'Get the suggestions of the AI for contact profiles', 'contacts/suggestions', 'Pending ones by default', 'suggestions'),
		operacao('Import', 'import', 'Import contacts', 'contacts/import', 'Up to 500 per call; each row returns created, exists or error'),
		operacao('Merge', 'merge', 'Merge two contacts', 'contacts/merge', 'Merge a duplicate into the contact that stays', 'contact'),
		operacao('Update', 'update', 'Update a contact', 'contacts/update', undefined, 'contact'),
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
			name: 'Create',
			value: 'create',
			action: 'Create a form draft',
			description: 'Draft on this connection. CPF, card, password and bank account fields are refused.',
			routing: { request: { method: 'POST', url: rota('forms/create') }, output: { postReceive: [{ type: 'rootProperty', properties: { property: 'form' } }] } },
		},
		{
			name: 'Get',
			value: 'get',
			action: 'Get a form',
			description: 'Draft and status of a form of this connection, published or not',
			routing: { request: { method: 'POST', url: rota('forms/get') }, output: { postReceive: [{ type: 'rootProperty', properties: { property: 'form' } }] } },
		},
		{
			name: 'Get Many',
			value: 'list',
			action: 'Get many forms',
			description: 'List the forms published on this connection',
			routing: { request: { method: 'POST', url: rota('forms/list') }, output: { postReceive: [{ type: 'rootProperty', properties: { property: 'formularios' } }] } },
		},
		{
			name: 'Get Responses',
			value: 'responses',
			action: 'Get the responses of a form',
			routing: { request: { method: 'POST', url: rota('forms/responses') }, output: { postReceive: [{ type: 'rootProperty', properties: { property: 'respostas' } }] } },
		},
		{
			name: 'Publish',
			value: 'publish',
			action: 'Publish a form',
			description: 'WhatsApp Flow on the official API; questions in the chat on a QR Code connection',
			routing: { request: { method: 'POST', url: rota('forms/publish') } },
		},
		{
			name: 'Send',
			value: 'send',
			action: 'Send a form in a chat',
			description: 'Send a published WhatsApp form to the chat with this number',
			routing: { request: { method: 'POST', url: rota('forms/send') } },
		},
		{
			name: 'Update',
			value: 'update',
			action: 'Update a form draft',
			routing: { request: { method: 'POST', url: rota('forms/update') }, output: { postReceive: [{ type: 'rootProperty', properties: { property: 'form' } }] } },
		},
		{
			name: 'Validate',
			value: 'validate',
			action: 'Validate a form',
			description: 'Checks the draft as the Publish button does, without publishing',
			routing: { request: { method: 'POST', url: rota('forms/validate') } },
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
		description: 'ID of the form in ZAPZ (Get Many lists the published ones)',
		displayOptions: mostrar('form', ['send', 'responses', 'get', 'update', 'validate', 'publish']),
		routing: { send: { type: 'body', property: 'formulario_id' } },
	},
	{
		displayName: 'Options',
		name: 'formOptions',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: mostrar('form', ['send']),
		options: [
			{
				displayName: 'Message',
				name: 'formMessage',
				type: 'string',
				default: '',
				description: 'Text sent with the form (up to 1024 characters)',
				routing: { send: { type: 'body', property: 'mensagem' } },
			},
		],
	},
];

camposDeFormulario.push(...paginacao('form', ['responses'], paginarPorData, 100));

const operacoesDeModelo: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['template'] } },
	options: [
		operacao('Create', 'create', 'Create a template', 'business/createTemplate', 'Send a new template to Meta for approval'),
		operacaoCom('DELETE', 'Delete', 'delete', 'Delete a template', 'business/deleteTemplate', 'Delete the template in every language'),
		operacaoCom('GET', 'Get Many', 'list', 'Get many templates', 'business/getTemplates', 'List the message templates of the WhatsApp Business account, with their status'),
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
		{
			name: 'Create',
			value: 'create',
			action: 'Create a label',
			routing: { request: { method: 'POST', url: rota('tags/create') }, output: { postReceive: [{ type: 'rootProperty', properties: { property: 'tag' } }] } },
		},
		{
			name: 'Delete',
			value: 'deleteLabel',
			action: 'Delete a label',
			routing: { request: { method: 'POST', url: rota('tags/delete') } },
		},
		{
			name: 'Rename',
			value: 'rename',
			action: 'Rename a label',
			routing: { request: { method: 'POST', url: rota('tags/update') }, output: { postReceive: [{ type: 'rootProperty', properties: { property: 'tag' } }] } },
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
		operacao('Get Custom Fields', 'getCustomFields', 'Get the custom fields of deals', 'crm/listCustomFields', 'Fields you can fill in the Custom Fields of a deal', 'fields'),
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
	...paginacao('deal', ['getAll'], paginarPorOffset),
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
		operacao('Get', 'get', 'Get an AI agent', 'agent/get', 'Prompt, model, tools, linked knowledge bases and status', 'agent'),
		operacao('Get Many', 'getAll', 'Get many AI agents', 'agent/list', 'Active AI agents of this connection and the ones for all connections', 'agents'),
		operacao('Get Models', 'getModels', 'Get the AI models available', 'agent/listModels', 'AI connections of the account and the models each one offers', 'ai_connections'),
		operacao('Get Voice', 'getVoice', 'Get the voice of an AI agent', 'agent/getVoice', 'Whether the agent answers in text, in audio or lets the AI decide, and the chosen voice'),
		operacao('Set Active', 'setActive', 'Turn an AI agent on or off', 'agent/setActive'),
		operacao('Set Tool Active', 'setToolActive', 'Turn a tool of an AI agent on or off', 'agent/setToolActive', 'The tool ID comes from Get. Published right away unless Publish is off.'),
		operacao('Set Voice Mode', 'setVoiceMode', 'Change how an AI agent answers', 'agent/setVoiceMode', 'Text, audio or AI decides. Audio needs the voice chosen in the panel. Owner key only.'),
		operacao('Update', 'update', 'Update an AI agent', 'agent/update', 'Change name, prompt, model or settings. Published right away unless Publish is off (then it stays as a draft).'),
	],
	default: 'getAll',
};

// ── AI agents, knowledge bases and workflows (API v2 plan 022, phase 3, batch D) ──

const DO_AGENTE = 'AI agent. Inactive agents are not listed: specify their ID using an expression.';

const escolherAgente = (resource: string, operation: string[]): INodeProperties => ({
	displayName: 'Agent Name or ID',
	name: 'agent_id',
	type: 'options',
	typeOptions: lista('agent/list', 'agents', 'name', 'agent_id'),
	required: true,
	default: '',
	description: `${DO_AGENTE} ${DINAMICA}`,
	displayOptions: mostrar(resource, operation),
	routing: { send: { type: 'body', property: 'agent_id' } },
});

const ligado = (resource: string, description: string): INodeProperties => ({
	displayName: 'Active',
	name: 'active',
	type: 'boolean',
	required: true,
	default: true,
	description,
	displayOptions: mostrar(resource, ['setActive']),
	routing: { send: { type: 'body', property: 'active' } },
});

const camposDeAgente: INodeProperties[] = [
	escolherAgente('agent', ['get', 'getVoice', 'setActive', 'setToolActive', 'setVoiceMode', 'update']),
	ligado('agent', 'Whether the agent answers the chats'),
	{ displayName: 'Tool ID', name: 'tool_id', type: 'string', required: true, default: '', description: 'ID of the tool (Get lists the tools of the agent)', displayOptions: mostrar('agent', ['setToolActive']), routing: { send: { type: 'body', property: 'tool_id' } } },
	{ displayName: 'Active', name: 'toolActive', type: 'boolean', required: true, default: true, description: 'Whether the agent can use the tool', displayOptions: mostrar('agent', ['setToolActive']), routing: { send: { type: 'body', property: 'active' } } },
	{ displayName: 'Publish', name: 'publishTool', type: 'boolean', default: true, description: 'Whether to publish right away. Off keeps the change as a draft.', displayOptions: mostrar('agent', ['setToolActive']), routing: { send: { type: 'body', property: 'publish' } } },
	{
		displayName: 'Mode',
		name: 'voiceMode',
		type: 'options',
		options: [
			{ name: 'AI Decides', value: 'ai_decides' },
			{ name: 'Always Audio', value: 'audio' },
			{ name: 'Text Only', value: 'text' },
		],
		default: 'text',
		displayOptions: mostrar('agent', ['setVoiceMode']),
		routing: { send: { type: 'body', property: 'mode' } },
	},
	{
		displayName: 'Update Fields',
		name: 'agentFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: mostrar('agent', ['update']),
		options: [
			{ displayName: 'AI Connection ID', name: 'ai_connection_id', type: 'string', default: '', description: 'AI connection of the model (Get Models lists them). Send together with Model ID.', routing: { send: { type: 'body', property: 'ai_connection_id' } } },
			{ displayName: 'Hand Off to a Person', name: 'handoff_enabled', type: 'boolean', default: true, description: 'Whether the agent hands the chat to a person when asked', routing: { send: { type: 'body', property: 'handoff_enabled' } } },
			{ displayName: 'Model ID', name: 'model_id', type: 'string', default: '', description: 'Model of the AI connection (Get Models lists them)', routing: { send: { type: 'body', property: 'model_id' } } },
			{ displayName: 'Name', name: 'name', type: 'string', default: '', description: 'Up to 60 characters', routing: { send: { type: 'body', property: 'name' } } },
			{ displayName: 'Pause When a Person Replies', name: 'pause_on_human_message', type: 'boolean', default: true, description: 'Whether the agent stops when someone of the team replies in the chat', routing: { send: { type: 'body', property: 'pause_on_human_message' } } },
			{ displayName: 'Prompt', name: 'system_prompt', type: 'string', typeOptions: { rows: 6 }, default: '', description: 'Instructions of the agent', routing: { send: { type: 'body', property: 'system_prompt' } } },
			{ displayName: 'Publish', name: 'publish', type: 'boolean', default: true, description: 'Whether the change goes live now. Off keeps it as a draft for review in ZAPZ.', routing: { send: { type: 'body', property: 'publish' } } },
			{ displayName: 'Temperature', name: 'temperature', type: 'number', typeOptions: { minValue: 0, maxValue: 2, numberPrecision: 1 }, default: 0.7, description: 'Lower is more predictable', routing: { send: { type: 'body', property: 'temperature' } } },
		],
	},
];

const operacoesDeBase: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['knowledgeBase'] } },
	options: [
		operacao('Add Text', 'addText', 'Add a text to a knowledge base', 'knowledge/addText', 'Indexed for the agents linked to the base, as in ZAPZ'),
		operacao('Create', 'create', 'Create a knowledge base', 'knowledge/createBase', undefined, 'base'),
		operacao('Get', 'get', 'Get a knowledge base or a file', 'knowledge/get', 'With a base: its files. With a file: its text, one page at a time.'),
		operacao('Get Many', 'getAll', 'Get many knowledge bases', 'knowledge/list', undefined, 'bases'),
		operacao('Link to Agent', 'link', 'Link a knowledge base to an AI agent', 'knowledge/link'),
		operacao('Unlink From Agent', 'unlink', 'Unlink a knowledge base from an AI agent', 'knowledge/unlink'),
	],
	default: 'getAll',
};

const escolherBase = (operation: string[], obrigatorio: boolean): INodeProperties => ({
	displayName: 'Knowledge Base Name or ID',
	name: 'base_id',
	type: 'options',
	typeOptions: lista('knowledge/list', 'bases', 'name', 'base_id'),
	required: obrigatorio,
	default: '',
	description: `${obrigatorio ? '' : 'Leave empty to read a file instead. '}${DINAMICA}`,
	displayOptions: mostrar('knowledgeBase', operation),
	routing: { send: { type: 'body', property: 'base_id', value: '={{ $value || undefined }}' } },
});

const camposDeBase: INodeProperties[] = [
	escolherBase(['addText', 'link', 'unlink'], true),
	escolherBase(['get'], false),
	escolherAgente('knowledgeBase', ['link', 'unlink']),
	{
		displayName: 'Additional Fields',
		name: 'knowledgeGetFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: mostrar('knowledgeBase', ['get']),
		options: [
			{ displayName: 'File ID', name: 'file_id', type: 'string', default: '', description: 'Read this file instead of the base', routing: { send: { type: 'body', property: 'file_id' } } },
			{ displayName: 'Page', name: 'page', type: 'number', typeOptions: { minValue: 1 }, default: 1, description: 'Page of the file text', routing: { send: { type: 'body', property: 'page' } } },
		],
	},
	{ displayName: 'Name', name: 'baseName', type: 'string', required: true, default: '', description: 'Up to 80 characters', displayOptions: mostrar('knowledgeBase', ['create']), routing: { send: { type: 'body', property: 'name' } } },
	{ displayName: 'Description', name: 'baseDescription', type: 'string', default: '', description: 'Up to 300 characters', displayOptions: mostrar('knowledgeBase', ['create']), routing: { send: { type: 'body', property: 'description', value: '={{ $value || undefined }}' } } },
	{ displayName: 'Title', name: 'knowledgeTitle', type: 'string', required: true, default: '', description: 'Up to 120 characters', displayOptions: mostrar('knowledgeBase', ['addText']), routing: { send: { type: 'body', property: 'title' } } },
	{ displayName: 'Text', name: 'knowledgeText', type: 'string', typeOptions: { rows: 8 }, required: true, default: '', description: 'From 20 to 50,000 characters', displayOptions: mostrar('knowledgeBase', ['addText']), routing: { send: { type: 'body', property: 'text' } } },
];

const operacoesDeFluxo: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['workflow'] } },
	options: [
		operacao('Get', 'get', 'Get a ZAPZ workflow', 'workflow/get', 'Blocks and links, published and draft. Secrets come masked.', 'workflow'),
		operacao('Get Executions', 'getExecutions', 'Get the executions of ZAPZ workflows', 'workflow/executions', undefined, 'executions'),
		operacao('Get Many', 'getAll', 'Get many ZAPZ workflows', 'workflow/list', undefined, 'workflows'),
		operacao('Run', 'run', 'Run a ZAPZ workflow for a customer', 'workflow/run', 'Starts at the external start block, or at the message triggers. The workflow must be on. WhatsApp only.'),
		operacao('Set Active', 'setActive', 'Turn a ZAPZ workflow on or off', 'workflow/setActive', 'Turning on checks the workflow as ZAPZ does'),
	],
	default: 'getAll',
};

const camposDeFluxo: INodeProperties[] = [
	{
		displayName: 'Workflow Name or ID',
		name: 'workflow_id',
		type: 'options',
		typeOptions: lista('workflow/list', 'workflows', 'name', 'workflow_id'),
		required: true,
		default: '',
		description: `ZAPZ workflow. ${DINAMICA}.`,
		displayOptions: mostrar('workflow', ['get', 'setActive', 'run']),
		routing: { send: { type: 'body', property: 'workflow_id' } },
	},
	ligado('workflow', 'Whether the workflow runs'),
	numero('workflow', ['run'], 'Phone number of the customer, with country and area code'),
	{
		displayName: 'Additional Fields',
		name: 'runFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: mostrar('workflow', ['run']),
		options: [
			{ displayName: 'Contact Name', name: 'name', type: 'string', default: '', description: 'Used when the chat does not exist yet', routing: { send: { type: 'body', property: 'name' } } },
			{ displayName: 'Data (JSON)', name: 'data', type: 'json', default: '{}', description: 'Values the workflow can read, up to 20 kB', routing: { send: { type: 'body', property: 'data', value: json('{}') } } },
		],
	},
	...paginacao('workflow', ['getExecutions'], paginarPorOffset, 100),
	{
		displayName: 'Filters',
		name: 'executionFilters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: mostrar('workflow', ['getExecutions']),
		options: [
			{ displayName: 'Days', name: 'days', type: 'number', typeOptions: { minValue: 1, maxValue: 90 }, default: 7, description: 'How many days back', routing: { send: { type: 'body', property: 'days' } } },
			{
				displayName: 'Status',
				name: 'status',
				type: 'options',
				options: [
					{ name: 'Completed', value: 'completed' },
					{ name: 'Completed With Errors', value: 'completed_with_errors' },
					{ name: 'Failed', value: 'failed' },
					{ name: 'Running', value: 'running' },
					{ name: 'Waiting', value: 'waiting' },
				],
				default: 'failed',
				routing: { send: { type: 'body', property: 'status' } },
			},
			{ displayName: 'Workflow ID', name: 'workflow_id', type: 'string', default: '', description: 'Only this workflow', routing: { send: { type: 'body', property: 'workflow_id' } } },
		],
	},
];

// ── Links, products, media library and forms (API v2 plan 022, phase 3, batch E) ──

// Comma-separated text sent as a list.
const separado = '={{ $value ? String($value).split(",").map((t) => t.trim()).filter((t) => t) : undefined }}';

const operacoesDeLink: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['link'] } },
	options: [
		operacao('Create Campaign Link', 'createCampaign', 'Create a campaign link', 'links/createCampaign', 'wa.me link with a ready message, on this connection. Chats that arrive with the message are credited to the link.', 'link'),
		operacao('Create Redirect Link', 'createRedirect', 'Create a redirect link', 'links/createRedirect', 'Short link that spreads contacts across numbers. It must include this connection.', 'link'),
		operacao('Delete', 'delete', 'Delete a link', 'links/delete'),
		operacao('Get Many', 'getAll', 'Get many links', 'links/list', 'Campaign links of this connection and redirect links that include it', 'links'),
		operacao('Get Stats', 'stats', 'Get the clicks of a link', 'links/stats', 'Campaign link: hits and people per day. Redirect link: total clicks.'),
		operacao('Update', 'update', 'Update a link', 'links/update', undefined, 'link'),
	],
	default: 'getAll',
};

const camposDoLink = (comNome: boolean): INodeProperties[] => [
	...(comNome ? [{ displayName: 'Name', name: 'name', type: 'string' as const, default: '', routing: { send: { type: 'body' as const, property: 'name' } } }] : []),
	{ displayName: 'Active', name: 'active', type: 'boolean', default: true, description: 'Whether the link works', routing: { send: { type: 'body', property: 'active' } } },
	{ displayName: 'Connection IDs', name: 'connection_ids', type: 'string', default: '', description: 'Redirect link only: comma-separated connections of the rotation', routing: { send: { type: 'body', property: 'connection_ids', value: separado } } },
	{ displayName: 'Expires At', name: 'expires_at', type: 'dateTime', default: '', description: 'Campaign link only: date the link stops working', routing: { send: { type: 'body', property: 'expires_at' } } },
	{ displayName: 'Message', name: 'message', type: 'string', typeOptions: { rows: 3 }, default: '', description: 'Ready message (campaign link: at least 20 characters)', routing: { send: { type: 'body', property: 'message' } } },
	{ displayName: 'Tags', name: 'tags', type: 'string', default: '', description: 'Campaign link only: comma-separated labels applied to who arrives', routing: { send: { type: 'body', property: 'tags', value: separado } } },
	{ displayName: 'Usage Limit', name: 'usage_limit', type: 'number', typeOptions: { minValue: 1 }, default: 100, description: 'Campaign link only: max number of people', routing: { send: { type: 'body', property: 'usage_limit' } } },
];

const camposDeLink: INodeProperties[] = [
	{
		displayName: 'Link Name or ID',
		name: 'link_id',
		type: 'options',
		typeOptions: lista('links/list', 'links', 'name', 'link_id'),
		required: true,
		default: '',
		description: `Link of this connection. ${DINAMICA}.`,
		displayOptions: mostrar('link', ['update', 'delete', 'stats']),
		routing: { send: { type: 'body', property: 'link_id' } },
	},
	{ displayName: 'Name', name: 'linkName', type: 'string', required: true, default: '', displayOptions: mostrar('link', ['createCampaign', 'createRedirect']), routing: { send: { type: 'body', property: 'name' } } },
	{ displayName: 'Message', name: 'linkMessage', type: 'string', typeOptions: { rows: 3 }, required: true, default: '', description: 'Ready message, at least 20 characters', displayOptions: mostrar('link', ['createCampaign']), routing: { send: { type: 'body', property: 'message' } } },
	{
		displayName: 'Additional Fields',
		name: 'campaignLinkFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: mostrar('link', ['createCampaign']),
		options: camposDoLink(false).filter((c) => !['connection_ids', 'message'].includes(c.name)),
	},
	{
		displayName: 'Additional Fields',
		name: 'redirectLinkFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: mostrar('link', ['createRedirect']),
		options: camposDoLink(false).filter((c) => ['active', 'connection_ids', 'message'].includes(c.name)),
	},
	{
		displayName: 'Update Fields',
		name: 'linkUpdateFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: mostrar('link', ['update']),
		options: camposDoLink(true),
	},
	{ displayName: 'Days', name: 'days', type: 'number', typeOptions: { minValue: 1, maxValue: 365 }, default: 30, description: 'How many days back', displayOptions: mostrar('link', ['stats']), routing: { send: { type: 'body', property: 'days' } } },
];

const operacoesDeProduto: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['product'] } },
	options: [
		operacao('Create', 'create', 'Create a product', 'products/create', 'Catalog of the whole account. Owner key only.', 'product'),
		operacao('Delete', 'delete', 'Delete a product', 'products/delete'),
		operacao('Get Many', 'getAll', 'Get many products', 'products/list', undefined, 'products'),
		operacao('Update', 'update', 'Update a product', 'products/update', undefined, 'product'),
	],
	default: 'getAll',
};

const camposDoProduto: INodeProperties[] = [
	{ displayName: 'Active', name: 'active', type: 'boolean', default: true, description: 'Whether the product shows in the catalog', routing: { send: { type: 'body', property: 'active' } } },
	{ displayName: 'Category', name: 'category', type: 'string', default: '', routing: { send: { type: 'body', property: 'category' } } },
	{ displayName: 'Currency', name: 'currency', type: 'string', default: 'BRL', routing: { send: { type: 'body', property: 'currency' } } },
	{ displayName: 'Custom Fields (JSON)', name: 'custom_fields', type: 'json', default: '{}', description: 'Product field values by key. Use Custom Field with Applies To set to Product to find the keys. On update, null removes a value.', routing: { send: { type: 'body', property: 'custom_fields', value: json('{}') } } },
	{ displayName: 'Description', name: 'description', type: 'string', typeOptions: { rows: 3 }, default: '', routing: { send: { type: 'body', property: 'description' } } },
	{ displayName: 'Purchase URL', name: 'purchase_url', type: 'string', default: '', description: 'HTTP or HTTPS purchase link. An empty string clears the link.', routing: { send: { type: 'body', property: 'purchase_url' } } },
	{ displayName: 'SKU', name: 'sku', type: 'string', default: '', description: 'Product code, up to 60 characters. An empty string clears the code.', routing: { send: { type: 'body', property: 'sku' } } },
	{ displayName: 'Stock Quantity', name: 'stock_quantity', type: 'number', typeOptions: { minValue: 0, maxValue: 1000000000, numberPrecision: 0 }, default: 0, description: 'Units available. Zero means out of stock. Omit this field to leave stock unchanged.', routing: { send: { type: 'body', property: 'stock_quantity' } } },
];

const camposDeProduto: INodeProperties[] = [
	{
		displayName: 'Product Name or ID',
		name: 'product_id',
		type: 'options',
		typeOptions: lista('products/list', 'products', 'name', 'product_id'),
		required: true,
		default: '',
		description: `Product of the catalog. ${DINAMICA}.`,
		displayOptions: mostrar('product', ['update', 'delete']),
		routing: { send: { type: 'body', property: 'product_id' } },
	},
	{ displayName: 'Name', name: 'productName', type: 'string', required: true, default: '', displayOptions: mostrar('product', ['create']), routing: { send: { type: 'body', property: 'name' } } },
	{ displayName: 'Price', name: 'price', type: 'number', typeOptions: { minValue: 0, numberPrecision: 2 }, required: true, default: 0, description: '19.9 is 19.90 in the currency', displayOptions: mostrar('product', ['create']), routing: { send: { type: 'body', property: 'price' } } },
	{
		displayName: 'Additional Fields',
		name: 'productFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: mostrar('product', ['create']),
		options: camposDoProduto,
	},
	{
		displayName: 'Update Fields',
		name: 'productUpdateFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: mostrar('product', ['update']),
		options: [
			...camposDoProduto,
			{ displayName: 'Name', name: 'name', type: 'string', default: '', routing: { send: { type: 'body', property: 'name' } } },
			{ displayName: 'Price', name: 'price', type: 'number', typeOptions: { minValue: 0, numberPrecision: 2 }, default: 0, routing: { send: { type: 'body', property: 'price' } } },
		],
	},
	...paginacao('product', ['getAll'], paginarPorOffset, 200),
	{
		displayName: 'Filters',
		name: 'productFilters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: mostrar('product', ['getAll']),
		options: [
			{ displayName: 'Active', name: 'active', type: 'boolean', default: true, description: 'Whether to return only active (on) or only inactive (off) products', routing: { send: { type: 'body', property: 'active' } } },
			{ displayName: 'Search', name: 'search', type: 'string', default: '', description: 'Part of the name', routing: { send: { type: 'body', property: 'search' } } },
		],
	},
];

const operacoesDeMidia: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['media'] } },
	options: [
		operacao('Delete', 'delete', 'Delete a file of the media library', 'media/delete'),
		operacao('Get Many', 'getAll', 'Get many files of the media library', 'media/list', 'Files of this connection and of the whole account, with a link valid for 1 hour', 'files'),
		operacao('Upload', 'upload', 'Upload a file to the media library', 'media/upload', 'Up to 16 MB. Owner key only.', 'media'),
	],
	default: 'getAll',
};

const camposDeMidia: INodeProperties[] = [
	{
		displayName: 'File Name or ID',
		name: 'media_id',
		type: 'options',
		typeOptions: lista('media/list', 'files', 'file_name', 'media_id'),
		required: true,
		default: '',
		description: `File of the media library. ${DINAMICA}.`,
		displayOptions: mostrar('media', ['delete']),
		routing: { send: { type: 'body', property: 'media_id' } },
	},
	{ displayName: 'File Name', name: 'file_name', type: 'string', required: true, default: '', placeholder: 'menu.pdf', displayOptions: mostrar('media', ['upload']), routing: { send: { type: 'body', property: 'file_name' } } },
	{
		displayName: 'MIME Type',
		name: 'mime_type',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'application/pdf',
		description: 'JPG, PNG and WEBP images; MP3, M4A, OGG, AAC, AMR and OPUS audio; MP4 and 3GP video; PDF, Word, Excel, PowerPoint and TXT',
		displayOptions: mostrar('media', ['upload']),
		routing: { send: { type: 'body', property: 'mime_type' } },
	},
	{
		displayName: 'Source',
		name: 'source',
		type: 'options',
		options: [
			{ name: 'Base64', value: 'base64' },
			{ name: 'URL', value: 'url' },
		],
		default: 'url',
		displayOptions: mostrar('media', ['upload']),
	},
	{ displayName: 'File URL', name: 'url', type: 'string', required: true, default: '', placeholder: 'https://example.com/menu.pdf', description: 'HTTPS address of the file', displayOptions: { show: { resource: ['media'], operation: ['upload'], source: ['url'] } }, routing: { send: { type: 'body', property: 'url' } } },
	{ displayName: 'Base64 Content', name: 'base64', type: 'string', required: true, default: '', description: 'File content in base64. From a binary field: {{ $binary.data.data }}.', displayOptions: { show: { resource: ['media'], operation: ['upload'], source: ['base64'] } }, routing: { send: { type: 'body', property: 'base64' } } },
	{
		displayName: 'Scope',
		name: 'scope',
		type: 'options',
		options: [
			{ name: 'This Connection', value: 'connection' },
			{ name: 'Whole Account', value: 'account' },
		],
		default: 'connection',
		displayOptions: mostrar('media', ['upload']),
		routing: { send: { type: 'body', property: 'scope' } },
	},
	{
		displayName: 'Type',
		name: 'type',
		type: 'options',
		options: [
			{ name: 'All', value: '' },
			{ name: 'Audio', value: 'audio' },
			{ name: 'Document', value: 'document' },
			{ name: 'Image', value: 'image' },
			{ name: 'Video', value: 'video' },
		],
		default: '',
		displayOptions: mostrar('media', ['getAll']),
		routing: { send: { type: 'body', property: 'type', value: '={{ $value || undefined }}' } },
	},
];

camposDeFormulario.push(
	{ displayName: 'Name', name: 'formName', type: 'string', required: true, default: '', description: 'Up to 80 characters', displayOptions: mostrar('form', ['create']), routing: { send: { type: 'body', property: 'name' } } },
	{
		displayName: 'Definition (JSON)',
		name: 'formDefinition',
		type: 'json',
		required: true,
		default: '{\n  "nome": "Sign up",\n  "categoria": "SIGN_UP",\n  "telas": [{ "titulo": "Data", "botao": "Send", "campos": [{ "chave": "nome", "tipo": "texto", "rotulo": "Name", "obrigatorio": true }] }]\n}',
		description: 'Screens and fields of the form, as in the ZAPZ API reference',
		displayOptions: mostrar('form', ['create']),
		routing: { send: { type: 'body', property: 'definition', value: json('{}') } },
	},
	{
		displayName: 'Additional Fields',
		name: 'formFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: mostrar('form', ['create']),
		options: [
			{ displayName: 'Message (JSON)', name: 'message', type: 'json', default: '{}', description: 'Text of the message that carries the form', routing: { send: { type: 'body', property: 'message', value: json('{}') } } },
			{ displayName: 'Valid Hours', name: 'valid_hours', type: 'number', typeOptions: { minValue: 1, maxValue: 168 }, default: 72, description: 'How long a sent form can be answered', routing: { send: { type: 'body', property: 'valid_hours' } } },
		],
	},
	{
		displayName: 'Update Fields',
		name: 'formUpdateFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: mostrar('form', ['update']),
		options: [
			{ displayName: 'Definition (JSON)', name: 'definition', type: 'json', default: '{}', description: 'Screens and fields of the form', routing: { send: { type: 'body', property: 'definition', value: json('{}') } } },
			{ displayName: 'Message (JSON)', name: 'message', type: 'json', default: '{}', description: 'Text of the message that carries the form', routing: { send: { type: 'body', property: 'message', value: json('{}') } } },
			{ displayName: 'Name', name: 'name', type: 'string', default: '', description: 'Up to 80 characters', routing: { send: { type: 'body', property: 'name' } } },
			{ displayName: 'Valid Hours', name: 'valid_hours', type: 'number', typeOptions: { minValue: 1, maxValue: 168 }, default: 72, description: 'How long a sent form can be answered', routing: { send: { type: 'body', property: 'valid_hours' } } },
		],
	},
);

// ── Support: contacts, labels, quick replies, team, notes, assignment, macros and Pix (API v2 plan 022, phase 2) ──

const conversa = (resource: string, operation: string[]) => numero(resource, operation, 'Phone number of the chat, with country and area code');

const camposDoContato: INodeProperties[] = [
	{ displayName: 'Bio', name: 'bio', type: 'string', typeOptions: { rows: 3 }, default: '', routing: { send: { type: 'body', property: 'bio' } } },
	{ displayName: 'City', name: 'city', type: 'string', default: '', routing: { send: { type: 'body', property: 'city' } } },
	{ displayName: 'Company Name', name: 'company_name', type: 'string', default: '', routing: { send: { type: 'body', property: 'company_name' } } },
	{ displayName: 'Complement', name: 'address_complement', type: 'string', default: '', routing: { send: { type: 'body', property: 'address_complement' } } },
	{ displayName: 'Country', name: 'country', type: 'string', default: '', routing: { send: { type: 'body', property: 'country' } } },
	{ displayName: 'Custom Fields (JSON)', name: 'custom_fields', type: 'json', default: '{}', description: 'Values of the custom fields you created, as key and value. On update, fields sent are merged and a null value removes the field.', routing: { send: { type: 'body', property: 'custom_fields', value: json('{}') } } },
	{
		displayName: 'Decision Role',
		name: 'decision_role',
		type: 'options',
		options: [
			{ name: 'Decision Maker', value: 'decision_maker' },
			{ name: 'Influencer', value: 'influencer' },
			{ name: 'User', value: 'user' },
		],
		default: 'decision_maker',
		description: 'Role of the contact in the purchase',
		routing: { send: { type: 'body', property: 'decision_role' } },
	},
	{ displayName: 'District', name: 'address_district', type: 'string', default: '', routing: { send: { type: 'body', property: 'address_district' } } },
	{ displayName: 'Document (CPF or CNPJ)', name: 'document', type: 'string', default: '', description: 'Stored in the protected documents area', routing: { send: { type: 'body', property: 'document' } } },
	{ displayName: 'Email', name: 'email', type: 'string', placeholder: 'name@email.com', default: '', routing: { send: { type: 'body', property: 'email' } } },
	{ displayName: 'Job Title', name: 'job_title', type: 'string', default: '', routing: { send: { type: 'body', property: 'job_title' } } },
	{
		displayName: 'Kind',
		name: 'kind',
		type: 'options',
		options: [
			{ name: 'Company', value: 'company' },
			{ name: 'Person', value: 'person' },
		],
		default: 'person',
		routing: { send: { type: 'body', property: 'kind' } },
	},
	{ displayName: 'Last Name', name: 'last_name', type: 'string', default: '', routing: { send: { type: 'body', property: 'last_name' } } },
	{ displayName: 'Main Pain', name: 'main_pain', type: 'string', typeOptions: { rows: 2 }, default: '', description: 'Main problem the contact wants solved', routing: { send: { type: 'body', property: 'main_pain' } } },
	{ displayName: 'Phone', name: 'phone', type: 'string', default: '', placeholder: '5511999999999', description: 'With country and area code', routing: { send: { type: 'body', property: 'phone' } } },
	{ displayName: 'Postal Code (CEP)', name: 'address_cep', type: 'string', default: '', routing: { send: { type: 'body', property: 'address_cep' } } },
	{ displayName: 'State', name: 'address_state', type: 'string', default: '', placeholder: 'SP', description: 'Two-letter state code', routing: { send: { type: 'body', property: 'address_state' } } },
	{ displayName: 'Street', name: 'address_street', type: 'string', default: '', routing: { send: { type: 'body', property: 'address_street' } } },
	{ displayName: 'Street Number', name: 'address_number', type: 'string', default: '', routing: { send: { type: 'body', property: 'address_number' } } },
	{ displayName: 'Trade Name', name: 'trade_name', type: 'string', default: '', routing: { send: { type: 'body', property: 'trade_name' } } },
];

const camposDeContatoNovos: INodeProperties[] = [
	{
		displayName: 'First Name',
		name: 'first_name',
		type: 'string',
		required: true,
		default: '',
		displayOptions: mostrar('contact', ['create']),
		routing: { send: { type: 'body', property: 'first_name' } },
	},
	{
		displayName: 'Additional Fields',
		name: 'contactFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: mostrar('contact', ['create']),
		options: camposDoContato,
	},
	idDe('Contact ID', 'contact_id', 'contact', ['get', 'update', 'delete'], 'ID of the contact (Get Many lists them)'),
	{
		displayName: 'Update Fields',
		name: 'contactUpdate',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: mostrar('contact', ['update']),
		options: [
			...camposDoContato,
			{ displayName: 'First Name', name: 'first_name', type: 'string', default: '', routing: { send: { type: 'body', property: 'first_name' } } },
		],
	},
	idDe('Contact to Keep', 'keep_id', 'contact', ['merge'], 'ID of the contact that stays'),
	idDe('Suggestion ID', 'suggestion_id', 'contact', ['decideSuggestion'], 'ID of the suggestion (Get Suggestions lists them)'),
	{ displayName: 'Accept', name: 'accept', type: 'boolean', required: true, default: true, description: 'Whether to write the suggestion on the contact profile. Off rejects it.', displayOptions: mostrar('contact', ['decideSuggestion']), routing: { send: { type: 'body', property: 'accept' } } },
	{
		displayName: 'Filters',
		name: 'suggestionFilters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: mostrar('contact', ['getSuggestions']),
		options: [
			{ displayName: 'Contact ID', name: 'contact_id', type: 'string', default: '', routing: { send: { type: 'body', property: 'contact_id' } } },
			{
				displayName: 'Status',
				name: 'status',
				type: 'options',
				options: [
					{ name: 'Accepted', value: 'accepted' },
					{ name: 'All', value: 'all' },
					{ name: 'Pending', value: 'pending' },
					{ name: 'Rejected', value: 'rejected' },
				],
				default: 'pending',
				routing: { send: { type: 'body', property: 'status' } },
			},
		],
	},
	idDe('Contact to Remove', 'remove_id', 'contact', ['merge'], 'ID of the contact merged into the one that stays'),
	{
		displayName: 'Contacts (JSON)',
		name: 'contacts',
		type: 'json',
		required: true,
		default: '[{ "first_name": "Ana", "phone": "5511999999999" }]',
		description: 'Up to 500 contacts, each with first_name and the same fields as Create',
		displayOptions: mostrar('contact', ['import']),
		routing: { send: { type: 'body', property: 'contacts', value: json('[]') } },
	},
	...paginacao('contact', ['getAll'], paginarPorOffset),
	{
		displayName: 'Filters',
		name: 'contactFilters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: mostrar('contact', ['getAll']),
		options: [
			{ displayName: 'Search', name: 'busca', type: 'string', default: '', description: 'Name, phone, email or company', routing: { send: { type: 'body', property: 'busca' } } },
		],
	},
];

const etiquetaDaLista: INodeProperties = {
	displayName: 'Label Name or ID',
	name: 'tag_id',
	type: 'options',
	typeOptions: lista('tags/list', 'tags', 'tag', 'tag_id'),
	required: true,
	default: '',
	description: DINAMICA,
	displayOptions: mostrar('label', ['rename', 'deleteLabel']),
	routing: { send: { type: 'body', property: 'tag_id' } },
};

const camposDeEtiquetaNovos: INodeProperties[] = [
	etiquetaDaLista,
	{
		displayName: 'Name',
		name: 'tag',
		type: 'string',
		required: true,
		default: '',
		displayOptions: mostrar('label', ['create', 'rename']),
		routing: { send: { type: 'body', property: 'tag' } },
	},
	{
		displayName: 'Scope',
		name: 'scope',
		type: 'options',
		options: [
			{ name: 'This Connection', value: 'connection' },
			{ name: 'All Connections', value: 'account' },
		],
		default: 'connection',
		displayOptions: mostrar('label', ['create']),
		routing: { send: { type: 'body', property: 'scope' } },
	},
];

const operacoesDeResposta: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['quickReply'] } },
	options: [
		operacao('Create', 'create', 'Create a quick reply', 'quickReplies/create', undefined, 'quick_reply'),
		operacao('Delete', 'delete', 'Delete a quick reply', 'quickReplies/delete'),
		operacao('Get Many', 'getAll', 'Get many quick replies', 'quickReplies/list', undefined, 'quick_replies'),
		operacao('Update', 'update', 'Update a quick reply', 'quickReplies/update', undefined, 'quick_reply'),
	],
	default: 'getAll',
};

const camposDaResposta = (obrigatorio: boolean): INodeProperties[] => [
	{ displayName: 'Content', name: 'content', type: 'string', typeOptions: { rows: 4 }, required: obrigatorio, default: '', routing: { send: { type: 'body', property: 'content' } } },
	{ displayName: 'Shortcut', name: 'shortcut', type: 'string', required: obrigatorio, default: '', placeholder: 'price', description: 'Letters, numbers, - and _', routing: { send: { type: 'body', property: 'shortcut' } } },
	{ displayName: 'Title', name: 'title', type: 'string', required: obrigatorio, default: '', routing: { send: { type: 'body', property: 'title' } } },
];

const camposDeResposta: INodeProperties[] = [
	...camposDaResposta(true).map((c) => ({ ...c, displayOptions: mostrar('quickReply', ['create']) })),
	{
		displayName: 'Quick Reply Name or ID',
		name: 'quick_reply_id',
		type: 'options',
		typeOptions: lista('quickReplies/list', 'quick_replies', 'title', 'quick_reply_id'),
		required: true,
		default: '',
		description: DINAMICA,
		displayOptions: mostrar('quickReply', ['update', 'delete']),
		routing: { send: { type: 'body', property: 'quick_reply_id' } },
	},
	{
		displayName: 'Update Fields',
		name: 'quickReplyUpdate',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: mostrar('quickReply', ['update']),
		options: camposDaResposta(false),
	},
];

const operacoesDeEquipe: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['team'] } },
	options: [
		operacao('Get Members', 'getMembers', 'Get the team members', 'team/list', 'People of the team, the owner included', 'members'),
		operacao('Get Teams', 'getTeams', 'Get the teams', 'team/list', 'Teams a chat can be transferred to', 'teams'),
	],
	default: 'getMembers',
};

const membro = (name: string, displayName: string, operation: string[]): INodeProperties => ({
	displayName,
	name,
	type: 'options',
	typeOptions: lista('team/list', 'members', 'name', 'user_id'),
	required: true,
	default: '',
	description: DINAMICA,
	displayOptions: mostrar('chat', operation),
	routing: { send: { type: 'body', property: 'operator_user_id' } },
});

const operacoesDeNota: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['note'] } },
	options: [
		operacao('Create', 'create', 'Create an internal note', 'notes/create', 'Internal note in the chat. The customer never sees it; people mentioned are notified.', 'note'),
		operacao('Get Many', 'getAll', 'Get many internal notes', 'notes/list', 'Notes of the chat that this key can see', 'notes'),
	],
	default: 'create',
};

const camposDeNota: INodeProperties[] = [
	conversa('note', ['create', 'getAll']),
	{
		displayName: 'Content',
		name: 'content',
		type: 'string',
		typeOptions: { rows: 3 },
		required: true,
		default: '',
		displayOptions: mostrar('note', ['create']),
		routing: { send: { type: 'body', property: 'content' } },
	},
	{
		displayName: 'Additional Fields',
		name: 'noteFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: mostrar('note', ['create']),
		options: [
			{
				displayName: 'Notify Everyone',
				name: 'notify_all',
				type: 'boolean',
				default: false,
				description: 'Whether to notify the whole team',
				routing: { send: { type: 'body', property: 'notify_all' } },
			},
			{
				displayName: 'Only For Names or IDs',
				name: 'recipients',
				type: 'multiOptions',
				typeOptions: lista('team/list', 'members', 'name', 'user_id'),
				default: [],
				description: 'Only these people see the note. Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
				routing: { send: { type: 'body', property: 'recipients', preSend: [paraEscolhidos] } },
			},
		],
	},
];

// A note with recipients goes only to them (audience "selected"); without, it is for the whole team.
async function paraEscolhidos(this: IExecuteSingleFunctions, opcoes: IHttpRequestOptions): Promise<IHttpRequestOptions> {
	const corpo = (opcoes.body ?? {}) as JsonObject;
	if (Array.isArray(corpo.recipients) && corpo.recipients.length > 0) corpo.audience = 'selected';
	else delete corpo.recipients;
	opcoes.body = corpo;
	return opcoes;
}

const camposDeConversaNovos: INodeProperties[] = [
	conversa('chat', ['assign', 'unassign', 'transfer', 'setPriority', 'endSupport']),
	membro('operator_user_id', 'Team Member Name or ID', ['assign']),
	{
		displayName: 'No Team Member',
		name: 'semAtendente',
		type: 'hidden',
		default: '',
		displayOptions: mostrar('chat', ['unassign']),
		routing: { send: { type: 'body', property: 'operator_user_id', value: '={{ null }}' } },
	},
	{
		displayName: 'Team Name or ID',
		name: 'team_id',
		type: 'options',
		typeOptions: lista('team/list', 'teams', 'name', 'team_id'),
		required: true,
		default: '',
		description: DINAMICA,
		displayOptions: mostrar('chat', ['transfer']),
		routing: { send: { type: 'body', property: 'team_id' } },
	},
	{
		displayName: 'Priority',
		name: 'priority',
		type: 'options',
		options: [
			{ name: 'High', value: 'high' },
			{ name: 'Low', value: 'low' },
			{ name: 'Medium', value: 'medium' },
			{ name: 'None', value: 'none' },
			{ name: 'Urgent', value: 'urgent' },
		],
		default: 'medium',
		description: 'Pro and Scale plans',
		displayOptions: mostrar('chat', ['setPriority']),
		routing: { send: { type: 'body', property: 'priority' } },
	},
	{
		displayName: 'Additional Fields',
		name: 'endFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: mostrar('chat', ['endSupport']),
		options: [
			{ displayName: 'Goodbye Message', name: 'closing_message', type: 'string', typeOptions: { rows: 2 }, default: '', description: 'Replaces the goodbye set in the inbox', routing: { send: { type: 'body', property: 'closing_message' } } },
			{ displayName: 'Send Satisfaction Survey', name: 'send_csat', type: 'boolean', default: false, description: 'Whether to send the satisfaction survey', routing: { send: { type: 'body', property: 'send_csat' } } },
		],
	},
];

const operacoesDeMacro: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['macro'] } },
	options: [
		operacao('Get Many', 'getAll', 'Get many macros', 'macros/list', undefined, 'macros'),
		operacao('Run', 'run', 'Run a macro in a chat', 'macros/run', 'Run each step as the inbox does. Every step returns ok or the reason it did not run.', 'results'),
	],
	default: 'run',
};

const camposDeMacro: INodeProperties[] = [
	{
		displayName: 'Macro Name or ID',
		name: 'macro_id',
		type: 'options',
		typeOptions: lista('macros/list', 'macros', 'name', 'macro_id'),
		required: true,
		default: '',
		description: DINAMICA,
		displayOptions: mostrar('macro', ['run']),
		routing: { send: { type: 'body', property: 'macro_id' } },
	},
	conversa('macro', ['run']),
];

const operacoesDePix: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['pixCharge'] } },
	options: [
		operacao('Cancel', 'cancel', 'Cancel a Pix charge', 'pix/cancel'),
		operacao('Create', 'create', 'Charge by Pix in a chat', 'pix/charge', 'Send the customer the QR code and the copy and paste code. WhatsApp only, with the 24-hour window open.'),
		operacao('Get Many', 'getAll', 'Get the Pix charges of a chat', 'pix/list', undefined, 'charges'),
		operacao('Mark as Paid', 'markPaid', 'Mark a Pix charge as paid', 'pix/markPaid'),
	],
	default: 'create',
};

const camposDePix: INodeProperties[] = [
	conversa('pixCharge', ['create', 'getAll']),
	{
		displayName: 'Amount (Cents)',
		name: 'amount_cents',
		type: 'number',
		typeOptions: { minValue: 1 },
		required: true,
		default: 100,
		description: 'Value in cents (1990 is R$ 19,90)',
		displayOptions: mostrar('pixCharge', ['create']),
		routing: { send: { type: 'body', property: 'amount_cents' } },
	},
	{
		displayName: 'Additional Fields',
		name: 'pixFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: mostrar('pixCharge', ['create']),
		options: [
			{ displayName: 'Description', name: 'description', type: 'string', default: '', description: 'Up to 140 characters', routing: { send: { type: 'body', property: 'description' } } },
			{ displayName: 'Idempotency Key', name: 'idempotency_key', type: 'string', default: '', description: 'Repeating a request with the same key returns the same charge instead of a new one', routing: { send: { type: 'body', property: 'idempotency_key' } } },
		],
	},
	idDe('Charge ID', 'charge_id', 'pixCharge', ['markPaid', 'cancel'], 'ID of the charge (Get Many lists them)'),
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
	const corpo = limparCorpoDoErro((items[0]?.json ?? {}) as JsonObject);
	const explicacao = typeof corpo.error === 'string' && corpo.error ? corpo.error : `ZAPZ API returned HTTP ${response.statusCode}`;
	const codigo = typeof corpo.code === 'string' ? ` (${corpo.code})` : '';
	// Connection by QR Code (unofficial): the key only refuses what exists only on the official Meta API (templates,
	// OTP by template, template campaign, Flow). Say so in plain Portuguese and what to do, and show only the code.
	if (response.statusCode === 403 && corpo.code === CODIGO_SO_API_OFICIAL) {
		const oQue = typeof corpo.error === 'string' && corpo.error ? `${corpo.error} ` : 'Esta operação só existe na API oficial da Meta. ';
		throw new NodeApiError(this.getNode(), { code: CODIGO_SO_API_OFICIAL }, {
			message: `${oQue}A chave de API usada é de uma conexão por QR Code (não oficial). Para usar esta operação, troque a credencial por uma chave de uma conexão da API oficial. (${CODIGO_SO_API_OFICIAL})`,
			httpCode: '403',
		});
	}
	throw new NodeApiError(this.getNode(), corpo, {
		message: explicacao + codigo,
		httpCode: String(response.statusCode),
	});
}

const CODIGO_SO_API_OFICIAL = 'so_api_oficial';

// The name of the server behind a QR Code connection is not public: no error shown by the node carries it, neither in
// the message nor in the raw body n8n keeps with the error. The API names it only in the `provider` field and in the
// "O transporte <name> não suporta ..." sentence, so those are the two things the node rewrites.
function limparTexto(texto: string): string {
	return texto.replace(/\bo transporte \S+ não suporta\b/gi, 'a conexão por QR Code não suporta');
}
function limparCorpoDoErro(corpo: JsonObject): JsonObject {
	const limpo: JsonObject = {};
	for (const [chave, valor] of Object.entries(corpo)) {
		if (chave === 'provider') continue;
		limpo[chave] = typeof valor === 'string' ? limparTexto(valor) : valor;
	}
	return limpo;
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

// ── Batch F (plan 022): cadences, auto replies, AI follow-up, notifications, metrics, backup and ad spend ──
const numeros = '={{ $value ? String($value).split(",").map((t) => Number(t.trim())).filter((t) => Number.isInteger(t)) : undefined }}';
const escopo = (resource: string, operation: string[]): INodeProperties => ({
	displayName: 'Scope',
	name: 'scope',
	type: 'options',
	options: [
		{ name: 'This Connection', value: 'connection' },
		{ name: 'Whole Account', value: 'account' },
	],
	default: 'connection',
	description: 'Where the setting is saved. The connection setting wins over the account one.',
	displayOptions: mostrar(resource, operation),
	routing: { send: { type: 'body', property: 'scope' } },
});
const destino = (resource: string, operation: string[], obrigatorio: boolean): INodeProperties[] => [
	{ displayName: 'Number', name: 'number', type: 'string', required: obrigatorio, default: '', placeholder: '5511999999999', description: 'Contact phone with country and area code (or use Conversation ID)', displayOptions: mostrar(resource, operation), routing: { send: { type: 'body', property: 'number' } } },
	{ displayName: 'Conversation ID', name: 'conversation_id', type: 'string', default: '', description: 'Use instead of the number', displayOptions: mostrar(resource, operation), routing: { send: { type: 'body', property: 'conversation_id' } } },
];

const operacoesDeCadencia: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['cadence'] } },
	options: [
		operacao('Enroll', 'enroll', 'Enroll a contact in a cadence', 'cadence/enroll', 'The first step goes out after its delay, through this connection'),
		operacao('Get', 'get', 'Get a cadence with its steps and enrollments', 'cadence/list'),
		operacao('Get Many', 'getAll', 'Get many cadences', 'cadence/list', 'Cadences of this connection and of the whole account', 'cadences'),
		operacao('Unenroll', 'unenroll', 'Remove a contact from a cadence', 'cadence/unenroll'),
	],
	default: 'getAll',
};

const camposDeCadencia: INodeProperties[] = [
	{
		displayName: 'Cadence Name or ID',
		name: 'cadence_id',
		type: 'options',
		typeOptions: lista('cadence/list', 'cadences', 'name', 'cadence_id'),
		required: true,
		default: '',
		description: `Cadence of this connection or of the whole account. ${DINAMICA}.`,
		displayOptions: mostrar('cadence', ['get', 'enroll', 'unenroll']),
		routing: { send: { type: 'body', property: 'cadence_id' } },
	},
	...destino('cadence', ['enroll', 'unenroll'], false),
];

const operacoesDeRespostaAutomatica: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['autoReply'] } },
	options: [
		operacao('Get', 'get', 'Get the auto reply settings', 'autoReply/get', 'The connection setting, or the account one when the connection has none'),
		operacao('Update', 'update', 'Update the auto reply settings', 'autoReply/update', 'Owner key only'),
	],
	default: 'get',
};

const camposDeRespostaAutomatica: INodeProperties[] = [
	escopo('autoReply', ['update']),
	{
		displayName: 'Settings',
		name: 'autoReplyFields',
		type: 'collection',
		placeholder: 'Add Setting',
		default: {},
		displayOptions: mostrar('autoReply', ['update']),
		options: [
			{ displayName: 'AI Keeps Answering Out of Hours', name: 'out_of_hours_ai_continues', type: 'boolean', default: true, routing: { send: { type: 'body', property: 'out_of_hours_ai_continues' } } },
			{ displayName: 'Out of Hours Interval (Minutes)', name: 'out_of_hours_interval_min', type: 'number', typeOptions: { minValue: 5, maxValue: 1440 }, default: 60, description: 'Time between out of hours notices to the same contact', routing: { send: { type: 'body', property: 'out_of_hours_interval_min' } } },
			{ displayName: 'Out of Hours Reply', name: 'out_of_hours_enabled', type: 'boolean', default: false, routing: { send: { type: 'body', property: 'out_of_hours_enabled' } } },
			{ displayName: 'Welcome Message', name: 'welcome_enabled', type: 'boolean', default: false, routing: { send: { type: 'body', property: 'welcome_enabled' } } },
			{ displayName: 'Welcome Text', name: 'welcome_text', type: 'string', typeOptions: { rows: 3 }, default: '', routing: { send: { type: 'body', property: 'welcome_text' } } },
		],
	},
];

const operacoesDeFollowUp: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['followUp'] } },
	options: [
		operacao('Dismiss', 'dismiss', 'Remove a conversation from the follow-up queue', 'followUp/dismiss', 'For some days (default 7)'),
		operacao('Get Queue', 'getQueue', 'Get the conversations that need follow-up', 'followUp/queue', undefined, 'queue'),
		operacao('Get Settings', 'get', 'Get the AI follow-up settings', 'followUp/get'),
		operacao('Update Settings', 'update', 'Update the AI follow-up settings', 'followUp/update', 'Owner key only'),
	],
	default: 'getQueue',
};

const camposDeFollowUp: INodeProperties[] = [
	...destino('followUp', ['dismiss'], false),
	{ displayName: 'Days', name: 'dismissDays', type: 'number', typeOptions: { minValue: 1, maxValue: 90 }, default: 7, description: 'Days out of the queue', displayOptions: mostrar('followUp', ['dismiss']), routing: { send: { type: 'body', property: 'days' } } },
	escopo('followUp', ['update']),
	{
		displayName: 'Settings',
		name: 'followUpFields',
		type: 'collection',
		placeholder: 'Add Setting',
		default: {},
		displayOptions: mostrar('followUp', ['update']),
		options: [
			{ displayName: 'Enabled', name: 'enabled', type: 'boolean', default: true, routing: { send: { type: 'body', property: 'enabled' } } },
			{ displayName: 'Stalled Days', name: 'stalled_days', type: 'number', typeOptions: { minValue: 1, maxValue: 365 }, default: 7, description: 'Days without an answer before entering the queue', routing: { send: { type: 'body', property: 'stalled_days' } } },
			{ displayName: 'Weekdays', name: 'weekdays', type: 'string', default: '1,2,3,4,5', description: 'Comma-separated days, 1 (Monday) to 7 (Sunday)', routing: { send: { type: 'body', property: 'weekdays', value: numeros } } },
			{ displayName: 'Window End', name: 'window_end', type: 'string', default: '18:00', placeholder: 'HH:MM', routing: { send: { type: 'body', property: 'window_end' } } },
			{ displayName: 'Window Start', name: 'window_start', type: 'string', default: '09:00', placeholder: 'HH:MM', routing: { send: { type: 'body', property: 'window_start' } } },
		],
	},
];

const operacoesDeNotificacao: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['notification'] } },
	options: [
		operacao('Get Many', 'getAll', 'Get many notifications', 'notifications/list', 'Notifications of the key owner, newest first', 'notifications'),
		operacao('Mark as Read', 'markRead', 'Mark notifications as read', 'notifications/markRead'),
	],
	default: 'getAll',
};

const camposDeNotificacao: INodeProperties[] = [
	{ displayName: 'Unread Only', name: 'unread_only', type: 'boolean', default: false, displayOptions: mostrar('notification', ['getAll']), routing: { send: { type: 'body', property: 'unread_only' } } },
	{ displayName: 'Mark All', name: 'markAll', type: 'boolean', default: false, displayOptions: mostrar('notification', ['markRead']), routing: { send: { type: 'body', property: 'all' } } },
	{ displayName: 'Notification IDs', name: 'notification_ids', type: 'string', default: '', description: 'Comma-separated IDs (when Mark All is off)', displayOptions: { show: { resource: ['notification'], operation: ['markRead'], markAll: [false] } }, routing: { send: { type: 'body', property: 'notification_ids', value: separado } } },
];

const operacoesDeMetricas: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['metrics'] } },
	options: [operacao('Get Overview', 'overview', 'Get the metrics overview', 'metrics/overview', 'New conversations, messages, support sessions and deals of the period')],
	default: 'overview',
};

const camposDeMetricas: INodeProperties[] = [
	{ displayName: 'Days', name: 'metricsDays', type: 'number', typeOptions: { minValue: 1, maxValue: 365 }, default: 30, displayOptions: mostrar('metrics', ['overview']), routing: { send: { type: 'body', property: 'days' } } },
];

const operacoesDeBackup: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['backup'] } },
	options: [operacao('Export', 'export', 'Export the connection backup', 'backup/export', 'Same backup as the screen, without secrets. Owner key only.')],
	default: 'export',
};

const operacoesDeInvestimento: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['adSpend'] } },
	options: [
		operacao('Delete', 'delete', 'Delete an ad spend entry', 'ads/deleteSpend', 'Owner key only'),
		operacao('Get Many', 'getAll', 'Get many ad spend entries', 'ads/listSpend', 'Spend of this connection by month and origin', 'spend'),
		operacao('Set', 'set', 'Create or update the spend of a month', 'ads/setSpend', 'Owner key only'),
	],
	default: 'getAll',
};

const camposDeInvestimento: INodeProperties[] = [
	{ displayName: 'Spend ID', name: 'spend_id', type: 'string', required: true, default: '', displayOptions: mostrar('adSpend', ['delete']), routing: { send: { type: 'body', property: 'spend_id' } } },
	{ displayName: 'Month', name: 'month', type: 'string', required: true, default: '', placeholder: '2026-11', description: 'Month as YYYY-MM', displayOptions: mostrar('adSpend', ['set']), routing: { send: { type: 'body', property: 'month' } } },
	{ displayName: 'Month', name: 'filterMonth', type: 'string', default: '', placeholder: '2026-11', description: 'Optional: only this month (YYYY-MM)', displayOptions: mostrar('adSpend', ['getAll']), routing: { send: { type: 'body', property: 'month', value: '={{ $value || undefined }}' } } },
	{ displayName: 'Origin', name: 'origin', type: 'string', required: true, default: '', placeholder: 'Meta Ads', description: 'Ad channel. Case and accents do not matter.', displayOptions: mostrar('adSpend', ['set']), routing: { send: { type: 'body', property: 'origin' } } },
	{ displayName: 'Amount', name: 'amount', type: 'number', typeOptions: { minValue: 0, numberPrecision: 2 }, required: true, default: 0, description: 'Amount in BRL', displayOptions: mostrar('adSpend', ['set']), routing: { send: { type: 'body', property: 'amount' } } },
];

// ── Batch G (plan 022): AI training, CSAT and integrations ──
const operacoesDeTreino: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['training'] } },
	options: [
		operacao('Dismiss Error', 'dismissError', 'Dismiss an error marked on the AI', 'training/dismissError'),
		operacao('Get Summary', 'summary', 'Get the AI training summary', 'training/summary', 'Chats handled and solved by the AI per week, open errors and unanswered questions'),
		operacao('Mark Error', 'markError', 'Mark an answer of the AI as wrong', 'training/markError', 'Same as "The AI got it wrong" in the chat'),
		operacao('Update Gap', 'updateGap', 'Update an unanswered question', 'training/updateGap', 'Mark it as answered, ignored or open'),
	],
	default: 'summary',
};

const camposDeTreino: INodeProperties[] = [
	{
		displayName: 'Filters',
		name: 'trainingFilters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: mostrar('training', ['summary']),
		options: [
			{ displayName: 'Agent ID', name: 'agent_id', type: 'string', default: '', routing: { send: { type: 'body', property: 'agent_id' } } },
			{ displayName: 'Errors and Questions per List', name: 'perList', type: 'number', typeOptions: { minValue: 1, maxValue: 100 }, default: 50, description: 'How many of the latest open errors and unanswered questions the summary lists (1 to 100). The summary is always one item.', routing: { send: { type: 'body', property: 'limit' } } },
			{ displayName: 'Weeks', name: 'weeks', type: 'number', typeOptions: { minValue: 1, maxValue: 26 }, default: 8, routing: { send: { type: 'body', property: 'weeks' } } },
		],
	},
	{ displayName: 'Chat ID', name: 'conversation_id', type: 'string', default: '', description: 'Chat of the wrong answer. Or fill Number.', displayOptions: mostrar('training', ['markError']), routing: { send: { type: 'body', property: 'conversation_id', value: '={{ $value || undefined }}' } } },
	{ displayName: 'Number', name: 'number', type: 'string', default: '', placeholder: '5511999999999', description: 'Customer number, when Chat ID is empty', displayOptions: mostrar('training', ['markError']), routing: { send: { type: 'body', property: 'number', value: '={{ $value || undefined }}' } } },
	{ displayName: 'Message ID', name: 'message_id', type: 'string', required: true, default: '', description: 'ID of the answer written by the AI', displayOptions: mostrar('training', ['markError']), routing: { send: { type: 'body', property: 'message_id' } } },
	{ displayName: 'Expected Answer', name: 'expected', type: 'string', typeOptions: { rows: 3 }, required: true, default: '', description: 'What the AI should have said', displayOptions: mostrar('training', ['markError']), routing: { send: { type: 'body', property: 'expected' } } },
	idDe('Error ID', 'feedback_id', 'training', ['dismissError'], 'ID of the marked error (Get Summary lists them)'),
	idDe('Question ID', 'gap_id', 'training', ['updateGap'], 'ID of the unanswered question (Get Summary lists them)'),
	{
		displayName: 'Status',
		name: 'gapStatus',
		type: 'options',
		options: [
			{ name: 'Answered', value: 'answered' },
			{ name: 'Ignored', value: 'ignored' },
			{ name: 'Open', value: 'open' },
		],
		default: 'answered',
		displayOptions: mostrar('training', ['updateGap']),
		routing: { send: { type: 'body', property: 'status' } },
	},
];

const operacoesDeCsat: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['csat'] } },
	options: [
		operacao('Get Many', 'getAll', 'Get many satisfaction answers', 'csat/list', 'One item per answer, newest first. Owner key only.', 'responses'),
		operacao('Get Summary', 'summary', 'Get the satisfaction summary', 'csat/list', 'Number of answers, average and distribution of the period. Owner key only.', 'summary'),
	],
	default: 'getAll',
};

const camposDeCsat: INodeProperties[] = [
	{
		displayName: 'Filters',
		name: 'csatFilters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: mostrar('csat', ['getAll', 'summary']),
		options: [
			{ displayName: 'From', name: 'from', type: 'string', default: '', placeholder: '2026-11-01', description: 'First day (YYYY-MM-DD)', routing: { send: { type: 'body', property: 'from' } } },
			{ displayName: 'Rating', name: 'rating', type: 'number', typeOptions: { minValue: 1, maxValue: 5 }, default: 5, routing: { send: { type: 'body', property: 'rating' } } },
			{ displayName: 'To', name: 'to', type: 'string', default: '', placeholder: '2026-11-30', description: 'Last day (YYYY-MM-DD)', routing: { send: { type: 'body', property: 'to' } } },
		],
	},
];

const operacoesDeIntegracao: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['integration'] } },
	options: [
		operacao('Get Activity', 'activity', 'Get the activity of an integration', 'integrations/activity', 'Orders and events received, with the result of each one', 'activity'),
		operacao('Get Many', 'getAll', 'Get many integrations', 'integrations/list', 'Store, checkout and calendar integrations of this connection, without the secret URL', 'integrations'),
	],
	default: 'getAll',
};

const camposDeIntegracao: INodeProperties[] = [
	idDe('Integration ID', 'integration_id', 'integration', ['activity'], 'ID of the integration (Get Many lists them)'),
	{
		displayName: 'Filters',
		name: 'activityFilters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: mostrar('integration', ['activity']),
		options: [
			{ displayName: 'Result', name: 'result', type: 'string', default: '', placeholder: 'ok', description: 'Only activities with this exact result', routing: { send: { type: 'body', property: 'result' } } },
		],
	},
];

// ── 0.10.0: the API v2 routes the node did not have yet (messages, chats, templates, business account, campaigns,
// groups and connection). Field names follow the API v2 reference at usezapz.com/docs. ──
const textos = '={{ $value ? String($value).split(",").map((t) => t.trim()).filter(Boolean) : undefined }}';
const corpo = (property: string) => ({ send: { type: 'body' as const, property } });

const camposDeMensagemNovos: INodeProperties[] = [
	{ displayName: 'Audio', name: 'audio', type: 'string', required: true, default: '', placeholder: 'https://example.com/voice.ogg', description: 'Public URL or base64 of the audio. It arrives as a voice message.', displayOptions: mostrar('message', ['sendAudio']), routing: corpo('audio') },
	{ displayName: 'Sticker', name: 'sticker', type: 'string', required: true, default: '', placeholder: 'https://example.com/sticker.webp', description: 'Public URL or base64 of the WebP sticker', displayOptions: mostrar('message', ['sendSticker']), routing: corpo('sticker') },
	{
		displayName: 'Additional Fields',
		name: 'audioFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: mostrar('message', ['sendAudio', 'sendSticker']),
		options: [
			{ displayName: 'MIME Type', name: 'mimetype', type: 'string', default: '', placeholder: 'audio/ogg; codecs=opus', description: 'MIME type when the file goes as base64', routing: corpo('mimetype') },
		],
	},
	{ displayName: 'Catalog ID', name: 'catalogId', type: 'string', required: true, default: '', description: 'ID of the catalog in the Meta Commerce Manager', displayOptions: mostrar('message', ['sendProduct']), routing: corpo('catalogId') },
	{ displayName: 'Product Retailer ID', name: 'productRetailerId', type: 'string', required: true, default: '', description: 'Retailer ID (SKU) of the product in the catalog', displayOptions: mostrar('message', ['sendProduct']), routing: corpo('productRetailerId') },
	{
		displayName: 'Additional Fields',
		name: 'productFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: mostrar('message', ['sendProduct']),
		options: [
			{ displayName: 'Body Text', name: 'bodyText', type: 'string', default: '', routing: corpo('bodyText') },
			{ displayName: 'Footer Text', name: 'footerText', type: 'string', default: '', routing: corpo('footerText') },
		],
	},
	{
		displayName: 'Additional Fields',
		name: 'catalogFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: mostrar('message', ['sendCatalog']),
		options: [
			{ displayName: 'Body Text', name: 'bodyText', type: 'string', default: '', routing: corpo('bodyText') },
			{ displayName: 'Catalog ID', name: 'catalogId', type: 'string', default: '', description: 'ID of the catalog in the Meta Commerce Manager', routing: corpo('catalogId') },
			{ displayName: 'Footer Text', name: 'footerText', type: 'string', default: '', routing: corpo('footerText') },
			{ displayName: 'Sections (JSON)', name: 'sections', type: 'json', default: '[]', description: 'For a list of products: [{"title":"Shoes","products":[{"product_retailer_id":"SKU1"}]}]', routing: { send: { type: 'body', property: 'sections', value: json('[]') } } },
			{ displayName: 'Thumbnail Product Retailer ID', name: 'thumbnailProductRetailerId', type: 'string', default: '', description: 'Product shown as the catalog picture', routing: corpo('thumbnailProductRetailerId') },
		],
	},
	{ displayName: 'Flow ID', name: 'flowId', type: 'string', required: true, default: '', description: 'ID of the Flow published in the WhatsApp Manager', displayOptions: mostrar('message', ['sendFlow']), routing: corpo('flowId') },
	{
		displayName: 'Additional Fields',
		name: 'flowFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: mostrar('message', ['sendFlow']),
		options: [
			{ displayName: 'Body Text', name: 'text', type: 'string', default: '', routing: corpo('text') },
			{ displayName: 'Button Text', name: 'flowCta', type: 'string', default: '', placeholder: 'Open', routing: corpo('flowCta') },
			{
				displayName: 'Flow Action',
				name: 'flowAction',
				type: 'options',
				options: [
					{ name: 'Data Exchange', value: 'data_exchange' },
					{ name: 'Navigate', value: 'navigate' },
				],
				default: 'navigate',
				routing: corpo('flowAction'),
			},
			{ displayName: 'Flow Token', name: 'flowToken', type: 'string', typeOptions: { password: true }, default: '', routing: corpo('flowToken') },
			{ displayName: 'Footer', name: 'footer', type: 'string', default: '', routing: corpo('footer') },
			{ displayName: 'Initial Data (JSON)', name: 'flowActionPayload', type: 'json', default: '{}', description: 'Data of the first screen, used only with Screen ID', routing: { send: { type: 'body', property: 'flowActionPayload', value: json('{}') } } },
			{ displayName: 'Screen ID', name: 'screenId', type: 'string', default: '', description: 'ID of the first screen of the Flow', routing: corpo('screenId') },
		],
	},
	{ displayName: 'Template Name', name: 'otpTemplate', type: 'string', required: true, default: '', description: 'Name of the approved authentication template', displayOptions: mostrar('message', ['sendOtp']), routing: corpo('template') },
	{ displayName: 'Code', name: 'code', type: 'string', required: true, default: '', placeholder: '123456', description: 'Up to 15 letters and numbers, no spaces', displayOptions: mostrar('message', ['sendOtp']), routing: corpo('code') },
	{
		displayName: 'Options',
		name: 'otpOptions',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: mostrar('message', ['sendOtp']),
		options: [
			{ displayName: 'Language', name: 'otpLanguage', type: 'string', default: 'pt_BR', description: 'Language code of the template. Without it the API uses pt_BR.', routing: corpo('language') },
		],
	},
	{
		displayName: 'Messages (JSON)',
		name: 'dripMessages',
		type: 'json',
		required: true,
		default: '[]',
		description: 'Up to 20 items in order. Types: text, image, video, audio, document and template; media only by URL. Delay in milliseconds before each item (up to 30000, 120000 in total). Example: [{"type":"text","text":"Hi","delay":0},{"type":"image","media":"https://example.com/a.jpg","delay":3000}].',
		displayOptions: mostrar('message', ['sendDrip']),
		routing: { send: { type: 'body', property: 'messages', value: json('[]') } },
	},
	{
		displayName: 'Additional Fields',
		name: 'dripFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: mostrar('message', ['sendDrip']),
		options: [
			{ displayName: 'Stop on Error', name: 'stopOnError', type: 'boolean', default: false, description: 'Whether to stop the sequence at the first item that fails', routing: corpo('stopOnError') },
		],
	},
	{ displayName: 'Message ID', name: 'editMessageId', type: 'string', required: true, default: '', placeholder: 'wamid.HBgM...', description: 'ID of the message being corrected', displayOptions: mostrar('message', ['edit']), routing: corpo('messageId') },
	{ displayName: 'Corrected Text', name: 'editText', type: 'string', typeOptions: { rows: 3 }, required: true, default: '', displayOptions: mostrar('message', ['edit']), routing: corpo('text') },
];

const camposDeConversaH: INodeProperties[] = [
	{ displayName: 'Archive', name: 'archive', type: 'boolean', default: true, description: 'Whether to archive the chat (off unarchives it)', displayOptions: mostrar('chat', ['archive']), routing: corpo('archive') },
	...paginacao('chat', ['getAll'], paginarPorOffset),
	{
		displayName: 'Options',
		name: 'chatListOptions',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: mostrar('chat', ['getAll']),
		options: [
			{ displayName: 'Filter (JSON)', name: 'where', type: 'json', default: '{}', description: 'For one chat: {"remoteJid":"5511999999999@s.whatsapp.net"}', routing: { send: { type: 'body', property: 'where', value: json('{}') } } },
		],
	},
	{
		displayName: 'Update Fields',
		name: 'chatUpdateFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: mostrar('chat', ['update']),
		options: [
			{ displayName: 'AI Agent Active', name: 'bot_active', type: 'boolean', default: true, description: 'Whether the AI agent answers this chat', routing: corpo('bot_active') },
			{ displayName: 'AI Memory', name: 'ai_memory', type: 'string', typeOptions: { rows: 3 }, default: '', description: 'What the AI agent remembers about the customer', routing: corpo('ai_memory') },
			{ displayName: 'Archived', name: 'is_archived', type: 'boolean', default: false, description: 'Whether the chat is archived', routing: corpo('is_archived') },
			{ displayName: 'Contact Name', name: 'contact_name', type: 'string', default: '', description: '1 to 120 characters. Changes the contact everywhere.', routing: corpo('contact_name') },
			{ displayName: 'Labels', name: 'tags', type: 'string', default: '', placeholder: 'VIP, Follow-up', description: 'Comma-separated. Replaces the current labels.', routing: { send: { type: 'body', property: 'tags', value: textos } } },
			{ displayName: 'Notes', name: 'notes', type: 'string', typeOptions: { rows: 3 }, default: '', routing: corpo('notes') },
			{ displayName: 'Pinned', name: 'is_pinned', type: 'boolean', default: false, description: 'Whether the chat is pinned to the top', routing: corpo('is_pinned') },
			{
				displayName: 'Status',
				name: 'status',
				type: 'options',
				options: [
					{ name: 'AI Agent', value: 'ai' },
					{ name: 'Team', value: 'human' },
				],
				default: 'ai',
				description: 'Who handles the chat',
				routing: corpo('status'),
			},
		],
	},
];

const camposDeModelo: INodeProperties[] = [
	{ displayName: 'Template Name', name: 'templateName', type: 'string', required: true, default: '', placeholder: 'order_update', description: 'Lowercase letters, numbers and underscores', displayOptions: mostrar('template', ['create', 'delete']), routing: corpo('name') },
	{
		displayName: 'Category',
		name: 'category',
		type: 'options',
		required: true,
		options: [
			{ name: 'Authentication', value: 'AUTHENTICATION' },
			{ name: 'Marketing', value: 'MARKETING' },
			{ name: 'Utility', value: 'UTILITY' },
		],
		default: 'UTILITY',
		displayOptions: mostrar('template', ['create']),
		routing: corpo('category'),
	},
	{ displayName: 'Language', name: 'templateLanguage', type: 'string', required: true, default: 'pt_BR', description: 'Language code of the template', displayOptions: mostrar('template', ['create']), routing: corpo('language') },
	{
		displayName: 'Components (JSON)',
		name: 'templateComponents',
		type: 'json',
		required: true,
		default: '[{"type":"BODY","text":"Hello {{1}}, your order is ready."}]',
		description: 'Header, body, footer and buttons in Meta format',
		displayOptions: mostrar('template', ['create']),
		routing: { send: { type: 'body', property: 'components', value: json('[]') } },
	},
];

const operacoesDeConta: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['business'] } },
	options: [
		operacaoCom('GET', 'Get Analytics', 'getAnalytics', 'Get the message analytics', 'business/getAnalytics', 'Messages and cost per category in the last 30 days, as Meta delivers them'),
		operacaoCom('GET', 'Get Phone Numbers', 'getPhoneNumbers', 'Get the phone numbers of the account', 'business/getPhoneNumbers', 'Numbers of the WhatsApp Business account, with quality rating and status'),
		operacaoCom('GET', 'Get Profile', 'getProfile', 'Get the business profile', 'business/getBusinessProfile'),
		operacaoCom('GET', 'Get Usage', 'getUsage', 'Get the usage of today', 'business/getUsage', 'Messages sent today, by type'),
		operacao('Update Profile', 'updateProfile', 'Update the business profile', 'business/updateBusinessProfile', 'Change about, address, description, email, websites and category'),
	],
	default: 'getProfile',
};

const camposDeConta: INodeProperties[] = [
	{
		displayName: 'Update Fields',
		name: 'profileFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: mostrar('business', ['updateProfile']),
		options: [
			{ displayName: 'About', name: 'about', type: 'string', default: '', description: 'Up to 139 characters', routing: corpo('about') },
			{ displayName: 'Address', name: 'address', type: 'string', default: '', description: 'Up to 256 characters', routing: corpo('address') },
			{ displayName: 'Category', name: 'vertical', type: 'string', default: '', placeholder: 'RETAIL', description: 'Business category code of Meta', routing: corpo('vertical') },
			{ displayName: 'Description', name: 'description', type: 'string', typeOptions: { rows: 3 }, default: '', description: 'Up to 512 characters', routing: corpo('description') },
			{ displayName: 'Email', name: 'email', type: 'string', placeholder: 'name@email.com', default: '', routing: corpo('email') },
			{ displayName: 'Websites', name: 'websites', type: 'string', default: '', placeholder: 'https://example.com', description: 'Up to 2, comma-separated', routing: { send: { type: 'body', property: 'websites', value: textos } } },
		],
	},
];

const operacoesDeCampanha: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['campaign'] } },
	options: [
		operacao('Add Contacts', 'addContacts', 'Add contacts to a campaign', 'campaign/addContacts', 'One invalid number refuses the whole list'),
		operacao('Create', 'create', 'Create a campaign', 'campaign/create', 'Template campaign with its contacts. It can start now or at a scheduled time.'),
		operacao('Delete', 'delete', 'Delete a campaign', 'campaign/delete', 'Pause a running campaign before deleting it'),
		operacao('Get', 'get', 'Get a campaign', 'campaign/get', 'Campaign with the count of pending, sent and failed contacts'),
		operacao('Get Many', 'getAll', 'Get many campaigns', 'campaign/list'),
		operacao('Pause', 'pause', 'Pause a campaign', 'campaign/pause', 'Only a running campaign'),
		operacao('Start', 'start', 'Start or resume a campaign', 'campaign/start', 'Only a draft or paused campaign'),
	],
	default: 'getAll',
};

const camposDeCampanha: INodeProperties[] = [
	idDe('Campaign ID', 'campaignId', 'campaign', ['addContacts', 'delete', 'get', 'pause', 'start'], 'ID of the campaign (Get Many lists them)'),
	{ displayName: 'Name', name: 'campaignName', type: 'string', required: true, default: '', displayOptions: mostrar('campaign', ['create']), routing: corpo('name') },
	{ displayName: 'Template Name', name: 'campaignTemplate', type: 'string', required: true, default: '', description: 'Name of the template approved by Meta', displayOptions: mostrar('campaign', ['create']), routing: corpo('templateName') },
	{
		displayName: 'Contacts (JSON)',
		name: 'campaignContacts',
		type: 'json',
		default: '[{"phone":"5511999999999","variables":{"nome":"Ana"}}]',
		description: 'Phone with country code (8 to 15 digits) and the template variables. A repeated phone goes once. Leave as an empty list when you use a saved segment',
		displayOptions: mostrar('campaign', ['create', 'addContacts']),
		routing: { send: { type: 'body', property: 'contacts', value: json('[]') } },
	},
	{
		displayName: 'Segment Name or ID',
		name: 'segment_id',
		type: 'options',
		typeOptions: lista('segments/list', 'segments', 'name', 'segment_id'),
		default: '',
		description: `Saved segment: its contacts join the list, with name, first name and each custom field as template variables. ${DINAMICA}.`,
		displayOptions: mostrar('campaign', ['create', 'addContacts']),
		routing: { send: { type: 'body', property: 'segment_id', value: vazioVira } },
	},
	{
		displayName: 'Additional Fields',
		name: 'campaignFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: mostrar('campaign', ['create']),
		options: [
			{ displayName: 'Batch Interval (Seconds)', name: 'batchInterval', type: 'number', typeOptions: { minValue: 1 }, default: 60, routing: corpo('batchInterval') },
			{ displayName: 'Batch Size', name: 'batchSize', type: 'number', typeOptions: { minValue: 1 }, default: 30, description: 'Messages per batch', routing: corpo('batchSize') },
			{ displayName: 'Max Block Rate', name: 'maxBlockRate', type: 'number', typeOptions: { minValue: 0 }, default: 0, description: 'Block rate that pauses the campaign by itself', routing: corpo('maxBlockRate') },
			{ displayName: 'Scheduled At', name: 'scheduledAt', type: 'dateTime', default: '', description: 'When to start. The campaign waits as scheduled. Ignored with Start Immediately.', routing: corpo('scheduledAt') },
			{ displayName: 'Skip Opted-Out Contacts', name: 'filterOptout', type: 'boolean', default: true, description: 'Whether to skip contacts who asked not to receive messages', routing: corpo('filterOptout') },
			{ displayName: 'Start Immediately', name: 'startImmediately', type: 'boolean', default: false, description: 'Whether to start sending right after creating', routing: corpo('startImmediately') },
			{ displayName: 'Template Language', name: 'templateLanguage', type: 'string', default: 'pt_BR', routing: corpo('templateLanguage') },
			{ displayName: 'TTL (Seconds)', name: 'ttlSeconds', type: 'number', typeOptions: { minValue: 43200 }, default: 43200, description: 'How long Meta keeps trying to deliver (at least 43200)', routing: corpo('ttlSeconds') },
			{ displayName: 'Use Marketing Messages API', name: 'useMarketingApi', type: 'boolean', default: true, description: 'Whether to send through the Marketing Messages API of Meta', routing: corpo('useMarketingApi') },
			{ displayName: 'Variable Mapping (JSON)', name: 'variableMapping', type: 'json', default: '{}', description: 'Which contact variable fills each template variable', routing: { send: { type: 'body', property: 'variableMapping', value: json('{}') } } },
		],
	},
	...paginacao('campaign', ['getAll']),
	{
		displayName: 'Filters',
		name: 'campaignFilters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: mostrar('campaign', ['getAll']),
		options: [
			{
				displayName: 'Status',
				name: 'status',
				type: 'options',
				options: [
					{ name: 'Completed', value: 'completed' },
					{ name: 'Draft', value: 'draft' },
					{ name: 'Paused', value: 'paused' },
					{ name: 'Running', value: 'running' },
					{ name: 'Scheduled', value: 'scheduled' },
				],
				default: 'running',
				routing: corpo('status'),
			},
		],
	},
];

const operacoesDeGrupo: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['group'] } },
	options: [
		operacao('Get', 'get', 'Get a group', 'group/findGroupInfos', 'Group with its participants. Groups exist only on QR Code connections.'),
		operacaoCom('GET', 'Get Many', 'getAll', 'Get many groups', 'group/fetchAllGroups', 'Groups of this connection. On the official API the list is empty.'),
		operacao('Get Participants', 'getParticipants', 'Get the participants of a group', 'group/fetchParticipants', undefined, 'participants'),
	],
	default: 'getAll',
};

const camposDeGrupo: INodeProperties[] = [
	idDe('Group ID', 'groupJid', 'group', ['get', 'getParticipants'], 'Group JID, for example 120363000000000000@g.us (Get Many lists them)'),
];

const operacoesDeConexao: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['connection'] } },
	options: [
		operacaoCom('GET', 'Get Many', 'getAll', 'Get many connections', 'instance/fetchInstances', 'WhatsApp connections of the account'),
		operacaoCom('GET', 'Get State', 'getState', 'Get the state of the connection', 'instance/connectionState', 'Whether the number of this key is connected, with its quality rating'),
	],
	default: 'getState',
};

// ── Batch I (0.11.0): custom fields, segments, panel names and agent nucleos. Every call is POST with the API v2 field names. ──
const campoTexto = (
	resource: string, operation: string[], displayName: string, name: string, description: string,
	o: { required?: boolean; property?: string; placeholder?: string; default?: string; conversao?: string } = {},
): INodeProperties => ({
	displayName,
	name,
	type: 'string',
	required: o.required ?? false,
	default: '',
	...(o.default ? { default: o.default } : {}),
	...(o.placeholder ? { placeholder: o.placeholder } : {}),
	description,
	displayOptions: mostrar(resource, operation),
	routing: { send: { type: 'body', property: o.property ?? name, ...(o.conversao ? { value: o.conversao } : o.required ? {} : { value: vazioVira }) } },
});

const campoJson = (
	resource: string, operation: string[], displayName: string, name: string, description: string,
	vazio: string, property?: string, required = false,
): INodeProperties => ({
	displayName,
	name,
	type: 'json',
	required,
	default: vazio,
	description,
	displayOptions: mostrar(resource, operation),
	routing: { send: { type: 'body', property: property ?? name, value: required ? json(vazio) : jsonOpcional } },
});

const campoSimNao = (resource: string, operation: string[], displayName: string, name: string, description: string, padrao: boolean): INodeProperties => ({
	displayName,
	name,
	type: 'boolean',
	default: false,
	...(padrao ? { default: true } : {}),
	description,
	displayOptions: mostrar(resource, operation),
	routing: { send: { type: 'body', property: name } },
});

// Remove: the API takes nucleo_id as null to take an agent out of a nucleo, or to give it only its own memory.
async function semNucleo(this: IExecuteSingleFunctions, opcoes: IHttpRequestOptions): Promise<IHttpRequestOptions> {
	opcoes.body = { ...((opcoes.body ?? {}) as JsonObject), nucleo_id: null };
	return opcoes;
}
const operacaoSemNucleo = (name: string, value: string, action: string, caminho: string, description: string): INodePropertyOptions => ({
	name,
	value,
	action,
	description,
	routing: { request: { method: 'POST' as const, url: rota(caminho) }, send: { preSend: [semNucleo] } },
});

// Custom Field
const operacoesDeCampo: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['customField'] } },
	options: [
		operacao('Create', 'create', 'Create a custom field', 'fields/create', 'Field for contacts or deals. Up to 50 per kind. Owner key only'),
		operacao('Delete', 'delete', 'Delete a custom field', 'fields/delete', 'Also removes the value from every contact. Owner key only'),
		operacao('Get Many', 'getAll', 'Get many custom fields', 'fields/list', 'Fields the account created for contacts and deals', 'fields'),
		operacao('Update', 'update', 'Update a custom field', 'fields/update', 'Name, options or position. The key and the type do not change. Owner key only'),
	],
	default: 'getAll',
};

const camposDeCampo: INodeProperties[] = [
	campoTexto('customField', ['create'], 'Label', 'label', 'Name shown on screen, up to 60 characters', { required: true }),
	{
		displayName: 'Label',
		name: 'labelEdit',
		type: 'string',
		default: '',
		description: 'New name',
		displayOptions: mostrar('customField', ['update']),
		routing: { send: { type: 'body', property: 'label', value: vazioVira } },
	},
	{
		displayName: 'Type',
		name: 'field_type',
		type: 'options',
		options: [
			{ name: 'Boolean (Yes or No)', value: 'boolean' },
			{ name: 'Date', value: 'date' },
			{ name: 'Multi Select', value: 'multiselect' },
			{ name: 'Number', value: 'number' },
			{ name: 'Select (One Option)', value: 'select' },
			{ name: 'Text', value: 'text' },
		],
		default: 'text',
		displayOptions: mostrar('customField', ['create']),
		routing: { send: { type: 'body', property: 'field_type' } },
	},
	{
		displayName: 'Applies To',
		name: 'scope',
		type: 'options',
		options: [
			{ name: 'Contact', value: 'contact' },
			{ name: 'Deal', value: 'deal' },
			{ name: 'Product', value: 'product' },
		],
		default: 'contact',
		displayOptions: mostrar('customField', ['create']),
		routing: { send: { type: 'body', property: 'scope' } },
	},
	{
		displayName: 'Applies To',
		name: 'scopeFilter',
		type: 'options',
		options: [
			{ name: 'Contact', value: 'contact' },
			{ name: 'Deal', value: 'deal' },
			{ name: 'Product', value: 'product' },
			{ name: 'All', value: '' },
		],
		default: '',
		displayOptions: mostrar('customField', ['getAll']),
		routing: { send: { type: 'body', property: 'scope', value: vazioVira } },
	},
	campoTexto('customField', ['create'], 'Key', 'key', 'Lowercase letters, numbers and _, up to 40. Empty makes it from the label'),
	{
		displayName: 'Options (Comma Separated)',
		name: 'fieldOptions',
		type: 'string',
		default: '',
		placeholder: 'Silver, Gold',
		description: 'Choices of a select or multi select field',
		displayOptions: mostrar('customField', ['create', 'update']),
		routing: { send: { type: 'body', property: 'options', value: csv } },
	},
	{
		displayName: 'Field Name or ID',
		name: 'field_id',
		type: 'options',
		typeOptions: lista('fields/list', 'fields', 'label', 'field_id'),
		required: true,
		default: '',
		description: `Custom field. ${DINAMICA}.`,
		displayOptions: mostrar('customField', ['update', 'delete']),
		routing: { send: { type: 'body', property: 'field_id' } },
	},
	campoTexto('customField', ['update'], 'Position', 'sort_order', 'Order on screen, from 0 to 10000. Empty keeps it', { conversao: '={{ $value === "" ? undefined : Number($value) }}' }),
];

// Segment
const operacoesDeSegmento: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['segment'] } },
	options: [
		operacao('Create', 'create', 'Create a contact segment', 'segments/create', 'A saved group of contacts by filters, ready to use in a campaign. Up to 100'),
		operacao('Delete', 'delete', 'Delete a segment', 'segments/delete', 'Contacts and campaigns already created with it do not change'),
		operacao('Get', 'get', 'Get a segment', 'segments/get', 'The segment and how many contacts are in it now'),
		operacao('Get Contacts', 'getContacts', 'Get the contacts of a segment', 'segments/contacts', 'Who is in the segment now, or a preview of filters not saved yet', 'contacts'),
		operacao('Get Many', 'getAll', 'Get many segments', 'segments/list', 'Segments saved in Contacts, with the filters and a text summary', 'segments'),
		operacao('Update', 'update', 'Update a segment', 'segments/update', 'Name, filters or both'),
	],
	default: 'getAll',
};

const filtrosDoSegmento = 'Filters, all together, with the API keys: etiquetas (labels, list of label names), temperaturas (lead temperatures: frio = cold, morno = warm, quente = hot), origens (lead sources, list), instance_id (connection ID), conversou_dias (talked in the last N days, 1 to 3650), sem_conversa_dias (no conversation in the last N days, 1 to 3650), etapas (CRM stage IDs, list), cidade (city, up to 80 characters), tipo (contact type: person or company) and campos (custom field conditions, up to 20: [{ "chave" (field key), "op" (igual = equals, contem = contains, preenchido = is filled, vazio = is empty), "valor" (value, for igual and contem) }]). Lists take up to 50 items. Example: {"etiquetas":["vip"],"temperaturas":["quente"],"conversou_dias":30}';
const camposDeSegmento: INodeProperties[] = [
	campoTexto('segment', ['create'], 'Name', 'name', 'Name, up to 60 characters, unique in the account', { required: true }),
	campoTexto('segment', ['update'], 'Name', 'nameEdit', 'New name', { property: 'name' }),
	{
		displayName: 'Segment Name or ID',
		name: 'segment_id',
		type: 'options',
		typeOptions: lista('segments/list', 'segments', 'name', 'segment_id'),
		required: true,
		default: '',
		description: `Saved segment. ${DINAMICA}.`,
		displayOptions: mostrar('segment', ['update', 'delete', 'get']),
		routing: { send: { type: 'body', property: 'segment_id' } },
	},
	{
		displayName: 'Segment Name or ID',
		name: 'segmentOrPreview',
		type: 'options',
		typeOptions: lista('segments/list', 'segments', 'name', 'segment_id'),
		default: '',
		description: `Saved segment. Leave empty to preview the filters below. ${DINAMICA}.`,
		displayOptions: mostrar('segment', ['getContacts']),
		routing: { send: { type: 'body', property: 'segment_id', value: vazioVira } },
	},
	campoJson('segment', ['create', 'update', 'getContacts'], 'Filters (JSON)', 'filters', filtrosDoSegmento, '{}'),
];

// Panel Name
const operacoesDeNomeDoPainel: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['panelName'] } },
	options: [
		operacao('Get', 'get', 'Get the panel names', 'account/getLabels', 'Names the account gave to the menu tabs and groups. A missing key uses the default name'),
		operacao('Set', 'set', 'Set the panel names', 'account/setLabels', 'Replaces the previous names for the whole team. An empty object goes back to the defaults. Owner key only'),
	],
	default: 'get',
};

const camposDeNomeDoPainel: INodeProperties[] = [
	campoJson('panelName', ['set'], 'Names (JSON)', 'labels', 'Object of key and name, up to 32 characters each, like { "aba.produtos": "Properties", "aba.crm": "Sales" }. Groups: grupo.main, grupo.marketing, grupo.automation. Tabs: aba.overview, aba.inbox, aba.handoff, aba.metrics, aba.crm, aba.produtos, aba.contacts, aba.agenda, aba.campaigns, aba.links, aba.templates, aba.forms, aba.media-library, aba.ai-agent, aba.treino, aba.flow-automations, aba.integrations', '{}', undefined, true),
];

// Agent Nucleo
const operacoesDeNucleo: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['nucleo'] } },
	options: [
		operacao('Add Agent', 'addAgent', 'Put an agent in a nucleo', 'nucleo/setAgent', 'Same connection only. The agent starts using the nucleo memory'),
		operacao('Create', 'create', 'Create an agent nucleo', 'nucleo/create', 'A group of agents of this connection that share the whole conversation. Owner key only'),
		operacao('Delete', 'delete', 'Delete an agent nucleo', 'nucleo/delete', 'The agents stay, loose and with their own memory. No conversation is deleted'),
		operacao('Get Many', 'getAll', 'Get many agent nucleos', 'nucleo/list', 'Who is in each nucleo and who uses its memory', 'nucleos'),
		operacaoSemNucleo('Remove Agent', 'removeAgent', 'Take an agent out of its nucleo', 'nucleo/setAgent', 'The nucleo memory goes with it'),
		operacao('Set Agent Memory', 'setMemory', 'Choose the memory an agent uses', 'nucleo/setMemory', 'Inside a nucleo the agent can use the nucleo memory or only its own. Outside, it can use the memory of a nucleo of the connection'),
		operacaoSemNucleo('Use Own Memory Only', 'ownMemory', 'Make an agent use only its own memory', 'nucleo/setMemory', 'Turns off the nucleo memory for that agent'),
		operacao('Update', 'update', 'Rename a nucleo or switch its shared memory', 'nucleo/update', 'The shared memory switch turns the sharing of the whole nucleo on or off'),
	],
	default: 'getAll',
};

const camposDeNucleo: INodeProperties[] = [
	campoTexto('nucleo', ['create'], 'Name', 'name', 'Short name, up to 60 characters, like Store support', { required: true }),
	campoSimNao('nucleo', ['create'], 'Shared Memory', 'shared_memory', 'Whether the agents of the nucleo share the whole conversation', true),
	{
		displayName: 'Nucleo Name or ID',
		name: 'nucleo_id',
		type: 'options',
		typeOptions: lista('nucleo/list', 'nucleos', 'name', 'nucleo_id'),
		required: true,
		default: '',
		description: `Agent nucleo. ${DINAMICA}.`,
		displayOptions: mostrar('nucleo', ['update', 'delete', 'addAgent', 'setMemory']),
		routing: { send: { type: 'body', property: 'nucleo_id' } },
	},
	{
		displayName: 'Agent Name or ID',
		name: 'agent_id',
		type: 'options',
		typeOptions: lista('agent/list', 'agents', 'name', 'agent_id'),
		required: true,
		default: '',
		description: `AI agent of this connection. ${DINAMICA}.`,
		displayOptions: mostrar('nucleo', ['addAgent', 'removeAgent', 'setMemory', 'ownMemory']),
		routing: { send: { type: 'body', property: 'agent_id' } },
	},
	{
		displayName: 'Changes',
		name: 'nucleoChanges',
		type: 'collection',
		placeholder: 'Add Change',
		default: {},
		displayOptions: mostrar('nucleo', ['update']),
		options: [
			{ displayName: 'Name', name: 'name', type: 'string', default: '', description: 'New name', routing: { send: { type: 'body', property: 'name' } } },
			{ displayName: 'Shared Memory', name: 'shared_memory', type: 'boolean', default: true, description: 'Whether the agents of the nucleo share the whole conversation', routing: { send: { type: 'body', property: 'shared_memory' } } },
		],
	},
];

// Return All and Limit on the remaining Get Many (n8n review, 2026-12-09). Tasks and appointments page by offset in the
// API (limit up to 500). The others always return the whole list and take no limit, so Limit cuts it in the node.
const listasDaRevisao: INodeProperties[] = [
	...paginacao('task', ['getAll'], paginarPorOffset),
	...paginacao('appointment', ['getAll'], paginarPorOffset),
	...cortarNoNode('agent', ['getAll']),
	...cortarNoNode('nucleo', ['getAll']),
	...cortarNoNode('connection', ['getAll']),
	...cortarNoNode('customField', ['getAll']),
	...cortarNoNode('group', ['getAll']),
	...cortarNoNode('integration', ['getAll']),
	...cortarNoNode('knowledgeBase', ['getAll']),
	...cortarNoNode('label', ['list']),
	...cortarNoNode('macro', ['getAll']),
	...cortarNoNode('quickReply', ['getAll']),
	...cortarNoNode('segment', ['getAll']),
	...cortarNoNode('workflow', ['getAll']),
];

// Return All and Limit on the lists that had a fixed cap (n8n review, 2026-12-09). Since ZAPZ API v2 of 2026-12-09 they
// take limit and offset, so the node follows the pages. The Limit maximum is the most the API gives per request; Pix
// charges come 50 at a time, so Return All asks 50 per page there. Templates are GET: limit and offset go in the query.
const listasComTeto: INodeProperties[] = [
	...paginacao('adSpend', ['getAll'], paginarPorOffset, 500),
	...paginacao('cadence', ['getAll'], paginarPorOffset, 200),
	...paginacao('form', ['list'], paginarPorOffset, 100),
	...paginacao('link', ['getAll'], paginarPorOffset, 200),
	...paginacao('media', ['getAll'], paginarPorOffset, 200),
	...paginacao('note', ['getAll'], paginarPorOffset, 200),
	...paginacao('pixCharge', ['getAll'], paginarPorOffsetDe(50), 50),
	...paginacao('template', ['list'], paginarPorOffset, 100, 'query'),
	...paginacao('notification', ['getAll'], paginarPorOffset, 200),
	...paginacao('csat', ['getAll'], paginarPorOffset, 200),
	...paginacao('integration', ['activity'], paginarPorOffset, 100),
	...paginacao('contact', ['getSuggestions'], paginarPorOffset, 200),
	...paginacao('segment', ['getContacts'], paginarPorOffset, 5000),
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
			...camposDeAgente,
			comErroDaApi(operacoesDeBase),
			...camposDeBase,
			comErroDaApi(operacoesDeFluxo),
			...camposDeFluxo,
			...camposDeContatoNovos,
			...camposDeEtiquetaNovos,
			...camposDeConversaNovos,
			comErroDaApi(operacoesDeResposta),
			...camposDeResposta,
			comErroDaApi(operacoesDeEquipe),
			comErroDaApi(operacoesDeNota),
			...camposDeNota,
			comErroDaApi(operacoesDeMacro),
			...camposDeMacro,
			comErroDaApi(operacoesDePix),
			...camposDePix,
			comErroDaApi(operacoesDeLink),
			...camposDeLink,
			comErroDaApi(operacoesDeProduto),
			...camposDeProduto,
			comErroDaApi(operacoesDeMidia),
			...camposDeMidia,
			comErroDaApi(operacoesDeCadencia),
			...camposDeCadencia,
			comErroDaApi(operacoesDeRespostaAutomatica),
			...camposDeRespostaAutomatica,
			comErroDaApi(operacoesDeFollowUp),
			...camposDeFollowUp,
			comErroDaApi(operacoesDeNotificacao),
			...camposDeNotificacao,
			comErroDaApi(operacoesDeMetricas),
			...camposDeMetricas,
			comErroDaApi(operacoesDeBackup),
			comErroDaApi(operacoesDeInvestimento),
			...camposDeInvestimento,
			comErroDaApi(operacoesDeTreino),
			...camposDeTreino,
			comErroDaApi(operacoesDeCsat),
			...camposDeCsat,
			comErroDaApi(operacoesDeIntegracao),
			...camposDeIntegracao,
			...camposDeMensagemNovos,
			...camposDeConversaH,
			...camposDeModelo,
			comErroDaApi(operacoesDeConta),
			...camposDeConta,
			comErroDaApi(operacoesDeCampanha),
			...camposDeCampanha,
			comErroDaApi(operacoesDeGrupo),
			...camposDeGrupo,
			comErroDaApi(operacoesDeConexao),
			comErroDaApi(operacoesDeCampo),
			...camposDeCampo,
			comErroDaApi(operacoesDeSegmento),
			...camposDeSegmento,
			comErroDaApi(operacoesDeNomeDoPainel),
			...camposDeNomeDoPainel,
			comErroDaApi(operacoesDeNucleo),
			...camposDeNucleo,
			...listasDaRevisao,
			...listasComTeto,
		],
	};
}
