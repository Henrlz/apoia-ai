import type { DatabaseSync } from 'node:sqlite';

/** Campanhas fictícias usadas para demonstração. */
const CAMPAIGNS = [
  {
    slug: 'horta-comunitaria',
    title: 'Horta comunitária no Jardim Esperança',
    summary: 'Ferramentas, sementes e irrigação para uma horta que vai abastecer 40 famílias.',
    description:
      'A associação de moradores quer transformar um terreno baldio em uma horta comunitária. ' +
      'As doações compram ferramentas, sementes, adubo orgânico e um sistema simples de irrigação por gotejamento.',
    organizer: 'Associação de Moradores do Jardim Esperança',
    emoji: '🌱',
    goalCents: 500_000,
  },
  {
    slug: 'biblioteca-itinerante',
    title: 'Biblioteca itinerante',
    summary: 'Uma kombi cheia de livros visitando escolas da zona rural todo mês.',
    description:
      'Professores voluntários vão reformar uma kombi e montar um acervo de 1.500 livros infantojuvenis. ' +
      'As doações cobrem a reforma, a compra de livros e o combustível do primeiro ano.',
    organizer: 'Coletivo Leitura Sem Fronteiras',
    emoji: '📚',
    goalCents: 800_000,
  },
  {
    slug: 'abrigo-quatro-patas',
    title: 'Ração e vacinas para o Abrigo Quatro Patas',
    summary: 'Três meses de ração e a campanha de vacinação de 60 cães e gatos resgatados.',
    description:
      'O abrigo cuida hoje de 60 animais resgatados. As doações garantem ração por três meses ' +
      'e a vacinação completa (V10, V4 e antirrábica) de todos os animais.',
    organizer: 'Abrigo Quatro Patas',
    emoji: '🐾',
    goalCents: 300_000,
  },
] as const;

export function seedCampaigns(db: DatabaseSync): void {
  const insert = db.prepare(`
    INSERT OR IGNORE INTO campaigns (slug, title, summary, description, organizer, emoji, goal_cents)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  for (const c of CAMPAIGNS) {
    insert.run(c.slug, c.title, c.summary, c.description, c.organizer, c.emoji, c.goalCents);
  }
}
