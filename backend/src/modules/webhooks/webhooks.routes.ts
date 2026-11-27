import express, { Router } from 'express';
import { z } from 'zod';
import type { Database } from '../../db/database.js';
import { AppError } from '../../errors.js';
import type { Logger } from '../../logger.js';
import type { PaymentsRepository } from '../payments/payments.repository.js';
import type { PaymentsService } from '../payments/payments.service.js';
import { mapGatewayStatus } from '../payments/status.js';
import { isValidSignature, SIGNATURE_HEADER } from './signature.js';

/**
 * Formato de evento aceito. A documentação pública do staging do Juntos Se Faz
 * não especifica o payload de webhook, então adotamos o mesmo formato do recurso
 * de pagamento (`id`, `status`, `reference`) e aceitamos campos extras.
 */
const webhookPayloadSchema = z
  .object({
    id: z.string().min(1),
    status: z.string().min(1),
    reference: z.string().optional(),
    event: z.string().optional(),
  })
  .passthrough();

type Outcome = 'updated' | 'unchanged' | 'payment_not_found' | 'unknown_status';

export function createWebhooksRouter(deps: {
  db: Database;
  payments: PaymentsRepository;
  paymentsService: PaymentsService;
  secret: string | undefined;
  logger: Logger;
}): Router {
  const router = Router();
  const recordEvent = deps.db.prepare(
    'INSERT INTO webhook_events (gateway, gateway_payment_id, status, outcome, payload) VALUES (?, ?, ?, ?, ?)',
  );

  // Corpo bruto: a assinatura é calculada sobre os bytes exatos recebidos.
  router.post('/juntosefaz', express.raw({ type: '*/*', limit: '32kb' }), (req, res) => {
    if (!deps.secret) {
      throw new AppError(503, 'webhook_disabled', 'Webhook não configurado neste ambiente');
    }
    const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    if (!isValidSignature(rawBody, req.header(SIGNATURE_HEADER), deps.secret)) {
      deps.logger.warn('Webhook com assinatura inválida recusado', { ip: req.ip });
      throw new AppError(401, 'invalid_signature', 'Assinatura do webhook inválida');
    }

    let json: unknown;
    try {
      json = JSON.parse(rawBody.toString('utf8'));
    } catch {
      throw new AppError(400, 'invalid_json', 'JSON inválido no corpo da requisição');
    }
    const event = webhookPayloadSchema.parse(json);

    let outcome: Outcome;
    const payment = deps.payments.findByGatewayPaymentId(event.id);
    const status = mapGatewayStatus(event.status);
    if (!payment) {
      outcome = 'payment_not_found';
    } else if (!status) {
      outcome = 'unknown_status';
    } else {
      outcome = deps.paymentsService.applyStatus(payment, status, 'webhook') ? 'updated' : 'unchanged';
    }

    // Auditoria: todo evento autenticado fica registrado, mesmo os ignorados.
    recordEvent.run('juntosefaz', event.id, event.status, outcome, rawBody.toString('utf8'));
    deps.logger.info('Webhook processado', { gatewayPaymentId: event.id, status: event.status, outcome });

    // 200 mesmo quando ignorado: evita que o gateway fique reenviando eventos que nunca vamos aplicar.
    res.json({ received: true, outcome });
  });

  return router;
}
