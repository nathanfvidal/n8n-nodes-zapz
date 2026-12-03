import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { assinaturaValida } from '../nodes/ZapzTrigger/assinatura.ts';

// Mesmo cálculo do exemplo "Segurança e entrega" da documentação do ZAPZ (usezapz.com/docs, webhooks):
// HMAC SHA-256 de `Webhook-Id.Webhook-Timestamp.corpo`, com o token whs_ do webhook, prefixo sha256=.
const SEGREDO = 'whs_' + 'ab'.repeat(24);
const ID = 'msg_2f6c1a';
const AGORA = 1_796_000_000;
const TS = String(AGORA - 10);
const CORPO = '{"event":"message_received","data":{"text":"oi"}}';
const assinar = (segredo, id, ts, corpo) =>
	'sha256=' + createHmac('sha256', segredo).update(`${id}.${ts}.${corpo}`).digest('hex');
const CABECALHO = assinar(SEGREDO, ID, TS, CORPO);

test('aviso assinado pelo ZAPZ dentro do prazo passa', () => {
	assert.equal(assinaturaValida(SEGREDO, ID, TS, CORPO, CABECALHO, AGORA), true);
});

test('corpo trocado é recusado', () => {
	assert.equal(assinaturaValida(SEGREDO, ID, TS, CORPO.replace('oi', 'tchau'), CABECALHO, AGORA), false);
});

test('segredo trocado é recusado', () => {
	assert.equal(assinaturaValida('whs_' + 'cd'.repeat(24), ID, TS, CORPO, CABECALHO, AGORA), false);
});

test('cabeçalho ausente, id ausente ou timestamp ausente é recusado', () => {
	assert.equal(assinaturaValida(SEGREDO, ID, TS, CORPO, '', AGORA), false);
	assert.equal(assinaturaValida(SEGREDO, '', TS, CORPO, CABECALHO, AGORA), false);
	assert.equal(assinaturaValida(SEGREDO, ID, '', CORPO, CABECALHO, AGORA), false);
});

test('timestamp de 301 s atrás ou à frente é recusado; 300 s passa', () => {
	for (const delta of [301, -301]) {
		const ts = String(AGORA - delta);
		assert.equal(assinaturaValida(SEGREDO, ID, ts, CORPO, assinar(SEGREDO, ID, ts, CORPO), AGORA), false);
	}
	const ts = String(AGORA - 300);
	assert.equal(assinaturaValida(SEGREDO, ID, ts, CORPO, assinar(SEGREDO, ID, ts, CORPO), AGORA), true);
});

test('cabeçalho sem o prefixo sha256= ou de outro tamanho é recusado', () => {
	assert.equal(assinaturaValida(SEGREDO, ID, TS, CORPO, CABECALHO.slice('sha256='.length), AGORA), false);
	assert.equal(assinaturaValida(SEGREDO, ID, TS, CORPO, CABECALHO + '00', AGORA), false);
});

test('segredo vazio é recusado', () => {
	assert.equal(assinaturaValida('', ID, TS, CORPO, assinar('', ID, TS, CORPO), AGORA), false);
});
