import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

// Exemplo examples/external-agent-ai-agent.json (agente externo do ZAPZ, plano 025): confere a ligação dos nós e roda
// o código dos dois nós Code como o n8n roda (this.helpers, $input, require), contra um POST assinado do mesmo jeito
// que o ZAPZ assina (supabase/functions/_shared/webhook-tentativas.ts, cabecalhosDaEntrega).

const require = createRequire(import.meta.url);
const fluxo = JSON.parse(readFileSync(new URL('../examples/external-agent-ai-agent.json', import.meta.url), 'utf8'));
const no = (nome) => fluxo.nodes.find((n) => n.name === nome);
const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor;

const SEGREDO = 'zx_ext_' + 'Q1w2E3r4'.repeat(5);
const ID = '0b5f8c1e-6d2a-4f3b-9c7e-1a2b3c4d5e6f';
const CORPO = JSON.stringify({
	evento: 'mensagem_recebida', versao: 1, conversation_id: '7d0c5f3e-2b1a-4c8e-9f10-6a2b3c4d5e6f',
	mensagem: { texto: 'Oi, vocês abrem sábado?', tipo: 'texto', midia: null },
	contato: { nome: 'Marina Rocha' }, etiquetas: [], historico: [], equipe: { dentro_do_horario: true, operadores_ativos: 2 },
});

/** Mesmos cabeçalhos que o ZAPZ manda: Webhook-Id, Webhook-Timestamp e X-Zapz-Signature (n8n entrega em minúsculas). */
function cabecalhos(segredo, corpo, id, agora = new Date()) {
	const ts = String(Math.floor(agora.getTime() / 1000));
	const assinatura = 'sha256=' + createHmac('sha256', segredo).update(`${id}.${ts}.${corpo}`).digest('hex');
	return { 'webhook-id': id, 'webhook-timestamp': ts, 'x-zapz-signature': assinatura, 'content-type': 'application/json' };
}

/** Roda o jsCode de um nó Code com um item de entrada, como o modo "Run Once for All Items". */
async function rodarCode(nome, item, { segredo } = {}) {
	let codigo = no(nome).parameters.jsCode;
	if (segredo !== undefined) codigo = codigo.replace("'zx_ext_paste_your_key_here'", JSON.stringify(segredo));
	const contexto = {
		helpers: {
			getBinaryDataBuffer: async (indice, propriedade) => {
				assert.equal(indice, 0);
				return Buffer.from(item.binary[propriedade].data, 'base64');
			},
		},
	};
	const $input = { first: () => item, all: () => [item] };
	return new AsyncFunction('$input', 'require', 'Buffer', codigo).call(contexto, $input, require, Buffer);
}

/** Item que o Webhook com Raw Body entrega: headers e body no json, corpo cru em binary.data (base64). */
const itemDoWebhook = (h, corpoCru) => ({
	json: { headers: h, body: JSON.parse(corpoCru) },
	binary: { data: { data: Buffer.from(corpoCru, 'utf8').toString('base64'), mimeType: 'application/json' } },
});

test('o fluxo liga Webhook (POST, Raw Body, resposta pelo nó), assinatura, If, AI Agent e Respond to Webhook', () => {
	const webhook = no('ZAPZ Webhook');
	assert.equal(webhook.type, 'n8n-nodes-base.webhook');
	assert.equal(webhook.parameters.httpMethod, 'POST');
	assert.equal(webhook.parameters.responseMode, 'responseNode');
	assert.equal(webhook.parameters.options.rawBody, true);
	assert.equal(no('AI Agent').type, '@n8n/n8n-nodes-langchain.agent');
	assert.equal(no('Reply to ZAPZ').type, 'n8n-nodes-base.respondToWebhook');
	assert.equal(no('Reject (401)').parameters.options.responseCode, 401);

	const c = fluxo.connections;
	const destino = (de, saida = 0, tipo = 'main') => c[de][tipo][saida].map((x) => x.node);
	assert.deepEqual(destino('ZAPZ Webhook'), ['Verify signature']);
	assert.deepEqual(destino('Verify signature'), ['Signature valid?']);
	assert.deepEqual(destino('Signature valid?', 0), ['AI Agent']);
	assert.deepEqual(destino('Signature valid?', 1), ['Reject (401)']);
	assert.deepEqual(destino('OpenAI Chat Model', 0, 'ai_languageModel'), ['AI Agent']);
	assert.deepEqual(destino('AI Agent'), ['Build reply']);
	assert.deepEqual(destino('Build reply'), ['Reply to ZAPZ']);
});

test('o exemplo fica em inglês (sem acento), sem chave de verdade e sem credencial', () => {
	const texto = readFileSync(new URL('../examples/external-agent-ai-agent.json', import.meta.url), 'utf8');
	assert.ok(!/[À-ÿ]/.test(texto));
	assert.ok(!/zx_ext_[A-Za-z0-9_-]{30,}/.test(texto)); // chave real tem 43 caracteres depois do prefixo
	assert.ok(fluxo.nodes.every((n) => !n.credentials));
});

test('Verify signature aceita o POST assinado pelo ZAPZ e devolve o corpo', async () => {
	const [saida] = await rodarCode('Verify signature', itemDoWebhook(cabecalhos(SEGREDO, CORPO, ID), CORPO), { segredo: SEGREDO });
	assert.equal(saida.json.valid, true);
	assert.equal(saida.json.body.mensagem.texto, 'Oi, vocês abrem sábado?');
});

test('Verify signature recusa corpo trocado, chave trocada, hora velha, id trocado e chave não preenchida', async () => {
	const h = cabecalhos(SEGREDO, CORPO, ID);
	const trocado = CORPO.replace('sábado', 'domingo');
	const casos = [
		[itemDoWebhook(h, trocado), SEGREDO],
		[itemDoWebhook(h, CORPO), 'zx_ext_outra_chave'],
		[itemDoWebhook(cabecalhos(SEGREDO, CORPO, ID, new Date(Date.now() - 301_000)), CORPO), SEGREDO],
		[itemDoWebhook({ ...h, 'webhook-id': 'outro' }, CORPO), SEGREDO],
		[itemDoWebhook(h, CORPO), undefined],
	];
	for (const [item, segredo] of casos) {
		const [saida] = await rodarCode('Verify signature', item, { segredo });
		assert.equal(saida.json.valid, false);
		assert.equal(saida.json.body, null);
	}
});

test('Build reply monta { texto, acoes } e transforma [HANDOFF] em transferir_para_humano', async () => {
	const responder = async (output) => (await rodarCode('Build reply', { json: { output } }))[0].json;
	assert.deepEqual(await responder('Abrimos sim, das 9h às 13h.'), { texto: ['Abrimos sim, das 9h às 13h.'], acoes: [] });
	const comPedido = await responder('Vou chamar alguém da equipe. [HANDOFF]');
	assert.deepEqual(comPedido.texto, ['Vou chamar alguém da equipe.']);
	assert.deepEqual(comPedido.acoes.map((a) => a.acao), ['transferir_para_humano']);
	assert.deepEqual((await responder('[HANDOFF]')).texto, []);
});
