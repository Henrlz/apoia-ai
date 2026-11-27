import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Alert, Field, ProgressBar, Spinner } from '../components/ui';
import { api, ApiError } from '../lib/api';
import { formatBRL, parseAmount } from '../lib/format';
import type { Campaign, PublicConfig, SimulatableStatus } from '../lib/types';

const QUICK_AMOUNTS = [10, 25, 50, 100];
const MIN = 5;
const MAX = 10_000;

const SCENARIOS: { value: SimulatableStatus | ''; label: string }[] = [
  { value: '', label: 'Padrão do gateway (fica pendente)' },
  { value: 'approved', label: 'Pagamento aprovado' },
  { value: 'pending', label: 'Aguardando pagamento' },
  { value: 'declined', label: 'Pagamento recusado' },
  { value: 'failed', label: 'Falha no processamento' },
];

export function DonatePage() {
  const { id } = useParams();
  const campaignId = Number(id);
  const navigate = useNavigate();

  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [amountText, setAmountText] = useState('25,00');
  const [message, setMessage] = useState('');
  const [scenario, setScenario] = useState<SimulatableStatus | ''>('approved');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!Number.isInteger(campaignId) || campaignId <= 0) {
      setLoadError('Campanha não encontrada.');
      return;
    }
    Promise.all([api.campaign(campaignId), api.config()])
      .then(([campaignRes, configRes]) => {
        setCampaign(campaignRes.data);
        setConfig(configRes);
      })
      .catch((err) => setLoadError(err instanceof ApiError ? err.message : 'Não foi possível carregar a campanha.'));
  }, [campaignId]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    const amount = parseAmount(amountText);
    const errors: Record<string, string> = {};
    if (Number.isNaN(amount)) errors.amount = 'Digite um valor válido, ex.: 25,00';
    else if (amount < MIN) errors.amount = `O valor mínimo é ${formatBRL(MIN)}`;
    else if (amount > MAX) errors.amount = `O valor máximo é ${formatBRL(MAX)}`;
    if (message.length > 140) errors.message = 'A mensagem pode ter no máximo 140 caracteres';
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    try {
      const { data } = await api.createPayment({
        campaignId,
        amount,
        message: message.trim() || undefined,
        simulateStatus: config?.allowSimulation && scenario ? scenario : undefined,
      });
      navigate(`/pagamentos/${data.id}`);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        setFieldErrors(err.fieldErrors);
      } else {
        setError('Algo deu errado. Tente novamente.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (loadError) {
    return (
      <>
        <Alert>{loadError}</Alert>
        <Link to="/">← Voltar para as campanhas</Link>
      </>
    );
  }
  if (!campaign || !config) return <Spinner />;

  return (
    <div className="two-col">
      <section className="card">
        <div className="campaign-emoji" aria-hidden="true">
          {campaign.emoji}
        </div>
        <h1>{campaign.title}</h1>
        <p className="muted small">por {campaign.organizer}</p>
        <p>{campaign.description}</p>
        <ProgressBar value={campaign.progress} label={`${campaign.progress}% da meta`} />
        <p className="campaign-numbers">
          <strong>{formatBRL(campaign.raised)}</strong>
          <span className="muted">de {formatBRL(campaign.goal)}</span>
        </p>
      </section>

      <form className="card form" onSubmit={handleSubmit} noValidate>
        <h2>Sua doação</h2>
        {error && <Alert>{error}</Alert>}

        <div className="chips" role="group" aria-label="Valores sugeridos">
          {QUICK_AMOUNTS.map((value) => {
            const selected = parseAmount(amountText) === value;
            return (
              <button
                key={value}
                type="button"
                className={`chip${selected ? ' chip-selected' : ''}`}
                aria-pressed={selected}
                onClick={() => setAmountText(value.toFixed(2).replace('.', ','))}
              >
                {formatBRL(value)}
              </button>
            );
          })}
        </div>

        <Field label="Valor (R$)" htmlFor="amount" error={fieldErrors.amount} hint={`Entre ${formatBRL(MIN)} e ${formatBRL(MAX)}`}>
          <input
            id="amount"
            inputMode="decimal"
            value={amountText}
            onChange={(e) => setAmountText(e.target.value)}
            aria-invalid={Boolean(fieldErrors.amount)}
          />
        </Field>

        <Field label="Mensagem de apoio (opcional)" htmlFor="message" error={fieldErrors.message} hint={`${message.length}/140`}>
          <textarea id="message" rows={3} maxLength={140} value={message} onChange={(e) => setMessage(e.target.value)} />
        </Field>

        {config.allowSimulation && (
          <Field
            label="Cenário de teste"
            htmlFor="scenario"
            error={fieldErrors.simulateStatus}
            hint={`Ambiente ${config.environment === 'mock' ? 'local (mock)' : 'staging do Juntos Se Faz'}: escolha como o gateway deve responder.`}
          >
            <select id="scenario" value={scenario} onChange={(e) => setScenario(e.target.value as SimulatableStatus | '')}>
              {SCENARIOS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </Field>
        )}

        <button className="btn btn-primary btn-block" disabled={submitting}>
          {submitting ? 'Gerando cobrança PIX…' : 'Doar com PIX'}
        </button>
        <p className="muted small center">Pagamento processado pelo gateway Juntos Se Faz.</p>
      </form>
    </div>
  );
}
