import { ZodError } from 'zod';
import { env } from '../config/env.js';

export const errorHandler = (err, req, res, _next) => {
  if (err instanceof ZodError) {
    return res.status(400).json({
      error: err.issues[0]?.message || 'Dados de entrada inválidos.',
      details: env.isProd ? undefined : err.issues,
    });
  }

  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'JSON inválido no corpo da requisição.' });
  }

  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Payload muito grande.' });
  }

  console.error('[Erro API]', err);
  return res.status(err?.status || 500).json({
    error: env.isProd ? 'Erro interno no servidor.' : err?.message || 'Erro interno no servidor.',
  });
};
