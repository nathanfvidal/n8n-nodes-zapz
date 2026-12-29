// The node parameter names are n8n-facing; the body fields must stay the ones the ZAPZ API v2 expects.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { Zapz } = require('../dist/nodes/Zapz/Zapz.node.js');
const props = new Zapz().description.properties;
const corpo = (nome, recurso) =>
	props.find((p) => p.name === nome && p.displayOptions?.show?.resource?.includes(recurso))?.routing?.send?.property;

test('Form send keeps the API body fields', () => {
	assert.equal(corpo('formId', 'form'), 'formulario_id');
	assert.equal(corpo('number', 'form'), 'number');
	// 0.13.0: the optional message lives in Options, still sent as mensagem
	assert.equal(corpo('formMessage', 'form'), undefined);
	const opcoes = props.find((p) => p.name === 'formOptions');
	assert.equal(opcoes.type, 'collection');
	assert.deepEqual(opcoes.displayOptions.show, { resource: ['form'], operation: ['send'] });
	assert.deepEqual(opcoes.options.map((o) => [o.name, o.routing.send.property]), [['formMessage', 'mensagem']]);
});

test('Send Text posts to message/sendText with number and text', () => {
	const op = props.find((p) => p.name === 'operation' && p.displayOptions.show.resource[0] === 'message');
	const enviar = op.options.find((o) => o.value === 'sendText');
	assert.match(enviar.routing.request.url, /"\/message\/sendText\/"/);
	assert.equal(corpo('text', 'message'), 'text');
});

// 0.4.0: each new operation must call the API v2 route proven against a real phone (03/12/2026), with the API field names.
const operacao = (recurso, valor) =>
	props.find((p) => p.name === 'operation' && p.displayOptions.show.resource[0] === recurso).options.find((o) => o.value === valor);
const campo = (nome, recurso, op) =>
	props.find((p) => p.name === nome && p.displayOptions?.show?.resource?.includes(recurso) && p.displayOptions.show.operation?.includes(op));

const rotas = [
	['message', 'sendList', 'POST', 'message/sendList', { listText: 'text', rows: 'sections' }],
	['message', 'sendPoll', 'POST', 'message/sendPoll', { pollQuestion: 'name', pollOptions: 'values' }],
	['message', 'sendLocation', 'POST', 'message/sendLocation', { latitude: 'latitude', longitude: 'longitude' }],
	['message', 'sendContact', 'POST', 'message/sendContact', { contactName: 'contact.fullName', contactPhone: 'contact.phoneNumber' }],
	['message', 'sendCtaUrl', 'POST', 'message/sendCTAUrl', { ctaText: 'text', url: 'url', displayText: 'displayText' }],
	['message', 'react', 'POST', 'message/sendReaction', { messageId: 'key.id', reaction: 'reaction', number: 'number' }],
	['message', 'delete', 'DELETE', 'chat/deleteMessage', { messageId: 'messageId', number: 'number' }],
	['message', 'getAll', 'POST', 'chat/findMessages', { number: 'number', limit: 'limit' }],
	['message', 'getMedia', 'POST', 'chat/getBase64FromMediaMessage', { messageId: 'message.key.id' }],
	['chat', 'sendPresence', 'POST', 'chat/sendPresence', { number: 'number', presence: 'presence' }],
	['form', 'list', 'POST', 'forms/list', {}],
	['form', 'responses', 'POST', 'forms/responses', { formId: 'formulario_id', limit: 'limit' }],
	['template', 'list', 'GET', 'business/getTemplates', {}],
];

for (const [recurso, valor, metodo, caminho, campos] of rotas) {
	test(`${recurso} ${valor} calls ${metodo} ${caminho} with the API fields`, () => {
		const op = operacao(recurso, valor);
		assert.ok(op, `operation ${valor} missing`);
		assert.equal(op.routing.request.method, metodo);
		assert.ok(op.routing.request.url.includes(`"/${caminho}/"`), op.routing.request.url);
		for (const [nome, propriedade] of Object.entries(campos)) {
			assert.equal(campo(nome, recurso, valor)?.routing?.send?.property, propriedade, `${nome} -> ${propriedade}`);
		}
	});
}

// 0.5.0: CRM, agenda and AI agents (API v2 plan 022, phase 1, 2026-12-04). Every call is POST with the API field names.
const rotasNovas = [
	['deal', 'create', 'crm/createDeal', { contact_phone: 'contact_phone' }],
	['deal', 'get', 'crm/getDeal', { deal_id: 'deal_id' }],
	['deal', 'getAll', 'crm/listDeals', { limit: 'limit' }],
	['deal', 'getStages', 'crm/listStages', {}],
	['deal', 'move', 'crm/moveDeal', { deal_id: 'deal_id', stage_id: 'stage_id' }],
	['deal', 'report', 'crm/report', { days: 'days' }],
	['deal', 'update', 'crm/updateDeal', { deal_id: 'deal_id' }],
	['task', 'create', 'crm/createTask', { title: 'title' }],
	['task', 'delete', 'crm/deleteTask', { task_id: 'task_id' }],
	['task', 'getAll', 'crm/listTasks', {}],
	['task', 'update', 'crm/updateTask', { task_id: 'task_id' }],
	['appointment', 'attendance', 'agenda/attendance', { appointment_id: 'appointment_id', presenca: 'presenca' }],
	['appointment', 'cancel', 'agenda/cancel', { appointment_id: 'appointment_id' }],
	['appointment', 'create', 'agenda/create', { number: 'number', starts_at: 'starts_at' }],
	['appointment', 'getAll', 'agenda/listAppointments', {}],
	['appointment', 'reschedule', 'agenda/reschedule', { appointment_id: 'appointment_id', starts_at: 'starts_at' }],
	['appointment', 'slots', 'agenda/availableSlots', { slotCount: 'limit' }],
	['agent', 'getAll', 'agent/list', {}],
];

