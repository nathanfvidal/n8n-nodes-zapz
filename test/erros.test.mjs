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

// Plan 024, phase 8 (2026-12-11): a key of a QR Code (unofficial) connection refuses what exists only on the official
// Meta API with 403 and code so_api_oficial. The node shows it in plain Portuguese, with what to do, and never carries the
// name of the server behind the QR Code connection, neither in the message nor in the raw body kept with the error.
// The names are built in pieces so they never appear as text in this public repository.
const NOMES = [['uaza', 'pi'].join(''), ['evolu', 'tion'].join('')];
const NOME_DO_SERVIDOR = new RegExp(NOMES.join('|'), 'i');
const recusaQr = {
	error: 'Enviar modelo (template) só existe na API oficial. Esta conexão é por QR Code.',
	code: 'so_api_oficial',
	provider: NOMES[1],
};

test('so_api_oficial: every operation shows a clear Portuguese message with what to do', async () => {
	for (const op of operacoes) {
		const primeiro = op.routing.output.postReceive[0];
		await assert.rejects(
			primeiro.call(contexto, [{ json: { ...recusaQr } }], { statusCode: 403, body: {}, headers: {} }),
			(e) => {
				assert.match(e.message, /só existe na API oficial/);
				assert.match(e.message, /chave de API/);
				assert.match(e.message, /conexão por QR Code/);
				assert.match(e.message, /so_api_oficial/);
				return true;
			},
			`${op.recurso}/${op.value}`,
		);
	}
});

test('so_api_oficial: the raw body does not travel with the error', async () => {
	const primeiro = operacoes[0].routing.output.postReceive[0];
	const bruto = { ...recusaQr, detalhe: 'segredo-interno', instance: 'zapz-abc' };
	const erro = await primeiro.call(contexto, [{ json: bruto }], { statusCode: 403, body: {}, headers: {} }).catch((e) => e);
	const tudo = JSON.stringify({ m: erro.message, d: erro.description, r: erro.errorResponse });
	assert.doesNotMatch(tudo, /segredo-interno|zapz-abc/);
	assert.deepEqual(erro.errorResponse, { code: 'so_api_oficial' });
});

test('so_api_oficial: without the API explanation the node still says it in Portuguese', async () => {
	const primeiro = operacoes[0].routing.output.postReceive[0];
	await assert.rejects(
		primeiro.call(contexto, [{ json: { code: 'so_api_oficial' } }], { statusCode: 403, body: {}, headers: {} }),
		/só existe na API oficial da Meta.*chave de API/s,
	);
});

test('no error carries the name of the server behind a QR Code connection', async () => {
	const primeiro = operacoes[0].routing.output.postReceive[0];
	for (const corpo of [
		recusaQr,
		{ error: `O transporte ${NOMES[0]} não suporta mensagem interativa do tipo flow.`, code: 'nao_suportado', provider: NOMES[0] },
		{ error: 'nao_suportado', provider: NOMES[1] },
	]) {
		const status = corpo.code === 'so_api_oficial' ? 403 : 409;
		const erro = await primeiro.call(contexto, [{ json: { ...corpo } }], { statusCode: status, body: {}, headers: {} }).catch((e) => e);
		assert.doesNotMatch(JSON.stringify({ m: erro.message, d: erro.description, r: erro.errorResponse }), NOME_DO_SERVIDOR);
	}
});

test('a 403 from another cause keeps the API message', async () => {
	const primeiro = operacoes[0].routing.output.postReceive[0];
	await assert.rejects(
		primeiro.call(contexto, [{ json: { error: 'Sem permissão para esta rota', code: 'escopo_da_chave' } }], { statusCode: 403, body: {}, headers: {} }),
		(e) => e.message === 'Sem permissão para esta rota (escopo_da_chave)',
	);
});
