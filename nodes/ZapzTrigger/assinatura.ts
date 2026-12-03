import { createHmac, timingSafeEqual } from 'crypto';

/** Maximum difference, in seconds, between the event timestamp and the receiver clock. */
export const TOLERANCIA_SEGUNDOS = 300;

/**
 * Checks the X-Zapz-Signature header of a ZAPZ event: HMAC SHA-256 with the webhook whs_ token over
 * `Webhook-Id.Webhook-Timestamp.body`, prefixed with `sha256=`. Constant-time comparison, and rejects events
 * whose timestamp is more than 5 minutes away from the receiver clock (replayed old event).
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
