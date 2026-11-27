import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Alert, ProgressBar, Spinner } from '../components/ui';
import { api, ApiError } from '../lib/api';
import { formatBRL } from '../lib/format';
import type { Campaign } from '../lib/types';

export function CampaignsPage() {
  const [campaigns, setCampaigns] = useState<Campaign[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .campaigns()
      .then(({ data }) => setCampaigns(data))
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Não foi possível carregar as campanhas.'));
  }, []);

  return (
    <>
      <section className="hero">
        <h1>Pequenas doações, grandes mudanças.</h1>
        <p>Escolha uma causa, doe via PIX em segundos e acompanhe o resultado em tempo real.</p>
      </section>

      {error && <Alert>{error}</Alert>}
      {!campaigns && !error && <Spinner label="Carregando campanhas…" />}

      <div className="grid">
        {campaigns?.map((campaign) => (
          <article key={campaign.id} className="card campaign-card">
            <div className="campaign-emoji" aria-hidden="true">
              {campaign.emoji}
            </div>
            <h2>{campaign.title}</h2>
            <p className="muted small">por {campaign.organizer}</p>
            <p>{campaign.summary}</p>
            <div className="campaign-progress">
              <ProgressBar value={campaign.progress} label={`${campaign.progress}% da meta`} />
              <div className="campaign-numbers">
                <strong>{formatBRL(campaign.raised)}</strong>
                <span className="muted">de {formatBRL(campaign.goal)}</span>
              </div>
              <p className="muted small">
                {campaign.donationsCount} {campaign.donationsCount === 1 ? 'doação' : 'doações'} · {campaign.progress}%
              </p>
            </div>
            <Link to={`/campanhas/${campaign.id}/doar`} className="btn btn-primary btn-block">
              Quero apoiar
            </Link>
          </article>
        ))}
      </div>
    </>
  );
}
