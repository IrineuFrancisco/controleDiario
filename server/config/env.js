import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  HOST: z.string().min(1).default('0.0.0.0'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL é obrigatória'),
  JWT_SECRET: z
    .string()
    .min(32, 'JWT_SECRET deve ter pelo menos 32 caracteres aleatórios'),
  JWT_ACCESS_TTL: z.string().min(2).default('15m'),
  JWT_REFRESH_TTL_HOURS: z.coerce.number().int().min(1).max(168).default(8),
  APP_ORIGIN: z.string().default(''),
  TRUST_PROXY: z.string().default('1'),
  COOKIE_SECURE: z.enum(['auto', 'true', 'false']).default('auto'),
  ALLOWED_IPS: z.string().default(''),
  DEFAULT_INSTRUCTOR_PASSWORD: z.string().min(6).default('Senai@2027!'),

  // Notificações por e-mail (disabled | resend | smtp | mock)
  MAIL_PROVIDER: z.enum(['disabled', 'resend', 'smtp', 'mock']).default('disabled'),
  MAIL_FROM: z.string().default('Diário de Classe <noreply@localhost>'),
  RESEND_API_KEY: z.string().default(''),
  SMTP_HOST: z.string().default(''),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  SMTP_SECURE: z.string().default('false'),
  SMTP_USER: z.string().default(''),
  SMTP_PASS: z.string().default(''),

  NOTIFY_RISK_THRESHOLD_PCT: z.coerce.number().int().min(1).max(100).default(50),
  NOTIFY_AUTO_ENABLED: z.string().default('false'),
  NOTIFY_AUTO_HOUR: z.coerce.number().int().min(0).max(23).default(22),
  NOTIFY_TIMEZONE: z.string().default('America/Sao_Paulo'),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('[Configuração inválida]');
  for (const issue of parsed.error.issues) {
    console.error(`  - ${issue.path.join('.')}: ${issue.message}`);
  }
  process.exit(1);
}

const raw = parsed.data;

if (
  raw.NODE_ENV === 'production' &&
  (raw.JWT_SECRET.includes('TROQUE_POR') || raw.JWT_SECRET.includes('dev-secret'))
) {
  console.error(
    '[Segurança] JWT_SECRET não pode usar valor de exemplo em produção. Gere um segredo com: openssl rand -hex 48',
  );
  process.exit(1);
}

const parseTrustProxy = (value) => {
  const clean = String(value).trim().toLowerCase();
  if (clean === 'true') return true;
  if (clean === 'false' || clean === '0' || clean === '') return false;
  const asNum = Number(clean);
  return Number.isInteger(asNum) && asNum >= 0 ? asNum : 1;
};

export const env = {
  ...raw,
  isProd: raw.NODE_ENV === 'production',
  trustProxy: parseTrustProxy(raw.TRUST_PROXY),
  allowedOrigins: raw.APP_ORIGIN.split(',')
    .map((s) => s.trim().replace(/\/$/, ''))
    .filter(Boolean),
  allowedIps: raw.ALLOWED_IPS.split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  smtpSecure: String(raw.SMTP_SECURE).trim().toLowerCase() === 'true',
  notifyAutoEnabled: String(raw.NOTIFY_AUTO_ENABLED).trim().toLowerCase() === 'true',
};
