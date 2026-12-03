import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool.js';
import {
  hashPassword,
  verifyPassword,
  isLegacyHash,
  validatePasswordStrength,
} from '../security/password.js';
import {
  REFRESH_COOKIE,
  issueTokenPair,
  rotateRefreshToken,
  revokeRefreshToken,
  revokeAllUserTokens,
  setAuthCookies,
  clearAuthCookies,
} from '../security/jwt.js';
import { logAudit } from '../security/audit.js';
import { requireAuth } from '../middlewares/auth.js';
import { getClientIp } from '../middlewares/ipFilter.js';
import { loginRateLimiter, refreshRateLimiter } from '../middlewares/rateLimit.js';

const router = Router();

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;

const loginSchema = z.object({
  username: z.string().trim().email('Informe um e-mail válido.').max(150),
  password: z.string().min(1, 'Informe a senha.').max(128),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Informe a senha atual.').max(128),
  newPassword: z.string().min(10, 'A nova senha deve ter pelo menos 10 caracteres.').max(128),
});

const toPublicUser = (u) => ({
  id: u.id,
  username: u.username,
  nome: u.nome,
  mustChangePassword: Boolean(u.must_change_password),
});

router.post('/login', loginRateLimiter, async (req, res, next) => {
  try {
    const { username, password } = loginSchema.parse(req.body);
    const cleanUser = username.toLowerCase();
    const ip = getClientIp(req);
    const userAgent = req.headers['user-agent'] || '';

    const { rows } = await query(
      'SELECT * FROM diario_usuarios WHERE username = $1 AND ativo = TRUE',
      [cleanUser],
    );
    const user = rows[0];

    if (user?.locked_until && new Date(user.locked_until).getTime() > Date.now()) {
      const minsLeft = Math.ceil((new Date(user.locked_until).getTime() - Date.now()) / 60_000);
      await logAudit({
        userId: user.id,
        username: user.username,
        action: 'LOGIN_BLOCKED_LOCKOUT',
        details: { minsLeft },
        ip,
      });
      return res.status(429).json({
        error: `Conta temporariamente bloqueada por excesso de tentativas. Aguarde ${minsLeft} minuto(s).`,
      });
    }

    const passwordValid = user ? verifyPassword(password, user.password_hash) : false;

    if (!user || !passwordValid) {
      if (user) {
        const nextAttempts = (user.failed_login_attempts || 0) + 1;
        const shouldLock = nextAttempts >= MAX_FAILED_ATTEMPTS;
        await query(
          `UPDATE diario_usuarios
           SET failed_login_attempts = $1,
               locked_until = $2,
               updated_at = NOW()
           WHERE id = $3`,
          [
            shouldLock ? 0 : nextAttempts,
            shouldLock ? new Date(Date.now() + LOCKOUT_MINUTES * 60_000).toISOString() : null,
            user.id,
          ],
        );
      }

      await logAudit({
        userId: user?.id || null,
        username: cleanUser,
        action: 'LOGIN_FAILED',
        ip,
      });
      return res.status(401).json({ error: 'Usuário ou senha inválidos.' });
    }

    // Zera tentativas e atualiza hash legado automaticamente
    const upgradedHash = isLegacyHash(user.password_hash) ? hashPassword(password) : user.password_hash;
    await query(
      `UPDATE diario_usuarios
       SET failed_login_attempts = 0,
           locked_until = NULL,
           password_hash = $1,
           updated_at = NOW()
       WHERE id = $2`,
      [upgradedHash, user.id],
    );

    const tokens = await issueTokenPair({ user, ip, userAgent });
    setAuthCookies(req, res, tokens);

    await logAudit({
      userId: user.id,
      username: user.username,
      action: 'LOGIN_SUCCESS',
      ip,
    });

    return res.json({ user: toPublicUser(user) });
  } catch (err) {
    return next(err);
  }
});

router.post('/refresh', refreshRateLimiter, async (req, res, next) => {
  try {
    const rawRefresh = req.cookies?.[REFRESH_COOKIE];
    if (!rawRefresh) {
      clearAuthCookies(req, res);
      return res.status(401).json({ error: 'Sessão expirada.', code: 'AUTH_REQUIRED' });
    }

    const ip = getClientIp(req);
    const userAgent = req.headers['user-agent'] || '';
    const rotated = await rotateRefreshToken({ rawToken: rawRefresh, ip, userAgent });

    if (!rotated || rotated.reused) {
      clearAuthCookies(req, res);
      return res.status(401).json({
        error: rotated?.reused
          ? 'Sessão encerrada por motivo de segurança. Faça login novamente.'
          : 'Sessão expirada.',
        code: 'AUTH_REQUIRED',
      });
    }

    setAuthCookies(req, res, {
      accessToken: rotated.accessToken,
      refreshToken: rotated.refreshToken,
    });

    return res.json({ authenticated: true, user: toPublicUser(rotated.user) });
  } catch (err) {
    return next(err);
  }
});

router.post('/logout', async (req, res, next) => {
  try {
    const rawRefresh = req.cookies?.[REFRESH_COOKIE];
    if (rawRefresh) {
      await revokeRefreshToken(rawRefresh);
    }
    clearAuthCookies(req, res);
    await logAudit({
      userId: req.user?.id || null,
      username: req.user?.username || null,
      action: 'LOGOUT',
      ip: getClientIp(req),
    });
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const { rows } = await query(
      'SELECT id, username, nome, must_change_password FROM diario_usuarios WHERE id = $1 AND ativo = TRUE',
      [req.user.id],
    );
    const user = rows[0];
    if (!user) {
      clearAuthCookies(req, res);
      return res.status(401).json({ authenticated: false, code: 'AUTH_REQUIRED' });
    }
    return res.json({
      authenticated: true,
      user: toPublicUser(user),
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/change-password', requireAuth, async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = changePasswordSchema.parse(req.body);
    const strength = validatePasswordStrength(newPassword);
    if (!strength.valid) {
      return res.status(400).json({ error: strength.reason });
    }

    if (currentPassword === newPassword) {
      return res.status(400).json({ error: 'A nova senha deve ser diferente da senha atual.' });
    }

    const { rows } = await query(
      'SELECT * FROM diario_usuarios WHERE id = $1 AND ativo = TRUE',
      [req.user.id],
    );
    const user = rows[0];
    if (!user || !verifyPassword(currentPassword, user.password_hash)) {
      return res.status(400).json({ error: 'Senha atual incorreta.' });
    }

    const nextHash = hashPassword(newPassword);
    await query(
      `UPDATE diario_usuarios
       SET password_hash = $1,
           must_change_password = FALSE,
           failed_login_attempts = 0,
           locked_until = NULL,
           updated_at = NOW()
       WHERE id = $2`,
      [nextHash, user.id],
    );

    // Revoga todas as sessões anteriores e emite nova sessão limpa
    await revokeAllUserTokens(user.id);
    const updatedUser = { ...user, must_change_password: false };
    const tokens = await issueTokenPair({
      user: updatedUser,
      ip: getClientIp(req),
      userAgent: req.headers['user-agent'] || '',
    });
    setAuthCookies(req, res, tokens);

    await logAudit({
      userId: user.id,
      username: user.username,
      action: 'PASSWORD_CHANGED',
      ip: getClientIp(req),
    });

    return res.json({ ok: true, user: toPublicUser(updatedUser) });
  } catch (err) {
    return next(err);
  }
});

export default router;
