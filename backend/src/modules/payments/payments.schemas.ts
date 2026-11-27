import { z } from 'zod';
import { SIMULATABLE_STATUSES } from '../../gateways/payment-gateway.js';

export const MIN_AMOUNT = 5;
export const MAX_AMOUNT = 10_000;

export const createPaymentSchema = z.object({
  campaignId: z
    .number({ required_error: 'Escolha uma campanha', invalid_type_error: 'Campanha inválida' })
    .int('Campanha inválida')
    .positive('Campanha inválida'),
  amount: z
    .number({ required_error: 'Informe o valor', invalid_type_error: 'O valor precisa ser um número' })
    .finite('Valor inválido')
    .min(MIN_AMOUNT, `O valor mínimo é R$ ${MIN_AMOUNT},00`)
    .max(MAX_AMOUNT, `O valor máximo é R$ ${MAX_AMOUNT.toLocaleString('pt-BR')},00`)
    .refine((value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-6, {
      message: 'Use no máximo duas casas decimais',
    }),
  message: z
    .string()
    .trim()
    .max(140, 'A mensagem pode ter no máximo 140 caracteres')
    .optional()
    .transform((value) => (value ? value : undefined)),
  simulateStatus: z.enum(SIMULATABLE_STATUSES).optional(),
});

export type CreatePaymentInput = z.infer<typeof createPaymentSchema>;

/** Converte reais para centavos sem erros de ponto flutuante (ex.: 19.99 * 100 = 1998.9999...). */
export function toCents(amount: number): number {
  return Math.round(amount * 100);
}