for (const [recurso, valor, caminho, campos] of rotasNovas) {
	test(`${recurso} ${valor} calls POST ${caminho} with the API fields`, () => {
		const op = operacao(recurso, valor);
		assert.ok(op, `operation ${valor} missing`);
		assert.equal(op.routing.request.method, 'POST');
		assert.ok(op.routing.request.url.includes(`"/${caminho}/"`), op.routing.request.url);
		for (const [nome, propriedade] of Object.entries(campos)) {
			assert.equal(campo(nome, recurso, valor)?.routing?.send?.property, propriedade, `${nome} -> ${propriedade}`);
		}
	});
}

test('every send operation lets the workflow pick the AI agent from agent/list', () => {
	const envios = operacao('message', 'sendText') && props.find((p) => p.name === 'operation' && p.displayOptions.show.resource[0] === 'message')
		.options.filter((o) => o.value.startsWith('send')).map((o) => o.value);
	for (const envio of envios) {
		const colecao = props.find((p) => p.type === 'collection' && p.displayOptions?.show?.operation?.includes(envio) && p.options.some((o) => o.name === 'agent_id'));
		assert.ok(colecao, `${envio} has no agent field`);
		const agente = colecao.options.find((o) => o.name === 'agent_id');
		assert.equal(agente.type, 'options');
		assert.ok(agente.typeOptions.loadOptions.routing.request.url.includes('"/agent/list/"'));
		assert.ok(colecao.options.some((o) => o.name === 'reply_mode'), `${envio} has no reply mode`);
	}
});

test('lost reasons are the same list the ZAPZ CRM uses', () => {
	const motivo = props.find((p) => p.name === 'moveFields').options.find((o) => o.name === 'lost_reason');
	assert.deepEqual(motivo.options.map((o) => o.value).sort(), ['Escolheu um concorrente', 'Fora do perfil', 'Outro', 'Parou de responder', 'Preço', 'Sem interesse agora', 'Sem orçamento'].sort());
});

// 0.6.0: support (API v2 plan 022, phase 2, 2026-12-04). Every call is POST with the API field names.
const rotasDoAtendimento = [
	['contact', 'create', 'contacts/create', { first_name: 'first_name' }],
	['contact', 'get', 'contacts/get', { contact_id: 'contact_id' }],
	['contact', 'getAll', 'contacts/list', {}],
	['contact', 'update', 'contacts/update', { contact_id: 'contact_id' }],
	['contact', 'delete', 'contacts/delete', { contact_id: 'contact_id' }],
	['contact', 'merge', 'contacts/merge', { keep_id: 'keep_id', remove_id: 'remove_id' }],
	['contact', 'import', 'contacts/import', { contacts: 'contacts' }],
	['contact', 'normalize', 'chat/checkIsWhatsApp', { number: 'number' }],
	['label', 'create', 'tags/create', { tag: 'tag', scope: 'scope' }],
	['label', 'rename', 'tags/update', { tag_id: 'tag_id', tag: 'tag' }],
	['label', 'deleteLabel', 'tags/delete', { tag_id: 'tag_id' }],
	['quickReply', 'create', 'quickReplies/create', { shortcut: 'shortcut', title: 'title', content: 'content' }],
	['quickReply', 'getAll', 'quickReplies/list', {}],
	['quickReply', 'update', 'quickReplies/update', { quick_reply_id: 'quick_reply_id' }],
	['quickReply', 'delete', 'quickReplies/delete', { quick_reply_id: 'quick_reply_id' }],
	['team', 'getMembers', 'team/list', {}],
	['team', 'getTeams', 'team/list', {}],
	['note', 'create', 'notes/create', { number: 'number', content: 'content' }],
	['note', 'getAll', 'notes/list', { number: 'number' }],
	['chat', 'assign', 'chat/assign', { number: 'number', operator_user_id: 'operator_user_id' }],
	['chat', 'unassign', 'chat/assign', { number: 'number', semAtendente: 'operator_user_id' }],
	['chat', 'transfer', 'chat/transfer', { number: 'number', team_id: 'team_id' }],
	['chat', 'setPriority', 'chat/setPriority', { number: 'number', priority: 'priority' }],
	['chat', 'endSupport', 'chat/endSupport', { number: 'number' }],
	['chat', 'toggleBot', 'chat/toggleBot', { number: 'number', bot_active: 'bot_active' }],
	['macro', 'getAll', 'macros/list', {}],
	['macro', 'run', 'macros/run', { macro_id: 'macro_id', number: 'number' }],
	['pixCharge', 'create', 'pix/charge', { number: 'number', amount_cents: 'amount_cents' }],
	['pixCharge', 'getAll', 'pix/list', { number: 'number' }],
	['pixCharge', 'markPaid', 'pix/markPaid', { charge_id: 'charge_id' }],
	['pixCharge', 'cancel', 'pix/cancel', { charge_id: 'charge_id' }],
];

for (const [recurso, valor, caminho, campos] of rotasDoAtendimento) {
	test(`${recurso} ${valor} calls POST ${caminho} with the API fields`, () => {
		const op = operacao(recurso, valor);
		assert.ok(op, `operation ${valor} missing`);
		assert.equal(op.routing.request.method, 'POST');
		assert.ok(op.routing.request.url.includes(`"/${caminho}/"`), op.routing.request.url);
		for (const [nome, propriedade] of Object.entries(campos)) {
			assert.equal(campo(nome, recurso, valor)?.routing?.send?.property, propriedade, `${nome} -> ${propriedade}`);
		}
	});
}

test('unassign sends operator_user_id null and a note with people goes only to them', () => {
	assert.equal(campo('semAtendente', 'chat', 'unassign').routing.send.value, '={{ null }}');
	const recipients = props.find((p) => p.name === 'noteFields').options.find((o) => o.name === 'recipients');
	assert.equal(typeof recipients.routing.send.preSend[0], 'function');
});

