import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { createRequire } from 'node:module';

// Roda sobre o código compilado (npm run build antes): o gatilho recusa com 401 o aviso sem a assinatura do ZAPZ
// e não dispara o workflow; com a assinatura certa, devolve o corpo como item.
const require = createRequire(import.meta.url);
const { ZapzTrigger } = require('../dist/nodes/ZapzTrigger/ZapzTrigger.node.js');

const SEGREDO = 'whs_' + 'ef'.repeat(24);
const CORPO = '{"event":"message_received","instance_name":"loja","data":{"text":"oi"},"timestamp":"2026-12-03T21:00:00Z"}';

function contexto(cabecalhos, segredo = SEGREDO) {
	const resposta = { status: null, corpo: null };
	const ctx = {
		getWorkflowStaticData: () => ({ webhookId: 'wh-1', segredo }),
		getRequestObject: () => ({ rawBody: Buffer.from(CORPO) }),
		getHeaderData: () => cabecalhos,
		getBodyData: () => JSON.parse(CORPO),
		getResponseObject: () => ({
			status(s) { resposta.status = s; return this; },
			json(c) { resposta.corpo = c; return this; },
		}),
		helpers: { returnJsonArray: (d) => [{ json: d }] },
	};
	return { ctx, resposta };
}

function assinados(segundosAtras = 0, segredo = SEGREDO) {
	const id = 'evt-1';
	const ts = String(Math.floor(Date.now() / 1000) - segundosAtras);
	const assinatura = 'sha256=' + createHmac('sha256', segredo).update(`${id}.${ts}.${CORPO}`).digest('hex');
	return { 'webhook-id': id, 'webhook-timestamp': ts, 'x-zapz-signature': assinatura };
}

const gatilho = new ZapzTrigger();

test('aviso assinado pelo ZAPZ vira item do workflow', async () => {
	const { ctx, resposta } = contexto(assinados());
	const r = await gatilho.webhook.call(ctx);
	assert.equal(resposta.status, null);
	assert.deepEqual(r.workflowData, [[{ json: JSON.parse(CORPO) }]]);
});

test('aviso forjado com outro segredo recebe 401 e não dispara', async () => {
	const { ctx, resposta } = contexto(assinados(0, 'whs_' + '00'.repeat(24)));
	const r = await gatilho.webhook.call(ctx);
	assert.equal(resposta.status, 401);
	assert.equal(r.workflowData, undefined);
	assert.equal(r.noWebhookResponse, true);
});

test('aviso sem cabeçalhos recebe 401', async () => {
	const { ctx, resposta } = contexto({});
	const r = await gatilho.webhook.call(ctx);
	assert.equal(resposta.status, 401);
	assert.equal(r.workflowData, undefined);
});

test('aviso de 6 minutos atrás recebe 401', async () => {
	const { ctx, resposta } = contexto(assinados(360));
	await gatilho.webhook.call(ctx);
	assert.equal(resposta.status, 401);
});

test('gatilho sem segredo guardado recusa tudo', async () => {
	const { ctx, resposta } = contexto(assinados(), '');
	await gatilho.webhook.call(ctx);
	assert.equal(resposta.status, 401);
});
