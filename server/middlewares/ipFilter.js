import { env } from '../config/env.js';

export const getClientIp = (req) => {
  const cfIp = env.trustProxy ? req.headers['cf-connecting-ip'] : null;
  const raw = String(cfIp || req.ip || req.socket?.remoteAddress || '').trim();
  return raw.startsWith('::ffff:') ? raw.slice(7) : raw;
};

export const ipFilterMiddleware = (req, res, next) => {
  if (env.allowedIps.length === 0) return next();
  const ip = getClientIp(req);
  if (ip === '127.0.0.1' || ip === '::1' || env.allowedIps.includes(ip)) {
    return next();
  }
  return res.status(403).json({
    error: 'Acesso restrito aos computadores autorizados.',
  });
};
