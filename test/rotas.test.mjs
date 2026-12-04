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
	assert.equal(corpo('formMessage', 'form'), 'mensagem');
	assert.equal(corpo('number', 'form'), 'number');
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
	['message', 'getAll', 'POST', 'chat/findMessages', { number: 'number', limit: 'limit', offset: 'offset' }],
	['message', 'getMedia', 'POST', 'chat/getBase64FromMediaMessage', { messageId: 'message.key.id' }],
	['chat', 'sendPresence', 'POST', 'chat/sendPresence', { number: 'number', presence: 'presence', delay: 'delay' }],
	['form', 'list', 'GET', 'forms/list', {}],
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
