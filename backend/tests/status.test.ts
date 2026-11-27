import { describe, expect, it } from 'vitest';
import { canTransition, mapGatewayStatus } from '../src/modules/payments/status.js';
import { toCents } from '../src/modules/payments/payments.schemas.js';

describe('status de pagamento', () => {
  it('traduz status do gateway', () => {
    expect(mapGatewayStatus('approved')).toBe('approved');
    expect(mapGatewayStatus('CAPTURED')).toBe('approved');
    expect(mapGatewayStatus('canceled')).toBe('cancelled');
    expect(mapGatewayStatus('qualquer-coisa')).toBeNull();
  });

  it('respeita a máquina de estados', () => {
    expect(canTransition('pending', 'approved')).toBe(true);
    expect(canTransition('approved', 'refunded')).toBe(true);
    expect(canTransition('approved', 'pending')).toBe(false);
    expect(canTransition('declined', 'approved')).toBe(false);
  });
});

describe('toCents', () => {
  it('converte sem erro de ponto flutuante', () => {
    expect(toCents(19.99)).toBe(1999);
    expect(toCents(0.1 + 0.2)).toBe(30);
    expect(toCents(10000)).toBe(1_000_000);
  });
});
