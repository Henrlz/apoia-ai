import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Alert, Spinner, StatusBadge } from '../components/ui';
import { api, ApiError } from '../lib/api';
import { formatBRL, formatDateTime } from '../lib/format';
import type { Payment } from '../lib/types';

export function HistoryPage() {
  const [payments, setPayments] = useState<Payment[] | null>(null);
  const [totalApproved, setTotalApproved] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .payments()
      .then(({ data, summary }) => {
        setPayments(data);
        setTotalApproved(summary.totalApproved);
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Não foi possível carregar o histórico.'));
  }, []);

  if (error) return <Alert>{error}</Alert>;
  if (!payments) return <Spinner label="Carregando suas doações…" />;

  return (
    <>
      <div className="page-header">
        <h1>Minhas doações</h1>
        <div className="stat">
          <span className="muted small">Total doado (aprovado)</span>
          <strong>{formatBRL(totalApproved)}</strong>
        </div>
      </div>

      {payments.length === 0 ? (
        <div className="card empty">
          <p>Você ainda não fez nenhuma doação.</p>
          <Link to="/" className="btn btn-primary">
            Conhecer as campanhas
          </Link>
        </div>
      ) : (
        <ul className="history">
          {payments.map((payment) => (
            <li key={payment.id}>
              <Link to={`/pagamentos/${payment.id}`} className="card history-item">
                <span className="history-emoji" aria-hidden="true">
                  {payment.campaign.emoji}
                </span>
                <span className="history-main">
                  <strong>{payment.campaign.title}</strong>
                  <span className="muted small">{formatDateTime(payment.createdAt)}</span>
                </span>
                <span className="history-side">
                  <strong>{formatBRL(payment.amount)}</strong>
                  <StatusBadge status={payment.status} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
