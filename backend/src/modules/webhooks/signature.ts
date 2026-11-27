import { createHmac, timingSafeEqual } from 'node:crypto';

export const SIGNATURE_HEADER = 'x-juntosefaz-signature';

/** Assinatura HMAC-SHA256 do corpo bruto, no formato `sha256=<hex>`. */
export function signPayload(rawBody: string | Buffer, secret: string): string {
  return `sha256=${createHmac('sha256', secret).update(rawBody).digest('hex')}`;
}

/** Compara em tempo constante para não vazar informação sobre a assinatura esperada. */
export function isValidSignature(rawBody: Buffer, header: string | undefined, secret: string): boolean {
  if (!header) return false;
  const received = Buffer.from(header.startsWith('sha256=') ? header : `sha256=${header}`);
  const expected = Buffer.from(signPayload(rawBody, secret));
  return received.length === expected.length && timingSafeEqual(received, expected);
}
