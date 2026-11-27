import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { GatewayError, type PaymentGateway } from '../src/gateways/payment-gateway.js';
import { MockGateway } from '../src/gateways/mock.gateway.js';
import { buildTestApp, registerUser } from './helpers.js';

describe('Pagamentos', () => {
  it('cria uma doação PIX pendente e a consulta', async () => {
    const { app } = buildTestApp();
    const { token } = await registerUser(app);

    const created = await request(app)
      .post('/api/payments')
      .set('Authorization', `Bearer ${token}`)
      .send({ campaignId: 1, amount: 19.99, message: 'Boa sorte!' })
      .expect(201);

    const payment = created.body.data;
    expect(payment).toMatchObject({
      amount: 19.99,
      currency: 'BRL',
      method: 'pix',
      status: 'pending',
      gateway: 'mock',
      message: 'Boa sorte!',
      campaign: { id: 1 },
    });
    expect(payment.pixCode).toMatch(/^MOCK_PIX/);
    expect(payment.gatewayPaymentId).toMatch(/^mock_/);

    const fetched = await request(app)
      .get(`/api/payments/${payment.id}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(fetched.body.data.id).toBe(payment.id);
  });

  it('atualiza o status consultando o gateway enquanto está pendente', async () => {
    const gateway = new MockGateway();
    const { app } = buildTestApp({ gateway });
    const { token } = await registerUser(app);

    const created = await request(app)
      .post('/api/payments')
      .set('Authorization', `Bearer ${token}`)
      .send({ campaignId: 1, amount: 50 })
      .expect(201);

    gateway.setStatus(created.body.data.gatewayPaymentId, 'approved');

    const fetched = await request(app)
      .get(`/api/payments/${created.body.data.id}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(fetched.body.data.status).toBe('approved');

    const campaign = await request(app).get('/api/campaigns/1').expect(200);
    expect(campaign.body.data.raised).toBe(50);
    expect(campaign.body.data.donationsCount).toBe(1);
  });

  it('repassa o cenário de simulação para o gateway', async () => {
    const { app } = buildTestApp();
    const { token } = await registerUser(app);

    const res = await request(app)
      .post('/api/payments')
      .set('Authorization', `Bearer ${token}`)
      .send({ campaignId: 2, amount: 10, simulateStatus: 'declined' })
      .expect(201);
    expect(res.body.data.status).toBe('declined');
  });

  it('recusa simulação quando está desabilitada', async () => {
    const { app } = buildTestApp({ env: { ALLOW_PAYMENT_SIMULATION: 'false' } });
    const { token } = await registerUser(app);

    const res = await request(app)
      .post('/api/payments')
      .set('Authorization', `Bearer ${token}`)
      .send({ campaignId: 1, amount: 10, simulateStatus: 'approved' })
      .expect(400);
    expect(res.body.error.code).toBe('simulation_disabled');
  });

  it.each([
    [{ campaignId: 1, amount: 4.99 }, 'amount'],
    [{ campaignId: 1, amount: 10001 }, 'amount'],
    [{ campaignId: 1, amount: 10.123 }, 'amount'],
    [{ campaignId: 1, amount: '10' }, 'amount'],
    [{ amount: 10 }, 'campaignId'],
    [{ campaignId: 1, amount: 10, message: 'x'.repeat(141) }, 'message'],
    [{ campaignId: 1, amount: 10, simulateStatus: 'paid' }, 'simulateStatus'],
  ])('valida o corpo da requisição: %j', async (body, field) => {
    const { app } = buildTestApp();
    const { token } = await registerUser(app);
    const res = await request(app).post('/api/payments').set('Authorization', `Bearer ${token}`).send(body).expect(400);
    expect(res.body.error.details.map((d: { field: string }) => d.field)).toContain(field);
  });

  it('responde 404 para campanha inexistente', async () => {
    const { app } = buildTestApp();
    const { token } = await registerUser(app);
    await request(app).post('/api/payments').set('Authorization', `Bearer ${token}`).send({ campaignId: 999, amount: 10 }).expect(404);
  });

  it('exige autenticação', async () => {
    const { app } = buildTestApp();
    await request(app).post('/api/payments').send({ campaignId: 1, amount: 10 }).expect(401);
    await request(app).get('/api/payments').expect(401);
  });

  it('não deixa um usuário ver o pagamento de outro', async () => {
    const { app } = buildTestApp();
    const alice = await registerUser(app);
    const bob = await registerUser(app);

    const created = await request(app)
      .post('/api/payments')
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ campaignId: 1, amount: 10 })
      .expect(201);

    await request(app).get(`/api/payments/${created.body.data.id}`).set('Authorization', `Bearer ${bob.token}`).expect(404);
    const bobList = await request(app).get('/api/payments').set('Authorization', `Bearer ${bob.token}`).expect(200);
    expect(bobList.body.data).toHaveLength(0);
  });

  it('registra o pagamento como falho quando o gateway está fora do ar', async () => {
    const failingGateway: PaymentGateway = {
      name: 'juntosefaz',
      createPayment: async () => {
        throw new GatewayError('unavailable', 'Gateway indisponível (http_503)', 503);
      },
      getPayment: async () => {
        throw new GatewayError('unavailable', 'Gateway indisponível (http_503)', 503);
      },
    };
    const { app } = buildTestApp({ gateway: failingGateway });
    const { token } = await registerUser(app);

    const res = await request(app)
      .post('/api/payments')
      .set('Authorization', `Bearer ${token}`)
      .send({ campaignId: 1, amount: 10 })
      .expect(502);
    expect(res.body.error.code).toBe('gateway_error');

    const history = await request(app).get('/api/payments').set('Authorization', `Bearer ${token}`).expect(200);
    expect(history.body.data[0]).toMatchObject({ status: 'failed', errorMessage: 'Gateway indisponível (http_503)' });
  });

  it('lista o histórico com o total aprovado', async () => {
    const { app } = buildTestApp();
    const { token } = await registerUser(app);
    const auth = { Authorization: `Bearer ${token}` };

    await request(app).post('/api/payments').set(auth).send({ campaignId: 1, amount: 10.1, simulateStatus: 'approved' });
    await request(app).post('/api/payments').set(auth).send({ campaignId: 2, amount: 20.2, simulateStatus: 'approved' });
    await request(app).post('/api/payments').set(auth).send({ campaignId: 3, amount: 99, simulateStatus: 'declined' });

    const res = await request(app).get('/api/payments').set(auth).expect(200);
    expect(res.body.summary).toEqual({ count: 3, totalApproved: 30.3 });
  });
});
