// n8n verification requires the node UI and docs in English only. This walks every user-facing string of the
// built nodes and credential and fails on accented letters or common Portuguese words, which is how the 0.2.1
// draft got rejected by @n8n/scan-community-package.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const CAMPOS = new Set(['displayName', 'name', 'description', 'action', 'placeholder', 'subtitle', 'hint']);
const PORTUGUES = /\b(enviar|mensagem|conversa|etiqueta|numero|número|contato|formulário|formulario|listar|atualizar|adicionar|remover|quando|para|com|sem|até|chave|conexão)\b/i;
const ACENTO = /[À-ÿ]/;

function textos(obj, caminho = '', saida = []) {
	if (Array.isArray(obj)) obj.forEach((v, i) => textos(v, `${caminho}[${i}]`, saida));
	else if (obj && typeof obj === 'object') {
		for (const [k, v] of Object.entries(obj)) {
			if (typeof v === 'string' && CAMPOS.has(k)) saida.push([`${caminho}.${k}`, v]);
			else if (k !== 'routing') textos(v, `${caminho}.${k}`, saida);
		}
	}
	return saida;
}

const pacote = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
for (const arquivo of [...pacote.n8n.nodes, ...pacote.n8n.credentials]) {
	test(`${arquivo}: every user-facing string is in English`, () => {
		const modulo = require(`../${arquivo}`);
		const Classe = Object.values(modulo)[0];
		const instancia = new Classe();
		const alvo = instancia.description ?? { displayName: instancia.displayName, properties: instancia.properties };
		const ruins = textos(alvo).filter(([, v]) => ACENTO.test(v) || PORTUGUES.test(v.replace(/^=\{\{.*\}\}$/s, '').replace(/"[^"]*"/g, '').replace(/https?:\/\/\S+/g, '').replace(/\S+@\S+\.\S+/g, '')));
		assert.deepEqual(ruins, []);
	});
}

for (const doc of ['README.md', 'CHANGELOG.md']) {
	test(`${doc} is in English`, () => {
		const texto = readFileSync(new URL(`../${doc}`, import.meta.url), 'utf8');
		assert.ok(!ACENTO.test(texto), `${doc} has accented letters`);
	});
}
