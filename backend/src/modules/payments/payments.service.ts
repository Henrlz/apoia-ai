import { randomUUID } from 'node:crypto';
import { AppError } from '../../errors.js';
import { GatewayError, type PaymentGateway } from '../../gateways/payment-gateway.js';
import type { Logger } from '../../logger.js';
import type { AuthUser } from '../auth/auth.service.js';
import type { CampaignsRepository } from '../campaigns/campaigns.repository.js';
import { toCents, type CreatePaymentInput } from './payments.schemas.js';
import type { PaymentRow, PaymentsRepository } from './payments.repository.js';
import { canTransition, mapGatewayStatus, type PaymentStatus } from './status.js';

export interface PaymentsServiceOptions {
  allowSimulation: boolean;
}

export class PaymentsService {
  constructor(
    private readonly payments: PaymentsRepository,
    private readonly campaigns: CampaignsRepository,
    private readonly gateway: PaymentGateway,
    private readonly options: PaymentsServiceOptions,
    private readonly logger: Logger,
  ) {}

  /**
   * Fluxo de criação:
   * 1. valida a campanha;
   * 2. grava o pagamento localmente como "pending" (rastro mesmo se o gateway falhar);
   * 3. cria a cobrança PIX no gateway;
   * 4. salva o id/status/código PIX devolvidos, ou marca como "failed" em caso de erro.
   */
  async create(user: AuthUser, input: CreatePaymentInput): Promise<PaymentRow> {
    const campaign = this.campaigns.findById(input.campaignId);
    if (!campaign || !campaign.active) {
      throw new AppError(404, 'campaign_not_found', 'Campanha não encontrada');
    }
    if (input.simulateStatus && !this.options.allowSimulation) {
      throw new AppError(400, 'simulation_disabled', 'A simulação de status está desabilitada neste ambiente');
    }

    const payment = this.payments.create({
      id: randomUUID(),
      userId: user.id,
      campaignId: campaign.id,
      amountCents: toCents(input.amount),
      method: 'pix',
      reference: `apoia-${randomUUID()}`,
      gateway: this.gateway.name,
      message: input.message,
    });

    try {
      const result = await this.gateway.createPayment({
        amountCents: payment.amount_cents,
        currency: 'BRL',
        method: 'pix',
        reference: payment.reference,
        description: `Doação para "${campaign.title}"`,
        metadata: { campaign_id: campaign.id, payment_id: payment.id },
        simulateStatus: input.simulateStatus,
      });

      this.payments.attachGatewayData(payment.id, {
        gatewayPaymentId: result.gatewayPaymentId,
        status: mapGatewayStatus(result.status) ?? 'pending',
        pixCode: result.pixCode,
        simulated: result.simulated,
      });
    } catch (err) {
      const reason = err instanceof GatewayError ? err.message : 'Erro inesperado ao falar com o gateway';
      this.payments.markFailed(payment.id, reason);
      this.logger.error('Falha ao criar pagamento no gateway', {
        paymentId: payment.id,
        gateway: this.gateway.name,
        kind: err instanceof GatewayError ? err.kind : 'unknown',
        error: err instanceof Error ? err.message : String(err),
      });
      throw new AppError(
        502,
        'gateway_error',
        'Não foi possível gerar a cobrança agora. Tente novamente em instantes.',
        { paymentId: payment.id },
      );
    }

    return this.payments.findById(payment.id) as PaymentRow;
  }

  listForUser(user: AuthUser): PaymentRow[] {
    return this.payments.listByUser(user.id);
  }

  /**
   * Retorna um pagamento do usuário. Se ainda estiver pendente, consulta o gateway
   * para atualizar o status. Falha na consulta não impede a resposta: devolvemos o último status conhecido.
   */
  async getForUser(user: AuthUser, id: string): Promise<PaymentRow> {
    const payment = this.payments.findById(id);
    // Mesmo erro para "não existe" e "é de outro usuário": não revela a existência do recurso.
    if (!payment || payment.user_id !== user.id) {
      throw new AppError(404, 'payment_not_found', 'Pagamento não encontrado');
    }

    if (payment.status === 'pending' && payment.gateway_payment_id) {
      try {
        const remote = await this.gateway.getPayment(payment.gateway_payment_id, payment.reference);
        const status = mapGatewayStatus(remote.status);
        if (status) this.applyStatus(payment, status, 'sync');
      } catch (err) {
        this.logger.warn('Não foi possível consultar o pagamento no gateway', {
          paymentId: payment.id,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    return this.payments.findById(id) as PaymentRow;
  }

  /** Aplica um novo status respeitando a máquina de estados. Retorna true se houve mudança. */
  applyStatus(payment: PaymentRow, status: PaymentStatus, source: 'sync' | 'webhook'): boolean {
    if (payment.status === status) return false;
    if (!canTransition(payment.status, status)) {
      this.logger.warn('Transição de status ignorada', {
        paymentId: payment.id,
        from: payment.status,
        to: status,
        source,
      });
      return false;
    }
    this.payments.updateStatus(payment.id, status);
    this.logger.info('Status do pagamento atualizado', { paymentId: payment.id, from: payment.status, to: status, source });
    return true;
  }
}
