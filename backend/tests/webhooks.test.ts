import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { signPayload } from '../src/modules/webhooks/signature.js';
import { buildTestApp, registerUser, WEBHOOK_SECRET } from './helpers.js';

async function createPendingPayment(app: Parameters<typeof request>[0]) {
  const { token } = await registerUser(app);
  const res = await request(app)
    .post('/api/payments')
    .set('Authorization', `Bearer ${token}`)
    .send({ campaignId: 1, amount: 30 })
    .expect(201);
  return { token, payment: res.body.data as { id: string; gatewayPaymentId: string } };
}

function sendWebhook(app: Parameters<typeof request>[0], body: object, secret = WEBHOOK_SECRET) {
  const raw = JSON.stringify(body);
  return request(app)
    .post('/api/webhooks/juntosefaz')
    .set('Content-Type', 'application/json')
    .set('X-Juntosefaz-Signature', signPayload(raw, secret))
    .send(raw);
}

describe('Webhook Juntos Se Faz', () => {
  it('aprova o pagamento com assinatura válida', async () => {
    const { app } = buildTestApp();
    const { token, payment } = await createPendingPayment(app);

    const res = await sendWebhook(app, { event: 'payment.updated', id: payment.gatewayPaymentId, status: 'approved' }).expect(200);
    expect(res.body.outcome).toBe('updated');

    const fetched = await request(app).get(`/api/payments/${payment.id}`).set('Authorization', `Bearer ${token}`);
    expect(fetched.body.data.status).toBe('approved');
  });

  it('recusa assinatura inválida e não altera o pagamento', async () => {
    const { app } = buildTestApp();
    const { token, payment } = await createPendingPayment(app);

    await sendWebhook(app, { id: payment.gatewayPaymentId, status: 'approved' }, 'segredo-errado').expect(401);
    await request(app)
      .post('/api/webhooks/juntosefaz')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ id: payment.gatewayPaymentId, status: 'approved' }))
      .expect(401);

    const fetched = await request(app).get(`/api/payments/${payment.id}`).set('Authorization', `Bearer ${token}`);
    expect(fetched.body.data.status).toBe('pending');
  });

  it('não regride um pagamento aprovado', async () => {
    const { app } = buildTestApp();
    const { token, payment } = await createPendingPayment(app);

    await sendWebhook(app, { id: payment.gatewayPaymentId, status: 'approved' }).expect(200);
    const res = await sendWebhook(app, { id: payment.gatewayPaymentId, status: 'pending' }).expect(200);
    expect(res.body.outcome).toBe('unchanged');

    const fetched = await request(app).get(`/api/payments/${payment.id}`).set('Authorization', `Bearer ${token}`);
    expect(fetched.body.data.status).toBe('approved');
  });

  it('ignora pagamento desconhecido e registra o evento', async () => {
    const { app, db } = buildTestApp();
    const res = await sendWebhook(app, { id: 'payments_inexistente', status: 'approved' }).expect(200);
    expect(res.body.outcome).toBe('payment_not_found');

    const row = db.prepare('SELECT outcome FROM webhook_events ORDER BY id DESC LIMIT 1').get() as { outcome: string };
    expect(row.outcome).toBe('payment_not_found');
  });

  it('valida o corpo do evento', async () => {
    const { app } = buildTestApp();
    const res = await sendWebhook(app, { status: 'approved' }).expect(400);
    expect(res.body.error.code).toBe('validation_error');
  });

  it('responde 503 quando o segredo não está configurado', async () => {
    const { app } = buildTestApp({ env: { JUNTOSEFAZ_WEBHOOK_SECRET: '' } });
    await sendWebhook(app, { id: 'x', status: 'approved' }).expect(503);
  });
});
