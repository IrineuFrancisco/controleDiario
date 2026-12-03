import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { query, withTransaction } from '../db/pool.js';
import { logAudit } from './audit.js';

export const ACCESS_COOKIE = 'diario_access';
export const REFRESH_COOKIE = 'diario_refresh';

const JWT_ISSUER = 'diario-senai';
const JWT_AUDIENCE = 'diario-senai-web';

const hashToken = (rawToken) =>
  crypto.createHash('sha256').update(String(rawToken)).digest('hex');

export const signAccessToken = (user) =>
  jwt.sign(
    {
      sub: user.id,
      username: user.username,
      nome: user.nome,
      mustChangePassword: Boolean(user.must_change_password),
    },
    env.JWT_SECRET,
    {
      algorithm: 'HS256',
      expiresIn: env.JWT_ACCESS_TTL,
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      jwtid: crypto.randomUUID(),
    },
  );

export const verifyAccessToken = (token) =>
  jwt.verify(token, env.JWT_SECRET, {
    algorithms: ['HS256'],
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
  });

export const issueTokenPair = async ({ user, ip = '', userAgent = '', familyId = null }) => {
  const accessToken = signAccessToken(user);
  const refreshToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(refreshToken);
  const family = familyId || crypto.randomUUID();
  const expiresAt = new Date(Date.now() + env.JWT_REFRESH_TTL_HOURS * 60 * 60 * 1000);

  await query(
    `INSERT INTO diario_refresh_tokens
       (id, user_id, token_hash, family_id, expires_at, ip_address, user_agent)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      crypto.randomUUID(),
      user.id,
      tokenHash,
      family,
      expiresAt.toISOString(),
      String(ip || '').slice(0, 64),
      String(userAgent || '').slice(0, 255),
    ],
  );

  return { accessToken, refreshToken, familyId: family };
};

export const rotateRefreshToken = async ({ rawToken, ip = '', userAgent = '' }) => {
  if (!rawToken) return null;
  const tokenHash = hashToken(rawToken);

  return withTransaction(async (client) => {
    const res = await client.query(
      `SELECT rt.*, u.username, u.nome, u.must_change_password, u.ativo
       FROM diario_refresh_tokens rt
       JOIN diario_usuarios u ON u.id = rt.user_id
       WHERE rt.token_hash = $1
       FOR UPDATE`,
      [tokenHash],
    );

    const record = res.rows[0];
    if (!record) return null;

    // Detecção de reuso de refresh token já revogado -> revoga toda a família
    if (record.revoked_at) {
      await client.query(
        `UPDATE diario_refresh_tokens
         SET revoked_at = NOW()
         WHERE family_id = $1 AND revoked_at IS NULL`,
        [record.family_id],
      );
      await logAudit({
        userId: record.user_id,
        username: record.username,
        action: 'REFRESH_TOKEN_REUSE_DETECTED',
        details: { familyId: record.family_id },
        ip,
      });
      return { reused: true };
    }

    if (!record.ativo || new Date(record.expires_at).getTime() <= Date.now()) {
      await client.query(
        `UPDATE diario_refresh_tokens SET revoked_at = NOW() WHERE id = $1`,
        [record.id],
      );
      return null;
    }

    // Revoga o token atual e emite o próximo na mesma família
    await client.query(
      `UPDATE diario_refresh_tokens SET revoked_at = NOW() WHERE id = $1`,
      [record.id],
    );

    const user = {
      id: record.user_id,
      username: record.username,
      nome: record.nome,
      must_change_password: record.must_change_password,
    };

    const accessToken = signAccessToken(user);
    const nextRefreshToken = crypto.randomBytes(32).toString('hex');
    const nextHash = hashToken(nextRefreshToken);
    const expiresAt = new Date(Date.now() + env.JWT_REFRESH_TTL_HOURS * 60 * 60 * 1000);

    await client.query(
      `INSERT INTO diario_refresh_tokens
         (id, user_id, token_hash, family_id, expires_at, ip_address, user_agent)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        crypto.randomUUID(),
        user.id,
        nextHash,
        record.family_id,
        expiresAt.toISOString(),
        String(ip || '').slice(0, 64),
        String(userAgent || '').slice(0, 255),
      ],
    );

    return {
      reused: false,
      user,
      accessToken,
      refreshToken: nextRefreshToken,
    };
  });
};

export const revokeRefreshToken = async (rawToken) => {
  if (!rawToken) return;
  const tokenHash = hashToken(rawToken);
  await query(
    `UPDATE diario_refresh_tokens
     SET revoked_at = NOW()
     WHERE token_hash = $1 AND revoked_at IS NULL`,
    [tokenHash],
  );
};

export const revokeAllUserTokens = async (userId) => {
  await query(
    `UPDATE diario_refresh_tokens
     SET revoked_at = NOW()
     WHERE user_id = $1 AND revoked_at IS NULL`,
    [userId],
  );
};

const shouldUseSecureCookie = (req) => {
  if (env.COOKIE_SECURE === 'true') return true;
  if (env.COOKIE_SECURE === 'false') return false;
  return Boolean(req.secure || req.headers['x-forwarded-proto'] === 'https');
};

export const setAuthCookies = (req, res, { accessToken, refreshToken }) => {
  const secure = shouldUseSecureCookie(req);
  const refreshMaxAgeMs = env.JWT_REFRESH_TTL_HOURS * 60 * 60 * 1000;

  res.cookie(ACCESS_COOKIE, accessToken, {
    httpOnly: true,
    secure,
    sameSite: 'strict',
    path: '/api',
    maxAge: 20 * 60 * 1000, // expiração real controlada pelo claim exp do JWT
  });

  res.cookie(REFRESH_COOKIE, refreshToken, {
    httpOnly: true,
    secure,
    sameSite: 'strict',
    path: '/api/auth',
    maxAge: refreshMaxAgeMs,
  });
};

export const clearAuthCookies = (req, res) => {
  const secure = shouldUseSecureCookie(req);
  res.clearCookie(ACCESS_COOKIE, {
    httpOnly: true,
    secure,
    sameSite: 'strict',
    path: '/api',
  });
  res.clearCookie(REFRESH_COOKIE, {
    httpOnly: true,
    secure,
    sameSite: 'strict',
    path: '/api/auth',
  });
};
