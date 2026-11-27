import type { Database } from '../../db/database.js';
import type { PaymentStatus } from './status.js';

export interface PaymentRow {
  id: string;
  user_id: number;
  campaign_id: number;
  campaign_title: string;
  campaign_emoji: string;
  amount_cents: number;
  currency: string;
  method: string;
  status: PaymentStatus;
  reference: string;
  gateway: string;
  gateway_payment_id: string | null;
  pix_code: string | null;
  message: string | null;
  error_message: string | null;
  simulated: number;
  created_at: string;
  updated_at: string;
}

export interface NewPayment {
  id: string;
  userId: number;
  campaignId: number;
  amountCents: number;
  method: 'pix';
  reference: string;
  gateway: string;
  message?: string;
}

const SELECT_PAYMENT = `
  SELECT p.*, c.title AS campaign_title, c.emoji AS campaign_emoji
    FROM payments p
    JOIN campaigns c ON c.id = p.campaign_id
`;

const NOW = `strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`;

export class PaymentsRepository {
  constructor(private readonly db: Database) {}

  /** Registra o pagamento antes de chamar o gateway, para nunca perder o rastro de uma tentativa. */
  create(input: NewPayment): PaymentRow {
    this.db
      .prepare(
        `INSERT INTO payments (id, user_id, campaign_id, amount_cents, method, status, reference, gateway, message)
         VALUES (?, ?, ?, ?, ?, 'pending', ?, ?, ?)`,
      )
      .run(
        input.id,
        input.userId,
        input.campaignId,
        input.amountCents,
        input.method,
        input.reference,
        input.gateway,
        input.message ?? null,
      );
    return this.findById(input.id) as PaymentRow;
  }

  findById(id: string): PaymentRow | undefined {
    return this.db.prepare(`${SELECT_PAYMENT} WHERE p.id = ?`).get(id) as PaymentRow | undefined;
  }

  findByGatewayPaymentId(gatewayPaymentId: string): PaymentRow | undefined {
    return this.db.prepare(`${SELECT_PAYMENT} WHERE p.gateway_payment_id = ?`).get(gatewayPaymentId) as
      | PaymentRow
      | undefined;
  }

  listByUser(userId: number): PaymentRow[] {
    return this.db
      .prepare(`${SELECT_PAYMENT} WHERE p.user_id = ? ORDER BY p.created_at DESC`)
      .all(userId) as unknown as PaymentRow[];
  }

  attachGatewayData(
    id: string,
    data: { gatewayPaymentId: string; status: PaymentStatus; pixCode: string | null; simulated: boolean },
  ): void {
    this.db
      .prepare(
        `UPDATE payments
            SET gateway_payment_id = ?, status = ?, pix_code = ?, simulated = ?, updated_at = ${NOW}
          WHERE id = ?`,
      )
      .run(data.gatewayPaymentId, data.status, data.pixCode, data.simulated ? 1 : 0, id);
  }

  markFailed(id: string, errorMessage: string): void {
    this.db
      .prepare(`UPDATE payments SET status = 'failed', error_message = ?, updated_at = ${NOW} WHERE id = ?`)
      .run(errorMessage, id);
  }

  updateStatus(id: string, status: PaymentStatus): void {
    this.db.prepare(`UPDATE payments SET status = ?, updated_at = ${NOW} WHERE id = ?`).run(status, id);
  }
}

export function toPaymentDto(row: PaymentRow) {
  return {
    id: row.id,
    campaign: { id: row.campaign_id, title: row.campaign_title, emoji: row.campaign_emoji },
    amount: row.amount_cents / 100,
    currency: row.currency,
    method: row.method,
    status: row.status,
    reference: row.reference,
    gateway: row.gateway,
    gatewayPaymentId: row.gateway_payment_id,
    pixCode: row.pix_code,
    message: row.message,
    errorMessage: row.error_message,
    simulated: row.simulated === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export type PaymentDto = ReturnType<typeof toPaymentDto>;
