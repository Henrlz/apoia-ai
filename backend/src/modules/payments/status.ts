/** Status internos de um pagamento, independentes do gateway. */
export const PAYMENT_STATUSES = [
  'pending',
  'approved',
  'declined',
  'failed',
  'cancelled',
  'refunded',
  'expired',
] as const;

export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

/** Tradução dos status do gateway para os nossos. Status desconhecidos são ignorados. */
const GATEWAY_STATUS_MAP: Record<string, PaymentStatus> = {
  pending: 'pending',
  approved: 'approved',
  captured: 'approved',
  confirmed: 'approved',
  paid: 'approved',
  declined: 'declined',
  failed: 'failed',
  cancelled: 'cancelled',
  canceled: 'cancelled',
  refunded: 'refunded',
  expired: 'expired',
};

export function mapGatewayStatus(status: string): PaymentStatus | null {
  return GATEWAY_STATUS_MAP[status.toLowerCase()] ?? null;
}

/**
 * Máquina de estados: quais mudanças são permitidas.
 * Impede, por exemplo, que um webhook atrasado com "pending" desfaça uma aprovação,
 * ou que um pagamento recusado vire aprovado.
 */
const ALLOWED_TRANSITIONS: Record<PaymentStatus, readonly PaymentStatus[]> = {
  pending: ['approved', 'declined', 'failed', 'cancelled', 'expired'],
  approved: ['refunded'],
  declined: [],
  failed: [],
  cancelled: [],
  refunded: [],
  expired: [],
};

export function canTransition(from: PaymentStatus, to: PaymentStatus): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

export function isFinal(status: PaymentStatus): boolean {
  return status !== 'pending';
}
