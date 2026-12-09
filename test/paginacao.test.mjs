// The paginators of Return All, run against a fake ZAPZ API that answers like the real one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { paginarPorOffset, paginarPorOffsetDe, paginarPorData, POR_PAGINA } = require('../dist/nodes/Zapz/paginacao.js');

const itens = (n, de = 0) => Array.from({ length: n }, (_, i) => ({ json: { id: de + i, respondido_em: `2026-12-08T10:00:${String(59 - ((de + i) % 60)).padStart(2, '0')}Z` } }));

// A server with `total` rows: answers limit/offset like contacts/list, deals/list and the others.
const servidor = (total) => {
	const chamadas = [];
	return {
		chamadas,
		contexto: {
			async makeRoutingRequest(opcoes) {
				const { limit, offset } = opcoes.options.body;
				chamadas.push({ limit, offset });
				return itens(Math.max(Math.min(limit, total - offset), 0), offset);
			},
		},
	};
};

test('Return All asks 100 at a time and joins every page', async () => {
	const { chamadas, contexto } = servidor(250);
	const todos = await paginarPorOffset.call(contexto, { options: { body: { busca: 'ana' } } });
	assert.equal(todos.length, 250);
	assert.deepEqual(chamadas, [{ limit: 100, offset: 0 }, { limit: 100, offset: 100 }, { limit: 100, offset: 200 }]);
	assert.deepEqual(todos.map((t) => t.json.id), Array.from({ length: 250 }, (_, i) => i));
});

test('Return All keeps the filters the person set', async () => {
	let corpo;
	const contexto = { async makeRoutingRequest(o) { corpo = { ...o.options.body }; return []; } };
	await paginarPorOffset.call(contexto, { options: { body: { busca: 'ana', status: 'aberto' } } });
	assert.equal(corpo.busca, 'ana');
	assert.equal(corpo.status, 'aberto');
});

test('an exact multiple of the page size ends on the empty page, not before and not forever', async () => {
	const { chamadas, contexto } = servidor(200);
	const todos = await paginarPorOffset.call(contexto, { options: { body: {} } });
	assert.equal(todos.length, 200);
	assert.equal(chamadas.length, 3);
});

test('an empty list and a short page stop at once', async () => {
	assert.equal((await paginarPorOffset.call(servidor(0).contexto, { options: {} })).length, 0);
	const um = servidor(99);
	assert.equal((await paginarPorOffset.call(um.contexto, { options: { body: {} } })).length, 99);
	assert.equal(um.chamadas.length, 1);
});

test('form responses page by the date of the oldest response received', async () => {
	const pedidos = [];
	const paginas = [itens(POR_PAGINA, 0), itens(POR_PAGINA, 100), itens(30, 200)];
	const contexto = { async makeRoutingRequest(o) { pedidos.push({ ...o.options.body }); return paginas.shift(); } };
	const todos = await paginarPorData.call(contexto, { options: { body: { formulario_id: 'f' } } });
	assert.equal(todos.length, 230);
	assert.equal(pedidos.length, 3);
	assert.equal(pedidos[0].before, undefined);
	assert.equal(pedidos[1].before, itens(POR_PAGINA, 0)[POR_PAGINA - 1].json.respondido_em);
	assert.equal(pedidos[2].formulario_id, 'f');
	assert.equal(pedidos[2].limit, 100);
});

test('an API error stops Return All with the explanation instead of looping', async () => {
	const contexto = { async makeRoutingRequest() { throw new Error('ZAPZ API returned HTTP 403'); } };
	await assert.rejects(() => paginarPorOffset.call(contexto, { options: { body: {} } }), /403/);
});

// 0.14.0: a route that gives at most 50 per request (pix/list) looked finished after one page with pages of 100.
const servidorComTeto = (total, teto) => {
	const chamadas = [];
	return {
		chamadas,
		contexto: {
			async makeRoutingRequest(opcoes) {
				const { limit, offset } = opcoes.options.method === 'GET' ? opcoes.options.qs : opcoes.options.body;
				chamadas.push({ limit, offset });
				return itens(Math.max(Math.min(limit, teto, total - offset), 0), offset);
			},
		},
	};
};

test('pages of 100 against a route capped at 50 stop after the first page (why the page size is per route)', async () => {
	const { contexto } = servidorComTeto(120, 50);
	assert.equal((await paginarPorOffset.call(contexto, { options: { method: 'POST', body: {} } })).length, 50);
});

test('pages of 50 read every row of a route capped at 50, without repeating or skipping', async () => {
	const { chamadas, contexto } = servidorComTeto(120, 50);
	const todos = await paginarPorOffsetDe(50).call(contexto, { options: { method: 'POST', body: { number: '5511' } } });
	assert.deepEqual(todos.map((t) => t.json.id), Array.from({ length: 120 }, (_, i) => i));
	assert.deepEqual(chamadas, [{ limit: 50, offset: 0 }, { limit: 50, offset: 50 }, { limit: 50, offset: 100 }]);
});

test('a GET route gets limit and offset in the query string and keeps its query', async () => {
	const { chamadas, contexto } = servidorComTeto(130, 100);
	const pedido = { options: { method: 'GET', qs: { outro: 'x' } } };
	const todos = await paginarPorOffset.call(contexto, pedido);
	assert.equal(todos.length, 130);
	assert.deepEqual(chamadas, [{ limit: 100, offset: 0 }, { limit: 100, offset: 100 }]);
	assert.equal(pedido.options.qs.outro, 'x');
	assert.equal(pedido.options.body, undefined);
});
