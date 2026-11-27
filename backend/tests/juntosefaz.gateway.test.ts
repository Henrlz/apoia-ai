import { describe, expect, it, vi } from 'vitest';
import { JuntosSeFazGateway } from '../src/gateways/juntosefaz.gateway.js';
import { GatewayError } from '../src/gateways/payment-gateway.js';

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function buildGateway(fetchFn: typeof fetch) {
  return new JuntosSeFazGateway({
    baseUrl: 'https://gateway.test/api/v1/',
    token: 'token-de-teste',
    timeoutMs: 1000,
    fetchFn,
  });
}

const input = {
  amountCents: 3990,
  currency: 'BRL' as const,
  method: 'pix' as const,
  reference: 'apoia-123',
  description: 'Doação',
};

describe('JuntosSeFazGateway', () => {
  it('cria pagamento enviando valor em reais e token Bearer', async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(
      jsonResponse(201, {
        id: 'payments_abc',
        status: 'pending',
        simulated: true,
        pix_code: 'SIMULATED_PIX_NOT_PAYABLE_payments_abc',
        environment: 'staging',
      }),
    );

    const result = await buildGateway(fetchFn).createPayment({ ...input, simulateStatus: 'approved' });

    expect(result).toEqual({
      gatewayPaymentId: 'payments_abc',
      status: 'pending',
      pixCode: 'SIMULATED_PIX_NOT_PAYABLE_payments_abc',
      simulated: true,
    });

    const [url, init] = fetchFn.mock.calls[0]!;
    expect(url).toBe('https://gateway.test/api/v1/payments');
    expect(init?.method).toBe('POST');
    expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer token-de-teste');
    expect(JSON.parse(init?.body as string)).toMatchObject({
      amount: 39.9,
      currency: 'BRL',
      method: 'pix',
      reference: 'apoia-123',
      status: 'approved',
    });
  });

  it('consulta pagamento por id', async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse(200, { id: 'payments_abc', status: 'approved' }));
    const result = await buildGateway(fetchFn).getPayment('payments_abc', 'apoia-123');
    expect(result.status).toBe('approved');
    expect(fetchFn.mock.calls[0]![0]).toBe('https://gateway.test/api/v1/payments/payments_abc?reference=apoia-123');
  });

  it.each([
    [401, { error: 'invalid_token' }, 'unauthorized'],
    [422, { error: 'invalid_amount' }, 'invalid_request'],
    [429, {}, 'rate_limited'],
    [500, {}, 'unavailable'],
  ])('converte HTTP %i em GatewayError', async (status, body, kind) => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse(status, body));
    const error = await buildGateway(fetchFn).createPayment(input).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(GatewayError);
    expect((error as GatewayError).kind).toBe(kind);
  });

  it('trata falha de rede', async () => {
    const fetchFn = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('fetch failed'));
    await expect(buildGateway(fetchFn).createPayment(input)).rejects.toMatchObject({ kind: 'unavailable' });
  });

  it('rejeita resposta sem id', async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse(201, { status: 'pending' }));
    await expect(buildGateway(fetchFn).createPayment(input)).rejects.toMatchObject({ kind: 'invalid_response' });
  });
});
