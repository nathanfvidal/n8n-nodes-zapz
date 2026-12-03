import { createHmac, timingSafeEqual } from 'crypto';

/** Diferença máxima, em segundos, entre a hora do aviso e a hora de quem recebe. */
export const TOLERANCIA_SEGUNDOS = 300;

/**
 * Confere o cabeçalho X-Zapz-Signature de um aviso do ZAPZ: HMAC SHA-256, com o token whs_ do webhook,
 * do texto `Webhook-Id.Webhook-Timestamp.corpo`, com o prefixo `sha256=`. Comparação em tempo constante e
 * recusa quando a hora do aviso está a mais de 5 minutos da hora de quem recebe (aviso antigo repetido).
 */
export function assinaturaValida(
	segredo: string,
	id: string,
	timestamp: string,
	corpo: string,
	cabecalho: string,
	agoraSeg: number,
): boolean {
	if (!segredo || !id || !timestamp || !cabecalho) return false;
	if (!/^\d+$/.test(timestamp)) return false;
	if (Math.abs(agoraSeg - Number(timestamp)) > TOLERANCIA_SEGUNDOS) return false;
	const esperada = Buffer.from(
		'sha256=' + createHmac('sha256', segredo).update(`${id}.${timestamp}.${corpo}`).digest('hex'),
	);
	const recebida = Buffer.from(cabecalho);
	if (recebida.length !== esperada.length) return false;
	return timingSafeEqual(recebida, esperada);
}
