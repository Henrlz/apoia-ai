import { Router } from 'express';
import { z } from 'zod';
import { AppError } from '../../errors.js';
import { toCampaignDto, type CampaignsRepository } from './campaigns.repository.js';

const idParam = z.coerce.number().int().positive();

export function createCampaignsRouter(campaigns: CampaignsRepository): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    res.json({ data: campaigns.listActive().map(toCampaignDto) });
  });

  router.get('/:id', (req, res) => {
    const id = idParam.safeParse(req.params.id);
    const campaign = id.success ? campaigns.findById(id.data) : undefined;
    if (!campaign || !campaign.active) {
      throw new AppError(404, 'campaign_not_found', 'Campanha não encontrada');
    }
    res.json({ data: toCampaignDto(campaign) });
  });

  return router;
}
