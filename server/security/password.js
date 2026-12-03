import crypto from 'node:crypto';

const SCRYPT_PARAMS = {
  N: 32768,
  r: 8,
  p: 1,
  keylen: 64,
  maxmem: 64 * 1024 * 1024,
};

export const hashPassword = (plain) => {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto
    .scryptSync(String(plain), salt, SCRYPT_PARAMS.keylen, {
      N: SCRYPT_PARAMS.N,
      r: SCRYPT_PARAMS.r,
      p: SCRYPT_PARAMS.p,
      maxmem: SCRYPT_PARAMS.maxmem,
    })
    .toString('hex');
  return `scrypt$${SCRYPT_PARAMS.N}$${SCRYPT_PARAMS.r}$${SCRYPT_PARAMS.p}$${salt}$${derived}`;
};

export const verifyPassword = (plain, storedHash) => {
  const value = String(storedHash || '');
  if (!value) return false;

  // Formato endurecido: scrypt$N$r$p$salt$keyHex
  if (value.startsWith('scrypt$')) {
    const parts = value.split('$');
    if (parts.length !== 6) return false;
    const [, nStr, rStr, pStr, salt, keyHex] = parts;
    const N = Number(nStr);
    const r = Number(rStr);
    const p = Number(pStr);
    if (!salt || !keyHex || !N || !r || !p) return false;
    const expected = Buffer.from(keyHex, 'hex');
    const derived = crypto.scryptSync(String(plain), salt, expected.length, {
      N,
      r,
      p,
      maxmem: 128 * 1024 * 1024,
    });
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  }

  // Compatibilidade com hashes legados migrados do SQLite: salt:keyHex
  const [salt, keyHex] = value.split(':');
  if (!salt || !keyHex) return false;
  const expected = Buffer.from(keyHex, 'hex');
  const derived = crypto.scryptSync(String(plain), salt, expected.length);
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
};

export const isLegacyHash = (storedHash) => !String(storedHash || '').startsWith('scrypt$');

export const validatePasswordStrength = (password) => {
  const value = String(password || '');
  if (value.length < 10) {
    return { valid: false, reason: 'A senha deve ter pelo menos 10 caracteres.' };
  }
  if (value.length > 128) {
    return { valid: false, reason: 'A senha deve ter no máximo 128 caracteres.' };
  }
  if (!/[a-z]/.test(value)) {
    return { valid: false, reason: 'A senha deve conter pelo menos uma letra minúscula.' };
  }
  if (!/[A-Z]/.test(value)) {
    return { valid: false, reason: 'A senha deve conter pelo menos uma letra maiúscula.' };
  }
  if (!/[0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?`~]/.test(value)) {
    return { valid: false, reason: 'A senha deve conter pelo menos um número ou símbolo.' };
  }
  return { valid: true };
};