test('every resource lists its operations without duplicate values', () => {
	for (const p of props.filter((x) => x.name === 'operation')) {
		const valores = p.options.map((o) => o.value);
		assert.equal(new Set(valores).size, valores.length, p.displayOptions.show.resource[0]);
	}
});

// 0.7.0: AI agents, knowledge bases and workflows (API v2 plan 022, phase 3, batch D, 2026-12-04).
const rotasDoLoteD = [
	['agent', 'get', 'agent/get', { agent_id: 'agent_id' }],
	['agent', 'getModels', 'agent/listModels', {}],
	['agent', 'setActive', 'agent/setActive', { agent_id: 'agent_id', active: 'active' }],
	['agent', 'update', 'agent/update', { agent_id: 'agent_id' }],
	['knowledgeBase', 'getAll', 'knowledge/list', {}],
	['knowledgeBase', 'get', 'knowledge/get', { base_id: 'base_id' }],
	['knowledgeBase', 'create', 'knowledge/createBase', { baseName: 'name', baseDescription: 'description' }],
	['knowledgeBase', 'addText', 'knowledge/addText', { base_id: 'base_id', knowledgeTitle: 'title', knowledgeText: 'text' }],
	['knowledgeBase', 'link', 'knowledge/link', { base_id: 'base_id', agent_id: 'agent_id' }],
	['knowledgeBase', 'unlink', 'knowledge/unlink', { base_id: 'base_id', agent_id: 'agent_id' }],
	['workflow', 'getAll', 'workflow/list', {}],
	['workflow', 'get', 'workflow/get', { workflow_id: 'workflow_id' }],
	['workflow', 'setActive', 'workflow/setActive', { workflow_id: 'workflow_id', active: 'active' }],
	['workflow', 'getExecutions', 'workflow/executions', {}],
	['workflow', 'run', 'workflow/run', { workflow_id: 'workflow_id', number: 'number' }],
];

for (const [recurso, valor, caminho, campos] of rotasDoLoteD) {
	test(`${recurso} ${valor} calls POST ${caminho} with the API fields`, () => {
		const op = operacao(recurso, valor);
		assert.ok(op, `operation ${valor} missing`);
		assert.equal(op.routing.request.method, 'POST');
		assert.ok(op.routing.request.url.includes(`"/${caminho}/"`), op.routing.request.url);
		for (const [nome, propriedade] of Object.entries(campos)) {
			assert.equal(campo(nome, recurso, valor)?.routing?.send?.property, propriedade, `${nome} -> ${propriedade}`);
		}
	});
}

test('agent update and workflow run send the API fields from their collections', () => {
	const doAgente = props.find((p) => p.name === 'agentFields').options.map((o) => o.routing.send.property).sort();
	assert.deepEqual(doAgente, ['ai_connection_id', 'handoff_enabled', 'model_id', 'name', 'pause_on_human_message', 'publish', 'system_prompt', 'temperature']);
	const doDisparo = props.find((p) => p.name === 'runFields').options;
	assert.equal(doDisparo.find((o) => o.name === 'data').routing.send.property, 'data');
	const filtros = props.find((p) => p.name === 'executionFilters').options.find((o) => o.name === 'status').options.map((o) => o.value).sort();
	assert.deepEqual(filtros, ['completed', 'completed_with_errors', 'failed', 'running', 'waiting']);
});

// 0.8.0: links, products, media library and forms (API v2 plan 022, phase 3, batch E, 2026-12-04).
const rotasDoLoteE = [
	['link', 'getAll', 'links/list', {}],
	['link', 'createCampaign', 'links/createCampaign', { linkName: 'name', linkMessage: 'message' }],
	['link', 'createRedirect', 'links/createRedirect', { linkName: 'name' }],
	['link', 'update', 'links/update', { link_id: 'link_id' }],
	['link', 'delete', 'links/delete', { link_id: 'link_id' }],
	['link', 'stats', 'links/stats', { link_id: 'link_id', days: 'days' }],
	['product', 'getAll', 'products/list', {}],
	['product', 'create', 'products/create', { productName: 'name', price: 'price' }],
	['product', 'update', 'products/update', { product_id: 'product_id' }],
	['product', 'delete', 'products/delete', { product_id: 'product_id' }],
	['media', 'getAll', 'media/list', { type: 'type' }],
	['media', 'upload', 'media/upload', { file_name: 'file_name', mime_type: 'mime_type', scope: 'scope' }],
	['media', 'delete', 'media/delete', { media_id: 'media_id' }],
	['form', 'create', 'forms/create', { formName: 'name', formDefinition: 'definition' }],
	['form', 'get', 'forms/get', { formId: 'formulario_id' }],
	['form', 'update', 'forms/update', { formId: 'formulario_id' }],
	['form', 'validate', 'forms/validate', { formId: 'formulario_id' }],
	['form', 'publish', 'forms/publish', { formId: 'formulario_id' }],
];

for (const [recurso, valor, caminho, campos] of rotasDoLoteE) {
	test(`${recurso} ${valor} calls POST ${caminho} with the API fields`, () => {
		const op = operacao(recurso, valor);
		assert.ok(op, `operation ${valor} missing`);
		assert.equal(op.routing.request.method, 'POST');
		assert.ok(op.routing.request.url.includes(`"/${caminho}/"`), op.routing.request.url);
		for (const [nome, propriedade] of Object.entries(campos)) {
			assert.equal(campo(nome, recurso, valor)?.routing?.send?.property, propriedade, `${nome} -> ${propriedade}`);
		}
	});
}

