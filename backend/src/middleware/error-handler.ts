import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../errors.js';
import type { Logger } from '../logger.js';

interface ErrorBody {
  error: { code: string; message: string; details?: unknown };
}

/**
 * Converte qualquer erro em uma resposta JSON padronizada:
 * `{ "error": { "code", "message", "details"? } }`.
 * Erros inesperados viram 500 sem vazar stack trace ou detalhes internos.
 */
export function errorHandler(logger: Logger): ErrorRequestHandler {
  return (err, req, res, _next) => {
    if (err instanceof AppError) {
      const body: ErrorBody = { error: { code: err.code, message: err.message } };
      if (err.details !== undefined) body.error.details = err.details;
      res.status(err.statusCode).json(body);
      return;
    }

    if (err instanceof ZodError) {
      res.status(400).json({
        error: {
          code: 'validation_error',
          message: 'Alguns campos estão inválidos',
          details: err.issues.map((issue) => ({
            field: issue.path.join('.'),
            message: issue.message,
          })),
        },
      } satisfies ErrorBody);
      return;
    }

    // Erros do body-parser do Express (JSON malformado, corpo grande demais).
    if (err && typeof err === 'object' && 'type' in err) {
      if (err.type === 'entity.parse.failed') {
        res.status(400).json({ error: { code: 'invalid_json', message: 'JSON inválido no corpo da requisição' } });
        return;
      }
      if (err.type === 'entity.too.large') {
        res.status(413).json({ error: { code: 'payload_too_large', message: 'Corpo da requisição grande demais' } });
        return;
      }
    }

    logger.error('Erro não tratado', {
      method: req.method,
      path: req.path,
      error: err instanceof Error ? err.message : String(err),
      stack: err instanceof Error ? err.stack : undefined,
    });
    res.status(500).json({ error: { code: 'internal_error', message: 'Erro interno. Tente novamente mais tarde.' } });
  };
}
