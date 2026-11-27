import { z } from 'zod';
import {
  GatewayError,
  type CreateGatewayPaymentInput,
  type GatewayPayment,
  type PaymentGateway,
} from './payment-gateway.js';

export interface JuntosSeFazOptions {
  baseUrl: string;
  token: string;
  timeoutMs: number;
  /** Injetável para testes. */
  fetchFn?: typeof fetch;
}

/** Formato mínimo que esperamos da API. Campos extras são ignorados. */
const paymentResponseSchema = z
  .object({
    id: z.string().min(1),
    status: z.string().min(1).default('pending'),
    pix_code: z.string().nullish(),
    simulated: z.boolean().optional(),
  })
  .passthrough();

/**
 * Cliente HTTP do gateway Juntos Se Faz (ambiente staging).
 * Documentação: https://www.juntosefaz.com.br/gateway/docs
 *
 * - Autenticação: `Authorization: Bearer <token>`
 * - POST /payments cria a cobrança; GET /payments/:id consulta.
 * - Em staging, enviar `status` no corpo simula o resultado (approved/declined/failed).
 * - Os valores trafegam em reais (number); internamente guardamos centavos (inteiro).
 */
export class JuntosSeFazGateway implements PaymentGateway {
  readonly name = 'juntosefaz';
  private readonly fetchFn: typeof fetch;
  private readonly baseUrl: string;

  constructor(private readonly options: JuntosSeFazOptions) {
    this.fetchFn = options.fetchFn ?? fetch;
    this.baseUrl = options.baseUrl.replace(/\/+$/, '');
  }

  async createPayment(input: CreateGatewayPaymentInput): Promise<GatewayPayment> {
    const body: Record<string, unknown> = {
      amount: input.amountCents / 100,
      currency: input.currency,
      method: input.method,
      reference: input.reference,
      description: input.description,
      metadata: input.metadata,
    };
    if (input.simulateStatus) {
      body.status = input.simulateStatus;
    }
    const data = await this.request('POST', '/payments', body);
    return this.toGatewayPayment(data);
  }

  async getPayment(gatewayPaymentId: string, reference?: string): Promise<GatewayPayment> {
    const query = reference ? `?reference=${encodeURIComponent(reference)}` : '';
    const data = await this.request('GET', `/payments/${encodeURIComponent(gatewayPaymentId)}${query}`);
    return this.toGatewayPayment(data);
  }

  private async request(method: 'GET' | 'POST', path: string, body?: unknown): Promise<unknown> {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.options.token}`,
      Accept: 'application/json',
    };
    if (body !== undefined) headers['Content-Type'] = 'application/json';

    let response: Response;
    try {
      response = await this.fetchFn(`${this.baseUrl}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(this.options.timeoutMs),
      });
    } catch (err) {
      const isTimeout = err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
      throw new GatewayError(
        'unavailable',
        isTimeout ? 'O gateway demorou demais para responder' : 'Falha de comunicação com o gateway',
      );
    }

    const payload: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      throw this.errorFromResponse(response.status, payload);
    }
    return payload;
  }

  private errorFromResponse(status: number, payload: unknown): GatewayError {
    const code =
      payload && typeof payload === 'object' && 'error' in payload && typeof payload.error === 'string'
        ? payload.error
        : `http_${status}`;

    if (status === 401 || status === 403) {
      return new GatewayError('unauthorized', `O gateway recusou as credenciais (${code})`, status);
    }
    if (status === 404) {
      return new GatewayError('not_found', `Pagamento não encontrado no gateway (${code})`, status);
    }
    if (status === 400 || status === 413 || status === 422) {
      return new GatewayError('invalid_request', `O gateway rejeitou os dados enviados (${code})`, status);
    }
    if (status === 429) {
      return new GatewayError('rate_limited', 'Limite de requisições ao gateway atingido', status);
    }
    return new GatewayError('unavailable', `Gateway indisponível (${code})`, status);
  }

  private toGatewayPayment(data: unknown): GatewayPayment {
    const parsed = paymentResponseSchema.safeParse(data);
    if (!parsed.success) {
      throw new GatewayError('invalid_response', 'Resposta inesperada do gateway');
    }
    return {
      gatewayPaymentId: parsed.data.id,
      status: parsed.data.status,
      pixCode: parsed.data.pix_code ?? null,
      simulated: parsed.data.simulated ?? false,
    };
  }
}
