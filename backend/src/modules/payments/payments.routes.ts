import { Router, type RequestHandler } from 'express';
import { getAuthUser } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { toPaymentDto } from './payments.repository.js';
import { createPaymentSchema } from './payments.schemas.js';
import type { PaymentsService } from './payments.service.js';

export function createPaymentsRouter(deps: {
  paymentsService: PaymentsService;
  requireAuth: RequestHandler;
  createRateLimiter: RequestHandler;
}): Router {
  const router = Router();
  const { paymentsService } = deps;

  router.use(deps.requireAuth);

  router.post('/', deps.createRateLimiter, validateBody(createPaymentSchema), async (req, res) => {
    const payment = await paymentsService.create(getAuthUser(req), req.body);
    res.status(201).json({ data: toPaymentDto(payment) });
  });

  router.get('/', (req, res) => {
    const payments = paymentsService.listForUser(getAuthUser(req)).map(toPaymentDto);
    const totalApproved = payments
      .filter((p) => p.status === 'approved')
      .reduce((sum, p) => sum + Math.round(p.amount * 100), 0);
    res.json({ data: payments, summary: { count: payments.length, totalApproved: totalApproved / 100 } });
  });

  router.get('/:id', async (req, res) => {
    const payment = await paymentsService.getForUser(getAuthUser(req), req.params.id);
    res.json({ data: toPaymentDto(payment) });
  });

  return router;
}