test('batch E collections send the API fields', () => {
	const colecao = (nome) => props.find((p) => p.name === nome).options.map((o) => o.routing.send.property).sort();
	assert.deepEqual(colecao('campaignLinkFields'), ['active', 'expires_at', 'tags', 'usage_limit']);
	assert.deepEqual(colecao('redirectLinkFields'), ['active', 'connection_ids', 'message']);
	assert.deepEqual(colecao('linkUpdateFields'), ['active', 'connection_ids', 'expires_at', 'message', 'name', 'tags', 'usage_limit']);
	assert.deepEqual(colecao('productUpdateFields'), ['active', 'category', 'currency', 'custom_fields', 'description', 'name', 'price', 'purchase_url', 'sku', 'stock_quantity']);
	assert.deepEqual(colecao('productFilters'), ['active', 'search']);
	assert.deepEqual(colecao('formUpdateFields'), ['definition', 'message', 'name', 'valid_hours']);
	const fonte = props.filter((p) => p.displayOptions?.show?.source);
	assert.deepEqual(fonte.map((p) => [p.name, p.routing.send.property, p.displayOptions.show.source[0]]).sort(), [['base64', 'base64', 'base64'], ['url', 'url', 'url']]);
	const tags = props.find((p) => p.name === 'campaignLinkFields').options.find((o) => o.name === 'tags');
	assert.match(tags.routing.send.value, /split\(","\)/);
});

const rotasDoLoteF = [
	['cadence', 'getAll', 'cadence/list', {}],
	['cadence', 'get', 'cadence/list', { cadence_id: 'cadence_id' }],
	['cadence', 'enroll', 'cadence/enroll', { cadence_id: 'cadence_id', number: 'number', conversation_id: 'conversation_id' }],
	['cadence', 'unenroll', 'cadence/unenroll', { cadence_id: 'cadence_id', number: 'number' }],
	['autoReply', 'get', 'autoReply/get', {}],
	['autoReply', 'update', 'autoReply/update', { scope: 'scope' }],
	['followUp', 'get', 'followUp/get', {}],
	['followUp', 'update', 'followUp/update', { scope: 'scope' }],
	['followUp', 'getQueue', 'followUp/queue', {}],
	['followUp', 'dismiss', 'followUp/dismiss', { number: 'number', dismissDays: 'days' }],
	['notification', 'getAll', 'notifications/list', { unread_only: 'unread_only' }],
	['notification', 'markRead', 'notifications/markRead', { markAll: 'all', notification_ids: 'notification_ids' }],
	['metrics', 'overview', 'metrics/overview', { metricsDays: 'days' }],
	['backup', 'export', 'backup/export', {}],
	['adSpend', 'getAll', 'ads/listSpend', { filterMonth: 'month' }],
	['adSpend', 'set', 'ads/setSpend', { month: 'month', origin: 'origin', amount: 'amount' }],
	['adSpend', 'delete', 'ads/deleteSpend', { spend_id: 'spend_id' }],
];

for (const [recurso, valor, caminho, campos] of rotasDoLoteF) {
	test(`${recurso} ${valor} calls POST ${caminho} with the API fields`, () => {
		const op = operacao(recurso, valor);
		assert.ok(op, `operation ${valor} missing`);
		assert.equal(op.routing.request.method, 'POST');
		assert.ok(op.routing.request.url.includes(`"/${caminho}/"`), op.routing.request.url);
		for (const [nome, propriedade] of Object.entries(campos)) {
			assert.equal(campo(nome, recurso, valor)?.routing?.send?.property, propriedade, `${nome} -> ${propriedade}`);
		}
	});
}

test('batch F settings send the API fields', () => {
	const colecao = (nome) => props.find((p) => p.name === nome).options.map((o) => o.routing.send.property).sort();
	assert.deepEqual(colecao('autoReplyFields'), ['out_of_hours_ai_continues', 'out_of_hours_enabled', 'out_of_hours_interval_min', 'welcome_enabled', 'welcome_text']);
	assert.deepEqual(colecao('followUpFields'), ['enabled', 'stalled_days', 'weekdays', 'window_end', 'window_start']);
	const dias = props.find((p) => p.name === 'followUpFields').options.find((o) => o.name === 'weekdays');
	assert.match(dias.routing.send.value, /Number\(t\.trim\(\)\)/);
});

// 0.9.0: AI training, agent voice and tools, contact profile and suggestions, CSAT and integrations (plan 022, batch G).
const rotasDoLoteG = [
	['training', 'summary', 'training/summary', {}],
	['training', 'markError', 'training/markError', { conversation_id: 'conversation_id', number: 'number', message_id: 'message_id', expected: 'expected' }],
	['training', 'dismissError', 'training/dismissError', { feedback_id: 'feedback_id' }],
	['training', 'updateGap', 'training/updateGap', { gap_id: 'gap_id', gapStatus: 'status' }],
	['agent', 'getVoice', 'agent/getVoice', { agent_id: 'agent_id' }],
	['agent', 'setVoiceMode', 'agent/setVoiceMode', { agent_id: 'agent_id', voiceMode: 'mode' }],
	['agent', 'setToolActive', 'agent/setToolActive', { agent_id: 'agent_id', tool_id: 'tool_id', toolActive: 'active', publishTool: 'publish' }],
	['contact', 'getSuggestions', 'contacts/suggestions', {}],
	['contact', 'decideSuggestion', 'contacts/decideSuggestion', { suggestion_id: 'suggestion_id', accept: 'accept' }],
	['csat', 'getAll', 'csat/list', {}],
	['integration', 'getAll', 'integrations/list', {}],
	['integration', 'activity', 'integrations/activity', { integration_id: 'integration_id' }],
];

for (const [recurso, valor, caminho, campos] of rotasDoLoteG) {
	test(`${recurso} ${valor} calls POST ${caminho} with the API fields`, () => {
		const op = operacao(recurso, valor);
		assert.ok(op, `operation ${valor} missing`);
		assert.equal(op.routing.request.method, 'POST');
		assert.ok(op.routing.request.url.includes(`"/${caminho}/"`), op.routing.request.url);
		for (const [nome, propriedade] of Object.entries(campos)) {
			assert.equal(campo(nome, recurso, valor)?.routing?.send?.property, propriedade, `${nome} -> ${propriedade}`);
		}
	});
}

