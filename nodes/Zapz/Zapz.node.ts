import type { INodeProperties, INodeType, INodeTypeDescription } from 'n8n-workflow';
import { NodeConnectionTypes } from 'n8n-workflow';

// Rotas e campos tirados da referência da API v2 do ZAPZ (usezapz.com/docs, Endpoints). O caminho é
// {base}/{controller}/{action}/{instance}; a instância vem da credencial, porque cada chave é de uma conexão.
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
		{ name: 'Contato', value: 'contact' },
		{ name: 'Conversa', value: 'chat' },
		{ name: 'Etiqueta', value: 'label' },
		{ name: 'Formulário', value: 'form' },
		{ name: 'Mensagem', value: 'message' },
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
			name: 'Enviar Botões',
			value: 'sendButtons',
			// eslint-disable-next-line n8n-nodes-base/node-param-operation-option-action-miscased -- a regra apaga letra acentuada
			action: 'Enviar mensagem com botões',
			description: 'Mensagem interativa com até 3 botões',
			routing: { request: { method: 'POST', url: rota('message/sendButtons') } },
		},
		{
			name: 'Enviar Mídia',
			value: 'sendMedia',
			// eslint-disable-next-line n8n-nodes-base/node-param-operation-option-action-miscased -- a regra apaga letra acentuada
			action: 'Enviar imagem, vídeo, áudio ou documento',
			description: 'Envia mídia a partir de uma URL',
			routing: { request: { method: 'POST', url: rota('message/sendMedia') } },
		},
		{
			name: 'Enviar Template',
			value: 'sendTemplate',
			action: 'Enviar template aprovado',
			description: 'Envia um template aprovado pela Meta, inclusive fora da janela de 24 horas',
			routing: { request: { method: 'POST', url: rota('message/sendTemplate') } },
		},
		{
			name: 'Enviar Texto',
			value: 'sendText',
			action: 'Enviar mensagem de texto',
			description: 'Envia uma mensagem de texto',
			routing: { request: { method: 'POST', url: rota('message/sendText') } },
		},
	],
	default: 'sendText',
};

const camposDeMensagem: INodeProperties[] = [
	numero('message', ['sendText', 'sendMedia', 'sendTemplate', 'sendButtons'], 'Número do destinatário, com DDI e DDD'),
	{
		displayName: 'Text',
		name: 'text',
		type: 'string',
		typeOptions: { rows: 4 },
		required: true,
		default: '',
		description: 'Texto da mensagem',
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
				description: 'Agente de IA que responde. Precisa ser um agente ativo desta conexão.',
				routing: { send: { type: 'body', property: 'agent_id' } },
			},
			{
				displayName: 'Delay (Ms)',
				name: 'delay',
				type: 'number',
				typeOptions: { minValue: 0, maxValue: 10000 },
				default: 0,
				description: 'Espera antes de enviar, em milissegundos (até 10000)',
				routing: { send: { type: 'body', property: 'delay' } },
			},
			{
				displayName: 'Reply Mode',
				name: 'reply_mode',
				type: 'options',
				options: [
					{ name: 'Agente De IA', value: 'agent' },
					{ name: 'Equipe', value: 'team' },
				],
				default: 'agent',
				description: 'Quem atende a resposta do cliente',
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
			{ name: 'Áudio', value: 'audio' },
			{ name: 'Documento', value: 'document' },
			{ name: 'Imagem', value: 'image' },
			{ name: 'Vídeo', value: 'video' },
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
		placeholder: 'https://exemplo.com.br/arquivo.jpg',
		description: 'Endereço público da mídia',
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
				description: 'Legenda da mídia',
				routing: { send: { type: 'body', property: 'caption' } },
			},
			{
				displayName: 'File Name',
				name: 'fileName',
				type: 'string',
				default: '',
				description: 'Nome do arquivo, para documentos',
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
		description: 'Nome do template aprovado',
		displayOptions: mostrar('message', ['sendTemplate']),
		routing: { send: { type: 'body', property: 'name' } },
	},
	{
		displayName: 'Language',
		name: 'language',
		type: 'string',
		default: 'pt_BR',
		description: 'Código do idioma do template',
		displayOptions: mostrar('message', ['sendTemplate']),
		routing: { send: { type: 'body', property: 'language' } },
	},
	{
		displayName: 'Components (JSON)',
		name: 'components',
		type: 'json',
		default: '[]',
		description: 'Componentes do template com as variáveis, no formato da Meta',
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
		description: 'Texto do corpo da mensagem',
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
		description: 'Até 3 botões',
		displayOptions: mostrar('message', ['sendButtons']),
		options: [
			{
				displayName: 'Button',
				name: 'button',
				values: [
					{ displayName: 'ID', name: 'id', type: 'string', default: '', description: 'Identificador devolvido quando o cliente clica' },
					{ displayName: 'Title', name: 'title', type: 'string', default: '', description: 'Texto do botão (até 20 caracteres)' },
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
				description: 'Cabeçalho da mensagem',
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
			name: 'Ligar Ou Desligar O Agente',
			value: 'toggleBot',
			action: 'Ligar ou desligar o agente na conversa',
			routing: { request: { method: 'POST', url: rota('chat/toggleBot') } },
		},
		{
			name: 'Marcar Como Lida',
			value: 'markAsRead',
			action: 'Marcar mensagem como lida',
			routing: { request: { method: 'POST', url: rota('chat/markMessageAsRead') } },
		},
	],
	default: 'toggleBot',
};

const camposDeConversa: INodeProperties[] = [
	numero('chat', ['toggleBot'], 'Número do contato'),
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
		description: 'ID da mensagem recebida (vem no gatilho em data.message_id)',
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
			name: 'Normalizar Número',
			value: 'normalize',
			// eslint-disable-next-line n8n-nodes-base/node-param-operation-option-action-miscased -- a regra apaga letra acentuada
			action: 'Normalizar número para o formato do WhatsApp',
			description: 'Devolve o número no formato que o WhatsApp usa (JID)',
			routing: { request: { method: 'POST', url: rota('chat/checkIsWhatsApp') } },
		},
	],
	default: 'normalize',
};

