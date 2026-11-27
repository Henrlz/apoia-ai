import type { Config } from '../config/env.js';
import { JuntosSeFazGateway } from './juntosefaz.gateway.js';
import { MockGateway } from './mock.gateway.js';
import type { PaymentGateway } from './payment-gateway.js';

export function createGateway(config: Config): PaymentGateway {
  if (config.PAYMENT_GATEWAY === 'juntosefaz') {
    return new JuntosSeFazGateway({
      baseUrl: config.JUNTOSEFAZ_API_URL,
      // Garantido pela validação de env quando PAYMENT_GATEWAY=juntosefaz.
      token: config.JUNTOSEFAZ_API_TOKEN as string,
      timeoutMs: config.JUNTOSEFAZ_TIMEOUT_MS,
    });
  }
  return new MockGateway({ autoApproveAfterMs: 15_000 });
}

export * from './payment-gateway.js';
