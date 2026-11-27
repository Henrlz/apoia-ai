import type { PaymentStatus } from './types';

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const dateTime = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

export function formatBRL(value: number): string {
  return brl.format(value);
}

export function formatDateTime(iso: string): string {
  return dateTime.format(new Date(iso));
}

/** Converte o texto digitado ("1.234,56", "25,5", "10") em número. Retorna NaN se inválido. */
export function parseAmount(input: string): number {
  const normalized = input.trim().replace(/\s|R\$/g, '').replace(/\./g, '').replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return Number.NaN;
  return Number(normalized);
}

export const STATUS_LABELS: Record<PaymentStatus, string> = {
  pending: 'Aguardando pagamento',
  approved: 'Aprovado',
  declined: 'Recusado',
  failed: 'Falhou',
  cancelled: 'Cancelado',
  refunded: 'Estornado',
  expired: 'Expirado',
};
