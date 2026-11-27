import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { parse as parseYaml } from 'yaml';
import type { Config } from './config/env.js';
import type { Database } from './db/database.js';
import { AppError } from './errors.js';
import type { PaymentGateway } from './gateways/payment-gateway.js';
import { consoleLogger, type Logger } from './logger.js';
import { requireAuth } from './middleware/auth.js';
import { errorHandler } from './middleware/error-handler.js';
import { createRateLimiter } from './middleware/rate-limit.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { AuthService } from './modules/auth/auth.service.js';
import { UsersRepository } from './modules/auth/users.repository.js';
import { CampaignsRepository } from './modules/campaigns/campaigns.repository.js';
import { createCampaignsRouter } from './modules/campaigns/campaigns.routes.js';
import { PaymentsRepository } from './modules/payments/payments.repository.js';
import { createPaymentsRouter } from './modules/payments/payments.routes.js';
import { PaymentsService } from './modules/payments/payments.service.js';
import { createWebhooksRouter } from './modules/webhooks/webhooks.routes.js';

export interface AppDeps {
  config: Config;
  db: Database;
  gateway: PaymentGateway;
  logger?: Logger;
}

const openApiDocument = parseYaml(
  readFileSync(new URL('../openapi.yaml', import.meta.url), 'utf8'),
) as swaggerUi.JsonObject;

/** Monta a aplicação Express. As dependências são injetadas para facilitar os testes. */
export function createApp({ config, db, gateway, logger = consoleLogger }: AppDeps): Express {
  const users = new UsersRepository(db);
  const campaigns = new CampaignsRepository(db);
  const payments = new PaymentsRepository(db);
  const authService = new AuthService(users, config.JWT_SECRET, config.JWT_EXPIRES_IN);
  const paymentsService = new PaymentsService(
    payments,
    campaigns,
    gateway,
    { allowSimulation: config.ALLOW_PAYMENT_SIMULATION },
    logger,
  );

  const rateLimitEnabled = config.NODE_ENV !== 'test';
  const authLimiter = createRateLimiter({ windowMs: 15 * 60_000, limit: 20, enabled: rateLimitEnabled });
  const paymentLimiter = createRateLimiter({ windowMs: 15 * 60_000, limit: 30, enabled: rateLimitEnabled });
  const auth = requireAuth(authService);

  const app = express();
  app.disable('x-powered-by');
  app.use(
    helmet({
      // Sem upgrade-insecure-requests: a aplicação roda em http://localhost no Docker.
      // Em produção atrás de HTTPS, o proxy/CDN é quem força o HTTPS.
      contentSecurityPolicy: { directives: { upgradeInsecureRequests: null } },
    }),
  );
  app.use(cors({ origin: config.CORS_ORIGIN.split(',').map((origin) => origin.trim()) }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  /** Informações públicas que o front usa para adaptar a interface. Nada sensível aqui. */
  app.get('/api/config', (_req, res) => {
    res.json({
      gateway: gateway.name,
      environment: gateway.name === 'mock' ? 'mock' : 'staging',
      allowSimulation: config.ALLOW_PAYMENT_SIMULATION,
      webhookEnabled: Boolean(config.JUNTOSEFAZ_WEBHOOK_SECRET),
    });
  });

  // O webhook precisa do corpo bruto para validar a assinatura, por isso vem antes do express.json().
  app.use(
    '/api/webhooks',
    createWebhooksRouter({ db, payments, paymentsService, secret: config.JUNTOSEFAZ_WEBHOOK_SECRET, logger }),
  );

  app.use(express.json({ limit: '16kb' }));

  app.use('/api/auth', createAuthRouter({ authService, requireAuth: auth, rateLimiter: authLimiter }));
  app.use('/api/campaigns', createCampaignsRouter(campaigns));
  app.use('/api/payments', createPaymentsRouter({ paymentsService, requireAuth: auth, createRateLimiter: paymentLimiter }));

  app.get('/api/openapi.json', (_req, res) => {
    res.json(openApiDocument);
  });
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApiDocument, { customSiteTitle: 'Apoia Aí API' }));

  app.use('/api', () => {
    throw new AppError(404, 'not_found', 'Rota não encontrada');
  });

  // Em produção (Docker), a própria API serve o build do front-end.
  if (config.STATIC_DIR) {
    const staticDir = resolve(config.STATIC_DIR);
    app.use(express.static(staticDir, { index: false, maxAge: '1h' }));
    app.use((req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') return next();
      res.sendFile(join(staticDir, 'index.html'));
    });
  }

  app.use(errorHandler(logger));
  return app;
}
