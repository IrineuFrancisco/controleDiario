import { env } from '../config/env.js';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

const extractOrigin = (value) => {
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
};

export const csrfProtection = (req, res, next) => {
  if (!MUTATING_METHODS.has(req.method)) return next();

  const originHeader = req.headers.origin;
  const refererHeader = req.headers.referer;

  const allowed = new Set(env.allowedOrigins);
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  if (host) {
    allowed.add(`https://${host}`);
    allowed.add(`http://${host}`);
  }

  if (originHeader) {
    const cleanOrigin = originHeader.replace(/\/$/, '');
    if (!allowed.has(cleanOrigin)) {
      return res.status(403).json({ error: 'Origem da requisição não autorizada (CSRF).' });
    }
    return next();
  }

  if (refererHeader) {
    const refOrigin = extractOrigin(refererHeader);
    if (!refOrigin || !allowed.has(refOrigin)) {
      return res.status(403).json({ error: 'Referer da requisição não autorizado (CSRF).' });
    }
    return next();
  }

  // Requisições sem Origin/Referer em navegadores são bloqueadas por SameSite=Strict;
  // ainda assim exigimos Content-Type JSON ou X-Requested-With para mutações com corpo.
  const hasBody = Number(req.headers['content-length'] || 0) > 0;
  const contentType = String(req.headers['content-type'] || '').toLowerCase();
  if (hasBody && !contentType.includes('application/json')) {
    return res.status(415).json({ error: 'Content-Type deve ser application/json.' });
  }

  return next();
};
