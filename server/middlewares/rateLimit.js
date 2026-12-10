import rateLimit from 'express-rate-limit';
import { getClientIp } from './ipFilter.js';

export const apiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutos
  max: 600,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => getClientIp(req),
  message: { error: 'Muitas requisições. Aguarde alguns instantes e tente novamente.' },
});

export const loginRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutos
  max: 10,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => getClientIp(req),
  message: {
    error: 'Muitas tentativas de login a partir deste endereço. Aguarde 15 minutos.',
  },
});

export const refreshRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => getClientIp(req),
  message: { error: 'Muitas renovações de sessão. Tente novamente em breve.' },
});

export const notificationSendRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => getClientIp(req),
  message: { error: 'Limite de disparos de notificação atingido. Aguarde alguns minutos.' },
});
