import type { Database } from '../../db/database.js';

export interface CampaignRow {
  id: number;
  slug: string;
  title: string;
  summary: string;
  description: string;
  organizer: string;
  emoji: string;
  goal_cents: number;
  active: number;
  created_at: string;
  raised_cents: number;
  donations_count: number;
}

// O valor arrecadado considera apenas pagamentos aprovados.
const SELECT_WITH_TOTALS = `
  SELECT c.*,
         COALESCE(SUM(CASE WHEN p.status = 'approved' THEN p.amount_cents END), 0) AS raised_cents,
         COUNT(CASE WHEN p.status = 'approved' THEN 1 END)                         AS donations_count
    FROM campaigns c
    LEFT JOIN payments p ON p.campaign_id = c.id
`;

export class CampaignsRepository {
  constructor(private readonly db: Database) {}

  listActive(): CampaignRow[] {
    return this.db
      .prepare(`${SELECT_WITH_TOTALS} WHERE c.active = 1 GROUP BY c.id ORDER BY c.id`)
      .all() as unknown as CampaignRow[];
  }

  findById(id: number): CampaignRow | undefined {
    return this.db.prepare(`${SELECT_WITH_TOTALS} WHERE c.id = ? GROUP BY c.id`).get(id) as
      | CampaignRow
      | undefined;
  }
}

export function toCampaignDto(row: CampaignRow) {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    summary: row.summary,
    description: row.description,
    organizer: row.organizer,
    emoji: row.emoji,
    goal: row.goal_cents / 100,
    raised: row.raised_cents / 100,
    donationsCount: row.donations_count,
    progress: Math.min(100, Math.round((row.raised_cents / row.goal_cents) * 100)),
  };
}