test('batch G collections and contact profile send the API fields', () => {
	const colecao = (nome) => props.find((p) => p.name === nome).options.map((o) => o.routing.send.property).sort();
	assert.deepEqual(colecao('trainingFilters'), ['agent_id', 'limit', 'weeks']);
	// 0.14.0: Limit left these collections for the Return All + Limit pair
	assert.deepEqual(colecao('suggestionFilters'), ['contact_id', 'status']);
	assert.deepEqual(colecao('csatFilters'), ['from', 'rating', 'to']);
	assert.deepEqual(colecao('activityFilters'), ['result']);
	for (const nome of ['contactFields', 'contactUpdate']) {
		const nomes = colecao(nome);
		for (const f of ['decision_role', 'main_pain', 'address_street', 'address_number', 'address_complement', 'address_district']) assert.ok(nomes.includes(f), `${nome} ${f}`);
	}
	const papel = props.find((p) => p.name === 'contactFields').options.find((o) => o.name === 'decision_role').options.map((o) => o.value).sort();
	assert.deepEqual(papel, ['decision_maker', 'influencer', 'user']);
	const modos = props.find((p) => p.name === 'voiceMode').options.map((o) => o.value).sort();
	assert.deepEqual(modos, ['ai_decides', 'audio', 'text']);
	const situacoes = props.find((p) => p.name === 'gapStatus').options.map((o) => o.value).sort();
	assert.deepEqual(situacoes, ['answered', 'ignored', 'open']);
});

// 0.10.0: the API v2 routes the node did not have (messages, chats, templates, business account, campaigns, groups and
// connection). Method, route and body field names from the API v2 reference.
const rotasDaVersao010 = [
	['message', 'sendAudio', 'POST', 'message/sendAudio', { number: 'number', audio: 'audio' }],
	['message', 'sendSticker', 'POST', 'message/sendSticker', { number: 'number', sticker: 'sticker' }],
	['message', 'sendProduct', 'POST', 'message/sendProduct', { number: 'number', catalogId: 'catalogId', productRetailerId: 'productRetailerId' }],
	['message', 'sendCatalog', 'POST', 'message/sendCatalog', { number: 'number' }],
	['message', 'sendFlow', 'POST', 'message/sendFlow', { number: 'number', flowId: 'flowId' }],
	['message', 'sendOtp', 'POST', 'message/sendOtp', { number: 'number', otpTemplate: 'template', code: 'code' }],
	['message', 'sendDrip', 'POST', 'message/sendDrip', { number: 'number', dripMessages: 'messages' }],
	['message', 'edit', 'PUT', 'chat/updateMessage', { number: 'number', editMessageId: 'messageId', editText: 'text' }],
	['chat', 'archive', 'POST', 'chat/archiveChat', { number: 'number', archive: 'archive' }],
	['chat', 'getAll', 'POST', 'chat/findContacts', {}],
	['chat', 'getProfilePicture', 'POST', 'chat/fetchProfilePictureUrl', { number: 'number' }],
	['chat', 'update', 'POST', 'chat/updateConversation', { number: 'number' }],
	['deal', 'getCustomFields', 'POST', 'crm/listCustomFields', {}],
	['template', 'create', 'POST', 'business/createTemplate', { templateName: 'name', category: 'category', templateLanguage: 'language', templateComponents: 'components' }],
	['template', 'delete', 'DELETE', 'business/deleteTemplate', { templateName: 'name' }],
	['business', 'getAnalytics', 'GET', 'business/getAnalytics', {}],
	['business', 'getPhoneNumbers', 'GET', 'business/getPhoneNumbers', {}],
	['business', 'getProfile', 'GET', 'business/getBusinessProfile', {}],
	['business', 'getUsage', 'GET', 'business/getUsage', {}],
	['business', 'updateProfile', 'POST', 'business/updateBusinessProfile', {}],
	['campaign', 'addContacts', 'POST', 'campaign/addContacts', { campaignId: 'campaignId', campaignContacts: 'contacts' }],
	['campaign', 'create', 'POST', 'campaign/create', { campaignName: 'name', campaignTemplate: 'templateName', campaignContacts: 'contacts' }],
	['campaign', 'delete', 'POST', 'campaign/delete', { campaignId: 'campaignId' }],
	['campaign', 'get', 'POST', 'campaign/get', { campaignId: 'campaignId' }],
	['campaign', 'getAll', 'POST', 'campaign/list', {}],
	['campaign', 'pause', 'POST', 'campaign/pause', { campaignId: 'campaignId' }],
	['campaign', 'start', 'POST', 'campaign/start', { campaignId: 'campaignId' }],
	['group', 'get', 'POST', 'group/findGroupInfos', { groupJid: 'groupJid' }],
	['group', 'getAll', 'GET', 'group/fetchAllGroups', {}],
	['group', 'getParticipants', 'POST', 'group/fetchParticipants', { groupJid: 'groupJid' }],
	['connection', 'getAll', 'GET', 'instance/fetchInstances', {}],
	['connection', 'getState', 'GET', 'instance/connectionState', {}],
];

for (const [recurso, valor, metodo, caminho, campos] of rotasDaVersao010) {
	test(`0.10.0 ${recurso} ${valor} calls ${metodo} ${caminho} with the API fields`, () => {
		const op = operacao(recurso, valor);
		assert.ok(op, `operation ${valor} missing`);
		assert.equal(op.routing.request.method, metodo);
		assert.ok(op.routing.request.url.includes(`"/${caminho}/"`), op.routing.request.url);
		for (const [nome, propriedade] of Object.entries(campos)) {
			assert.equal(campo(nome, recurso, valor)?.routing?.send?.property, propriedade, `${nome} -> ${propriedade}`);
		}
	});
}

