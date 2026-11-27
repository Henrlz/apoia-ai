import request from 'supertest';
import { createApp } from '../src/app.js';
import { loadConfig, type Config } from '../src/config/env.js';
import { openDatabase } from '../src/db/database.js';
import type { PaymentGateway } from '../src/gateways/payment-gateway.js';
import { MockGateway } from '../src/gateways/mock.gateway.js';
import { silentLogger } from '../src/logger.js';

export const WEBHOOK_SECRET = 'test-webhook-secret';

export function buildTestApp(options: { gateway?: PaymentGateway; env?: Record<string, string> } = {}) {
  const config: Config = loadConfig({
    NODE_ENV: 'test',
    JWT_SECRET: 'test-secret-with-at-least-32-characters!!',
    DATABASE_PATH: ':memory:',
    PAYMENT_GATEWAY: 'mock',
    JUNTOSEFAZ_WEBHOOK_SECRET: WEBHOOK_SECRET,
    ...options.env,
  });
  const db = openDatabase(':memory:');
  const gateway = options.gateway ?? new MockGateway();
  const app = createApp({ config, db, gateway, logger: silentLogger });
  return { app, db, gateway, config };
}

let userCounter = 0;

export async function registerUser(app: Parameters<typeof request>[0]) {
  userCounter += 1;
  const response = await request(app)
    .post('/api/auth/register')
    .send({ name: `Pessoa ${userCounter}`, email: `pessoa${userCounter}@example.com`, password: 'senhaForte1' })
    .expect(201);
  return { token: response.body.token as string, user: response.body.user as { id: number; email: string } };
}
