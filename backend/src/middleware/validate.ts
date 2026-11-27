import type { NextFunction, Request, Response } from 'express';
import type { ZodTypeAny } from 'zod';

/**
 * Valida (e normaliza) o corpo da requisição com um schema zod.
 * Em caso de erro, o ZodError segue para o errorHandler, que responde 400.
 */
export function validateBody(schema: ZodTypeAny) {
  return (req: Request, _res: Response, next: NextFunction) => {
    req.body = schema.parse(req.body ?? {});
    next();
  };
}
