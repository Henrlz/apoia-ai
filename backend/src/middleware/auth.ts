import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../errors.js';
import type { AuthService, AuthUser } from '../modules/auth/auth.service.js';

/** Exige `Authorization: Bearer <jwt>` válido e popula `req.user`. */
export function requireAuth(authService: AuthService) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const header = req.headers.authorization ?? '';
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) {
      throw new AppError(401, 'unauthorized', 'Faça login para continuar');
    }
    req.user = authService.verifyToken(token);
    next();
  };
}

export function getAuthUser(req: Request): AuthUser {
  if (!req.user) {
    throw new AppError(401, 'unauthorized', 'Faça login para continuar');
  }
  return req.user;
}