test('0.10.0 new resources are listed and every new send has Reply Handling', () => {
	const recursos = props.find((p) => p.name === 'resource').options.map((o) => o.value);
	for (const r of ['business', 'campaign', 'connection', 'group']) assert.ok(recursos.includes(r), r);
	const nomes = props.find((p) => p.name === 'resource').options.map((o) => o.name);
	assert.deepEqual(nomes, [...nomes].sort((a, b) => a.localeCompare(b)));
	const resposta = props.find((p) => p.name === 'replyFields').displayOptions.show.operation;
	for (const op of ['sendAudio', 'sendSticker', 'sendProduct', 'sendCatalog', 'sendFlow', 'sendOtp', 'sendDrip']) assert.ok(resposta.includes(op), op);
});

test('0.10.0 collections send the API fields', () => {
	const colecao = (nome) => props.find((p) => p.name === nome).options.map((o) => o.routing.send.property).sort();
	assert.deepEqual(colecao('catalogFields'), ['bodyText', 'catalogId', 'footerText', 'sections', 'thumbnailProductRetailerId']);
	assert.deepEqual(colecao('flowFields'), ['flowAction', 'flowActionPayload', 'flowCta', 'flowToken', 'footer', 'screenId', 'text']);
	assert.deepEqual(colecao('chatUpdateFields'), ['ai_memory', 'bot_active', 'contact_name', 'is_archived', 'is_pinned', 'notes', 'status', 'tags']);
	assert.deepEqual(colecao('chatListOptions'), ['where']);
	assert.deepEqual(colecao('profileFields'), ['about', 'address', 'description', 'email', 'vertical', 'websites']);
	assert.deepEqual(colecao('campaignFields'), ['batchInterval', 'batchSize', 'filterOptout', 'maxBlockRate', 'scheduledAt', 'startImmediately', 'templateLanguage', 'ttlSeconds', 'useMarketingApi', 'variableMapping']);
	assert.deepEqual(colecao('campaignFilters'), ['status']);
});

const rotasDoLoteI = [
	['campaign', 'create', 'campaign/create', { segment_id: 'segment_id' }],
	['customField', 'create', 'fields/create', { label: 'label', field_type: 'field_type', scope: 'scope', key: 'key', fieldOptions: 'options' }],
	['customField', 'getAll', 'fields/list', { scopeFilter: 'scope' }],
	['customField', 'update', 'fields/update', { field_id: 'field_id', labelEdit: 'label', sort_order: 'sort_order' }],
	['customField', 'delete', 'fields/delete', { field_id: 'field_id' }],
	['segment', 'create', 'segments/create', { name: 'name', filters: 'filters' }],
	['segment', 'get', 'segments/get', { segment_id: 'segment_id' }],
	['segment', 'getAll', 'segments/list', {}],
	['segment', 'getContacts', 'segments/contacts', { filters: 'filters', limit: 'limit' }],
	['segment', 'update', 'segments/update', { segment_id: 'segment_id', nameEdit: 'name', filters: 'filters' }],
	['segment', 'delete', 'segments/delete', { segment_id: 'segment_id' }],
	['panelName', 'get', 'account/getLabels', {}],
	['panelName', 'set', 'account/setLabels', { labels: 'labels' }],
	['nucleo', 'create', 'nucleo/create', { name: 'name', shared_memory: 'shared_memory' }],
	['nucleo', 'getAll', 'nucleo/list', {}],
	['nucleo', 'update', 'nucleo/update', { nucleo_id: 'nucleo_id' }],
	['nucleo', 'delete', 'nucleo/delete', { nucleo_id: 'nucleo_id' }],
	['nucleo', 'addAgent', 'nucleo/setAgent', { nucleo_id: 'nucleo_id', agent_id: 'agent_id' }],
	['nucleo', 'removeAgent', 'nucleo/setAgent', { agent_id: 'agent_id' }],
	['nucleo', 'setMemory', 'nucleo/setMemory', { nucleo_id: 'nucleo_id', agent_id: 'agent_id' }],
	['nucleo', 'ownMemory', 'nucleo/setMemory', { agent_id: 'agent_id' }],
];

for (const [recurso, valor, caminho, campos] of rotasDoLoteI) {
	test(`${recurso} ${valor} calls POST ${caminho} with the API fields`, () => {
		const op = operacao(recurso, valor);
		assert.ok(op, `operation ${valor} missing`);
		assert.equal(op.routing.request.method, 'POST');
		assert.ok(op.routing.request.url.includes(`"/${caminho}/"`), op.routing.request.url);
		for (const [nome, propriedade] of Object.entries(campos)) {
			assert.equal(campo(nome, recurso, valor)?.routing?.send?.property, propriedade, `${nome} -> ${propriedade}`);
		}
	});
}

test('removing an agent from a nucleo or from its memory sends nucleo_id null', async () => {
	for (const valor of ['removeAgent', 'ownMemory']) {
		const op = operacao('nucleo', valor);
		const [semNucleo] = op.routing.send.preSend;
		const pedido = await semNucleo.call({}, { body: { agent_id: 'a1' } });
		assert.deepEqual(pedido.body, { agent_id: 'a1', nucleo_id: null }, valor);
	}
});

test('optional fields left empty are not sent', () => {
	const vazioVira = campo('segment_id', 'campaign', 'create').routing.send.value;
	assert.match(vazioVira, /undefined/);
});

test('the nucleo dropdowns list from the API', () => {
	const lista = (nome, recurso) => props.find((p) => p.name === nome && p.displayOptions?.show?.resource?.includes(recurso)).typeOptions.loadOptions.routing.request.url;
	assert.ok(lista('nucleo_id', 'nucleo').includes('/nucleo/list/'));
	assert.ok(lista('segment_id', 'segment').includes('/segments/list/'));
	assert.ok(lista('field_id', 'customField').includes('/fields/list/'));
});

test('contact create and update send the custom fields as an object', () => {
	for (const nome of ['contactFields', 'contactUpdate']) {
		const f = props.find((p) => p.name === nome).options.find((o) => o.name === 'custom_fields');
		assert.equal(f.routing.send.property, 'custom_fields', nome);
		assert.match(f.routing.send.value, /JSON\.parse/, nome);
	}
});

