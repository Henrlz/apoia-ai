import { Router, type RequestHandler } from 'express';
import { getAuthUser } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { loginSchema, registerSchema } from './auth.schemas.js';
import type { AuthService } from './auth.service.js';

export function createAuthRouter(deps: {
  authService: AuthService;
  requireAuth: RequestHandler;
  rateLimiter: RequestHandler;
}): Router {
  const router = Router();
  const { authService } = deps;

  router.post('/register', deps.rateLimiter, validateBody(registerSchema), async (req, res) => {
    res.status(201).json(await authService.register(req.body));
  });

  router.post('/login', deps.rateLimiter, validateBody(loginSchema), async (req, res) => {
    res.json(await authService.login(req.body));
  });

  router.get('/me', deps.requireAuth, (req, res) => {
    res.json({ user: getAuthUser(req) });
  });

  return router;
}