const camposDeContato: INodeProperties[] = [numero('contact', ['normalize'], 'Número a normalizar')];

const operacoesDeFormulario: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['form'] } },
	options: [
		{
			name: 'Enviar',
			value: 'send',
			// eslint-disable-next-line n8n-nodes-base/node-param-operation-option-action-miscased -- a regra apaga letra acentuada
			action: 'Enviar formulário na conversa',
			description: 'Envia um formulário publicado para a conversa com o número',
			routing: { request: { method: 'POST', url: rota('forms/send') } },
		},
	],
	default: 'send',
};

const camposDeFormulario: INodeProperties[] = [
	numero('form', ['send'], 'Número do contato. Precisa ter conversa nesta conexão.'),
	{
		displayName: 'Form ID',
		name: 'formulario_id',
		type: 'string',
		required: true,
		default: '',
		description: 'ID do formulário publicado no ZAPZ',
		displayOptions: mostrar('form', ['send']),
		routing: { send: { type: 'body', property: 'formulario_id' } },
	},
	{
		displayName: 'Message',
		name: 'mensagem',
		type: 'string',
		default: '',
		description: 'Texto que acompanha o formulário (até 1024 caracteres)',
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
			name: 'Atualizar',
			value: 'update',
			action: 'Adicionar ou remover etiquetas de um contato',
			routing: { request: { method: 'POST', url: rota('label/updateLabels') } },
		},
		{
			name: 'Listar',
			value: 'list',
			action: 'Listar etiquetas e contatos',
			routing: { request: { method: 'GET', url: rota('label/getLabels') } },
		},
	],
	default: 'update',
};

const camposDeEtiqueta: INodeProperties[] = [
	numero('label', ['update'], 'Número do contato'),
	{
		displayName: 'Labels',
		name: 'labels',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'VIP, Suporte',
		description: 'Etiquetas separadas por vírgula',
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
			{ name: 'Adicionar', value: 'add' },
			{ name: 'Remover', value: 'remove' },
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
		description: 'Envia mensagens e cuida das conversas do WhatsApp pela API oficial, com o ZAPZ',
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