// n8n review (2026-12-08): list operations page for the user, and optional fields live in collections.
const listasComPaginas = [
	['message', 'getAll'], ['workflow', 'getExecutions'], ['product', 'getAll'], ['contact', 'getAll'],
	['chat', 'getAll'], ['form', 'responses'], ['deal', 'getAll'], ['campaign', 'getAll'],
	['task', 'getAll'], ['appointment', 'getAll'],
];
for (const [recurso, op] of listasComPaginas) {
	test(`${recurso} ${op} has Return All and a Limit that shows only while Return All is off`, () => {
		const todos = campo('returnAll', recurso, op);
		const limite = campo('limit', recurso, op);
		assert.ok(todos, 'no Return All');
		assert.equal(todos.description, 'Whether to return all results or only up to a given limit');
		assert.ok(limite, 'no Limit');
		assert.deepEqual(limite.displayOptions.show.returnAll, [false]);
		assert.equal(limite.routing.send.property, 'limit');
		// no Offset or next_offset field is left for the person to fill in
		assert.equal(campo('offset', recurso, op), undefined);
	});
}

test('Return All follows the pages inside the node for every paged list', () => {
	for (const [recurso, op] of listasComPaginas.filter(([r]) => r !== 'campaign')) {
		const todos = campo('returnAll', recurso, op);
		assert.equal(todos.routing.send.paginate, '={{ $value }}');
		assert.equal(typeof todos.routing.operations.pagination, 'function');
	}
});

test('CSAT Get Many gives one item per answer and Get Summary keeps the average and distribution', () => {
	const raiz = (op) => op.routing.output.postReceive.find((a) => a?.type === 'rootProperty')?.properties.property;
	assert.equal(raiz(operacao('csat', 'getAll')), 'responses');
	const resumo = operacao('csat', 'summary');
	assert.ok(resumo.routing.request.url.includes('"/csat/list/"'));
	assert.equal(raiz(resumo), 'summary');
	assert.deepEqual(props.find((p) => p.name === 'csatFilters').displayOptions.show.operation, ['getAll', 'summary']);
	assert.equal(campo('returnAll', 'csat', 'summary'), undefined);
});

// n8n review (2026-12-09): the lists that had a fixed cap page by offset since ZAPZ API v2 of 2026-12-09. The Limit maximum
// is what the API gives per request, and the list is split into items so Return All can count each page.
const listasComTeto = [
	['adSpend', 'getAll', 'spend', 500], ['cadence', 'getAll', 'cadences', 200], ['form', 'list', 'formularios', 100],
	['link', 'getAll', 'links', 200], ['media', 'getAll', 'files', 200], ['note', 'getAll', 'notes', 200],
	['pixCharge', 'getAll', 'charges', 50], ['template', 'list', null, 100], ['notification', 'getAll', 'notifications', 200],
	['csat', 'getAll', 'responses', 200], ['integration', 'activity', 'activity', 100], ['contact', 'getSuggestions', 'suggestions', 200],
	['segment', 'getContacts', 'contacts', 5000],
];
for (const [recurso, op, raiz, maximo] of listasComTeto) {
	test(`${recurso} ${op} has Return All that follows the pages and a Limit up to ${maximo}`, () => {
		const todos = campo('returnAll', recurso, op);
		const limite = campo('limit', recurso, op);
		assert.ok(todos, 'no Return All');
		assert.equal(todos.routing.send.paginate, '={{ $value }}');
		assert.equal(typeof todos.routing.operations.pagination, 'function');
		assert.ok(limite, 'no Limit');
		assert.deepEqual(limite.displayOptions.show.returnAll, [false]);
		assert.equal(limite.typeOptions.maxValue, maximo);
		assert.equal(limite.routing.send.property, 'limit');
		assert.equal(limite.routing.send.type, recurso === 'template' ? 'query' : 'body');
		// a single Limit per operation: no other field sends limit next to it
		assert.equal(props.filter((p) => p.name === 'limit' && p.displayOptions?.show?.resource?.includes(recurso) && p.displayOptions.show.operation?.includes(op)).length, 1);
		assert.equal(campo('offset', recurso, op), undefined);
		const saida = operacao(recurso, op).routing.output?.postReceive?.find((a) => a?.type === 'rootProperty');
		assert.equal(saida?.properties.property ?? null, raiz);
	});
}

test('Pix charges page 50 at a time, so Return All does not stop after the first page', async () => {
	const paginador = campo('returnAll', 'pixCharge', 'getAll').routing.operations.pagination;
	const pedidos = [];
	const contexto = { async makeRoutingRequest(o) { const { limit, offset } = o.options.body; pedidos.push(limit); return Array.from({ length: Math.max(Math.min(limit, 50, 120 - offset), 0) }, (_, i) => ({ json: { id: offset + i } })); } };
	const todos = await paginador.call(contexto, { options: { method: 'POST', body: {} } });
	assert.equal(todos.length, 120);
	assert.ok(pedidos.every((l) => l === 50));
});

test('Send Template keeps Language and Components out of the top level', () => {
	assert.equal(campo('language', 'message', 'sendTemplate'), undefined);
	assert.equal(campo('components', 'message', 'sendTemplate'), undefined);
	const opcoes = props.find((p) => p.name === 'templateOptions');
	assert.equal(opcoes.type, 'collection');
	assert.deepEqual(opcoes.options.map((o) => o.routing.send.property).sort(), ['components', 'language']);
	const presenca = props.find((p) => p.name === 'presenceOptions');
	assert.deepEqual(presenca.options.map((o) => o.routing.send.property), ['delay']);
	assert.equal(campo('delay', 'chat', 'sendPresence'), undefined);
});

