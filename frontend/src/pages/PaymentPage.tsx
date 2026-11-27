import QRCode from 'qrcode';
import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import { Alert, Spinner, StatusBadge } from '../components/ui';
import { api, ApiError } from '../lib/api';
import { formatBRL, formatDateTime } from '../lib/format';
import type { Payment } from '../lib/types';

const POLL_INTERVAL_MS = 5_000;
const POLL_TIMEOUT_MS = 10 * 60_000;

export function PaymentPage() {
  const { id = '' } = useParams();
  const [payment, setPayment] = useState<Payment | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pollError, setPollError] = useState(false);
  const startedAt = useRef(Date.now());

  // Busca inicial + polling enquanto o pagamento estiver pendente.
  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function load() {
      try {
        const { data } = await api.payment(id);
        if (cancelled) return;
        setPayment(data);
        setPollError(false);
        if (data.status === 'pending' && Date.now() - startedAt.current < POLL_TIMEOUT_MS) {
          timer = setTimeout(load, POLL_INTERVAL_MS);
        }
      } catch (err) {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 404) {
          setError('Pagamento não encontrado.');
          return;
        }
        // Erro temporário: mantém o último status e tenta de novo.
        setPollError(true);
        timer = setTimeout(load, POLL_INTERVAL_MS * 2);
      }
    }

    load();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [id]);

  if (error) {
    return (
      <>
        <Alert>{error}</Alert>
        <Link to="/historico">← Ver minhas doações</Link>
      </>
    );
  }
  if (!payment) return <Spinner label="Carregando pagamento…" />;

  return (
    <div className="payment-wrap">
      <section className="card payment-card">
        <p className="muted small">
          {payment.campaign.emoji} {payment.campaign.title}
        </p>
        <h1 className="amount">{formatBRL(payment.amount)}</h1>
        <StatusBadge status={payment.status} />

        {pollError && <Alert kind="info">Sem conexão com o servidor. Tentando novamente…</Alert>}

        <StatusMessage payment={payment} />

        {payment.status === 'pending' && payment.pixCode && <PixBox code={payment.pixCode} />}

        <dl className="details">
          <dt>Criado em</dt>
          <dd>{formatDateTime(payment.createdAt)}</dd>
          <dt>Atualizado em</dt>
          <dd>{formatDateTime(payment.updatedAt)}</dd>
          <dt>Método</dt>
          <dd>PIX</dd>
          {payment.message && (
            <>
              <dt>Mensagem</dt>
              <dd>“{payment.message}”</dd>
            </>
          )}
          <dt>ID do pagamento</dt>
          <dd className="mono">{payment.id}</dd>
          {payment.gatewayPaymentId && (
            <>
              <dt>ID no gateway</dt>
              <dd className="mono">{payment.gatewayPaymentId}</dd>
            </>
          )}
        </dl>

        <div className="actions">
          <Link to={`/campanhas/${payment.campaign.id}/doar`} className="btn btn-secondary">
            {payment.status === 'approved' ? 'Doar novamente' : 'Fazer nova doação'}
          </Link>
          <Link to="/historico" className="btn btn-ghost">
            Minhas doações
          </Link>
        </div>
      </section>

      {payment.status === 'pending' && payment.gatewayPaymentId && (
        <details className="card dev-box">
          <summary>Ambiente de testes: como confirmar este pagamento</summary>
          <p className="small">
            O PIX gerado no staging é simulado e não pode ser pago. Para simular a confirmação do gateway, envie um
            webhook assinado (com <code>JUNTOSEFAZ_WEBHOOK_SECRET</code> configurado):
          </p>
          <pre className="mono small">
            cd backend{'\n'}npm run webhook:simulate -- {payment.gatewayPaymentId} approved
          </pre>
          <p className="small muted">Esta página consulta o status automaticamente a cada 5 segundos.</p>
        </details>
      )}
    </div>
  );
}

function StatusMessage({ payment }: { payment: Payment }) {
  switch (payment.status) {
    case 'pending':
      return (
        <div className="status-message">
          <Spinner label="Aguardando a confirmação do pagamento…" />
          <p className="muted small">Pague com o código PIX abaixo. Esta página atualiza sozinha.</p>
        </div>
      );
    case 'approved':
      return (
        <Alert kind="success">
          <strong>Obrigado pelo apoio! 🎉</strong> Sua doação foi confirmada e já conta para a meta da campanha.
        </Alert>
      );
    case 'declined':
      return <Alert>O pagamento foi recusado. Nenhum valor foi cobrado. Você pode tentar novamente.</Alert>;
    case 'failed':
      return (
        <Alert>
          Não foi possível processar o pagamento.
          {payment.errorMessage && <span className="block small">Detalhe: {payment.errorMessage}</span>}
        </Alert>
      );
    case 'expired':
      return <Alert kind="info">O código PIX expirou. Gere uma nova doação.</Alert>;
    case 'cancelled':
      return <Alert kind="info">Este pagamento foi cancelado.</Alert>;
    case 'refunded':
      return <Alert kind="info">Esta doação foi estornada.</Alert>;
  }
}

function PixBox({ code }: { code: string }) {
  const [qr, setQr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    QRCode.toDataURL(code, { margin: 1, width: 220 })
      .then(setQr)
      .catch(() => setQr(null));
  }, [code]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="pix-box">
      {qr && <img src={qr} alt="QR Code PIX" width={220} height={220} className="qr" />}
      <label htmlFor="pix-code" className="small">
        PIX copia e cola
      </label>
      <div className="copy-row">
        <input id="pix-code" readOnly value={code} className="mono" onFocus={(e) => e.target.select()} />
        <button type="button" className="btn btn-secondary btn-sm" onClick={copy}>
          {copied ? 'Copiado!' : 'Copiar'}
        </button>
      </div>
    </div>
  );
}
