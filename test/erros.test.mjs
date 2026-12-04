// Bug of 2026-12-04 (real n8n 3.4.3 run): on a 409 or 404 the node showed n8n's generic text
// ("Your request is invalid...", "The resource you are requesting could not be found") instead of the
// ZAPZ API explanation, so a person or an AI agent using the node could not tell why it failed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { Zapz } = require('../dist/nodes/Zapz/Zapz.node.js');
const descricao = new Zapz().description;
const operacoes = descricao.properties
	.filter((p) => p.name === 'operation')
	.flatMap((p) => p.options.map((o) => ({ recurso: p.displayOptions.show.resource[0], ...o })));
const contexto = { getNode: () => ({ name: 'ZAPZ', type: 'zapz', typeVersion: 1, parameters: {} }) };

test('the node receives error responses instead of letting n8n replace the message', () => {
	assert.equal(descricao.requestDefaults.ignoreHttpStatusErrors, true);
});

test('every operation turns an API error into an error with the API message', async () => {
	for (const op of operacoes) {
		const primeiro = op.routing?.output?.postReceive?.[0];
		assert.equal(typeof primeiro, 'function', `${op.recurso}/${op.value} has no API error check`);
		await assert.rejects(
			primeiro.call(contexto, [{ json: { error: 'Deleting messages is not supported on the official API', code: 'nao_suportado' } }], { statusCode: 409, body: {}, headers: {} }),
			(e) => e.message.includes('Deleting messages is not supported on the official API'),
			`${op.recurso}/${op.value}`,
		);
	}
});

test('a successful response passes through untouched, including lists split into items', async () => {
	const primeiro = operacoes[0].routing.output.postReceive[0];
	const itens = [{ json: { name: 'a' } }, { json: { name: 'b' } }];
	assert.deepEqual(await primeiro.call(contexto, itens, { statusCode: 200, body: [], headers: {} }), itens);
});

test('an error response without a message still fails, with the status code', async () => {
	const primeiro = operacoes[0].routing.output.postReceive[0];
	await assert.rejects(primeiro.call(contexto, [{ json: {} }], { statusCode: 500, body: {}, headers: {} }), /500/);
});

// Regression caught by the real n8n 3.4.3 run (2026-12-04): with a postReceive, n8n no longer splits a list response into
// items; it hands the whole list as one item. Get Many Messages and Templates came back as a single item.
test('a list response is split into one item per entry, as n8n does without postReceive', async () => {
	const primeiro = operacoes[0].routing.output.postReceive[0];
	const lista = [{ name: 'a' }, { name: 'b' }];
	assert.deepEqual(await primeiro.call(contexto, [{ json: lista }], { statusCode: 200, body: lista, headers: {} }), [
		{ json: { name: 'a' } },
		{ json: { name: 'b' } },
	]);
});
