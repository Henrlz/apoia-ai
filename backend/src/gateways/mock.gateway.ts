import { randomUUID } from 'node:crypto';
import {
  GatewayError,
  type CreateGatewayPaymentInput,
  type GatewayPayment,
  type PaymentGateway,
} from './payment-gateway.js';

interface StoredPayment extends GatewayPayment {
  createdAt: number;
}

export interface MockGatewayOptions {
  /**
   * Se definido, pagamentos pendentes passam a "approved" após esse tempo,
   * simulando o pagador quitando o PIX. Útil para demonstrar o polling no front.
   */
  autoApproveAfterMs?: number;
}

/**
 * Gateway em memória para desenvolvimento local sem credenciais e para os testes automatizados.
 * Imita o comportamento do staging do Juntos Se Faz.
 */
export class MockGateway implements PaymentGateway {
  readonly name = 'mock';
  private readonly payments = new Map<string, StoredPayment>();

  constructor(private readonly options: MockGatewayOptions = {}) {}

  async createPayment(input: CreateGatewayPaymentInput): Promise<GatewayPayment> {
    if (input.amountCents <= 0) {
      throw new GatewayError('invalid_request', 'O gateway rejeitou os dados enviados (invalid_amount)', 422);
    }
    const id = `mock_${randomUUID().replaceAll('-', '')}`;
    const payment: StoredPayment = {
      gatewayPaymentId: id,
      status: input.simulateStatus ?? 'pending',
      pixCode: `MOCK_PIX_NOT_PAYABLE_${id}`,
      simulated: true,
      createdAt: Date.now(),
    };
    this.payments.set(id, payment);
    return this.toPublic(payment);
  }

  async getPayment(gatewayPaymentId: string): Promise<GatewayPayment> {
    const payment = this.payments.get(gatewayPaymentId);
    if (!payment) {
      throw new GatewayError('not_found', 'Pagamento não encontrado no gateway', 404);
    }
    const { autoApproveAfterMs } = this.options;
    if (
      payment.status === 'pending' &&
      autoApproveAfterMs !== undefined &&
      Date.now() - payment.createdAt >= autoApproveAfterMs
    ) {
      payment.status = 'approved';
    }
    return this.toPublic(payment);
  }

  /** Usado nos testes para simular uma mudança de status do lado do gateway. */
  setStatus(gatewayPaymentId: string, status: string): void {
    const payment = this.payments.get(gatewayPaymentId);
    if (payment) payment.status = status;
  }

  private toPublic({ createdAt: _createdAt, ...payment }: StoredPayment): GatewayPayment {
    return { ...payment };
  }
}
