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
