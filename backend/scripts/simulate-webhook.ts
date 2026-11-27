/**
 * Envia um webhook assinado para a API local, simulando o gateway avisando
 * que um pagamento mudou de status.
 *
 * Uso:
 *   npm run webhook:simulate -- <gatewayPaymentId> <status> [url]
 *
 * Exemplo:
 *   npm run webhook:simulate -- payments_0123456789abcdef approved
 */
import dotenv from 'dotenv';
import { signPayload, SIGNATURE_HEADER } from '../src/modules/webhooks/signature.js';

dotenv.config({ path: ['.env', '../.env'] });

const [gatewayPaymentId, status = 'approved', url = `http://localhost:${process.env.PORT ?? 3333}/api/webhooks/juntosefaz`] =
  process.argv.slice(2);
const secret = process.env.JUNTOSEFAZ_WEBHOOK_SECRET;

if (!gatewayPaymentId) {
  console.error('Uso: npm run webhook:simulate -- <gatewayPaymentId> <status> [url]');
  process.exit(1);
}
if (!secret) {
  console.error('Defina JUNTOSEFAZ_WEBHOOK_SECRET no .env');
  process.exit(1);
}

const body = JSON.stringify({ event: 'payment.updated', id: gatewayPaymentId, status });
const response = await fetch(url, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', [SIGNATURE_HEADER]: signPayload(body, secret) },
  body,
});

console.log(`HTTP ${response.status}`, await response.text());
