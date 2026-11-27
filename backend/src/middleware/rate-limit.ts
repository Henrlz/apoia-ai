import { rateLimit } from 'express-rate-limit';

/** Limite por IP. Desligado em testes para não interferir nas suítes. */
export function createRateLimiter(options: { windowMs: number; limit: number; enabled: boolean }) {
  return rateLimit({
    windowMs: options.windowMs,
    limit: options.limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skip: () => !options.enabled,
    message: {
      error: { code: 'rate_limited', message: 'Muitas tentativas. Aguarde alguns minutos e tente novamente.' },
    },
  });
}
