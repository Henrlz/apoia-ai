/**
 * Contrato que qualquer gateway de pagamento precisa cumprir.
 * O restante da aplicação depende apenas desta interface, o que permite
 * trocar o Juntos Se Faz por outro gateway (ou pelo mock nos testes) sem
 * alterar regras de negócio.
 */

export const SIMULATABLE_STATUSES = ['pending', 'approved', 'declined', 'failed'] as const;
export type SimulatableStatus = (typeof SIMULATABLE_STATUSES)[number];

export interface CreateGatewayPaymentInput {
  amountCents: number;
  currency: 'BRL';
  method: 'pix';
  /** Identificador nosso, único, enviado ao gateway para conciliação. */
  reference: string;
  description: string;
  metadata?: Record<string, string | number>;
  /** Apenas em staging: pede ao gateway que devolva o pagamento já neste status. */
  simulateStatus?: SimulatableStatus;
}

export interface GatewayPayment {
  gatewayPaymentId: string;
  /** Status cru, como o gateway devolveu. A tradução é feita em `payments/status.ts`. */
  status: string;
  pixCode: string | null;
  simulated: boolean;
}

export interface PaymentGateway {
  readonly name: string;
  createPayment(input: CreateGatewayPaymentInput): Promise<GatewayPayment>;
  getPayment(gatewayPaymentId: string, reference?: string): Promise<GatewayPayment>;
}

export type GatewayErrorKind =
  | 'unauthorized'
  | 'invalid_request'
  | 'not_found'
  | 'rate_limited'
  | 'unavailable'
  | 'invalid_response';

export class GatewayError extends Error {
  constructor(
    public readonly kind: GatewayErrorKind,
    message: string,
    public readonly httpStatus?: number,
  ) {
    super(message);
    this.name = 'GatewayError';
  }
}