// n8n review (2026-12-09): these routes always return the whole list and take no limit (proof in CHANGELOG 0.13.0), so
// Return All sends nothing and Limit cuts the list in the node, after it is split into items.
const listasInteiras = [
	['agent', 'getAll', 'agents'], ['nucleo', 'getAll', 'nucleos'], ['connection', 'getAll', null], ['customField', 'getAll', 'fields'],
	['group', 'getAll', null], ['integration', 'getAll', 'integrations'], ['knowledgeBase', 'getAll', 'bases'], ['label', 'list', null],
	['macro', 'getAll', 'macros'], ['quickReply', 'getAll', 'quick_replies'], ['segment', 'getAll', 'segments'], ['workflow', 'getAll', 'workflows'],
];
for (const [recurso, op, raiz] of listasInteiras) {
	test(`${recurso} ${op} has Return All and a Limit that cuts the whole list in the node`, () => {
		const todos = campo('returnAll', recurso, op);
		const limite = campo('limit', recurso, op);
		assert.ok(todos, 'no Return All');
		assert.equal(todos.routing, undefined, 'Return All must not page or send anything');
		assert.ok(limite, 'no Limit');
		assert.deepEqual(limite.displayOptions.show.returnAll, [false]);
		assert.equal(limite.description, 'Max number of results to return');
		assert.equal(limite.typeOptions.minValue, 1);
		assert.deepEqual(limite.routing, { output: { maxResults: '={{ $value }}' } }, 'Limit must not be sent to the API');
		// the cut only works on items: the list must already be split by the operation (rootProperty) or come as an array
		const saida = operacao(recurso, op).routing.output?.postReceive?.find((a) => a?.type === 'rootProperty');
		assert.equal(saida?.properties.property ?? null, raiz);
	});
}

test('every Get Many of the n8n review has Return All, except the capped routes without paging', () => {
	// 0.14.0: no exception left, every Get Many (and the other list operations) has Return All
	for (const p of props.filter((x) => x.name === 'operation')) {
		const recurso = p.displayOptions.show.resource[0];
		for (const o of p.options.filter((x) => x.name === 'Get Many')) {
			assert.ok(campo('returnAll', recurso, o.value), `${recurso} ${o.value} has no Return All`);
		}
	}
	for (const [recurso, op] of [['integration', 'activity'], ['contact', 'getSuggestions'], ['segment', 'getContacts']]) {
		assert.ok(campo('returnAll', recurso, op), `${recurso} ${op} has no Return All`);
	}
});

test('Send Verification Code keeps Language in Options, still sent as language', () => {
	assert.equal(campo('otpLanguage', 'message', 'sendOtp'), undefined);
	const opcoes = props.find((p) => p.name === 'otpOptions');
	assert.equal(opcoes.type, 'collection');
	assert.deepEqual(opcoes.displayOptions.show, { resource: ['message'], operation: ['sendOtp'] });
	assert.deepEqual(opcoes.options.map((o) => [o.name, o.default, o.routing.send.property]), [['otpLanguage', 'pt_BR', 'language']]);
});

test('Training Get Summary has no Limit: its list size is its own filter, still sent as limit', () => {
	const filtros = campo('trainingFilters', 'training', 'summary');
	assert.equal(filtros.options.find((o) => o.name === 'limit'), undefined);
	const porLista = filtros.options.find((o) => o.name === 'perList');
	assert.equal(porLista.routing.send.property, 'limit');
	assert.equal(porLista.typeOptions.maxValue, 100);
});

test('Segment Filters (JSON) explains every API key and value in English', () => {
	const chaves = ['etiquetas', 'temperaturas', 'origens', 'cidade', 'tipo', 'instance_id', 'campos', 'conversou_dias', 'sem_conversa_dias', 'etapas'];
	for (const op of ['create', 'update', 'getContacts']) {
		const texto = campo('filters', 'segment', op).description;
		for (const chave of chaves) assert.match(texto, new RegExp(`${chave} \\(`), `${op}: ${chave} without meaning`);
		for (const par of ['frio = cold', 'morno = warm', 'quente = hot', 'igual = equals', 'contem = contains', 'preenchido = is filled', 'vazio = is empty']) {
			assert.ok(texto.includes(par), `${op}: ${par}`);
		}
	}
});

test('package description is in English', () => {
	const pacote = require('../package.json');
	assert.equal(pacote.version, '0.14.0');
	assert.doesNotMatch(pacote.description, /[ãçõé]|Nodes do|para o/);
});

test('placeholders are in English', () => {
	const texto = JSON.stringify(props);
	assert.ok(!texto.includes('"Abrir"') && !texto.includes('Retorno'));
});

test('Catálogo envia os campos de produto nas duas operações, inclusive estoque zero', () => {
	for (const name of ['productFields', 'productUpdateFields']) {
		const options = props.find((p) => p.name === name).options;
		const field = (key) => options.find((o) => o.name === key);
		for (const key of ['sku', 'stock_quantity', 'purchase_url', 'custom_fields']) {
			assert.equal(field(key)?.routing.send.property, key);
			assert.equal(field(key).routing.send.type, 'body');
		}
		assert.equal(field('stock_quantity').typeOptions.minValue, 0);
		assert.equal(field('stock_quantity').typeOptions.maxValue, 1000000000);
		assert.equal(field('stock_quantity').typeOptions.numberPrecision, 0);
		assert.equal(field('custom_fields').type, 'json');
		assert.match(field('custom_fields').routing.send.value, /JSON.parse/);
	}
});

test('Campos personalizados permitem criar e filtrar por produto e o nome da aba é documentado', () => {
	const param = (name, resource) => props.find((p) => p.name === name && p.displayOptions?.show?.resource?.includes(resource));
	for (const key of ['scope', 'scopeFilter']) {
		assert.deepEqual(param(key, 'customField').options.map((o) => o.value).sort(), [...(key === 'scopeFilter' ? [''] : []), 'contact', 'deal', 'product']);
	}
	assert.match(param('labels', 'panelName').description, /aba\.produtos/);
});
