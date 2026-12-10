import crypto from 'node:crypto';
import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

let smtpTransporter = null;

export const isMailerConfigured = () => {
  if (env.MAIL_PROVIDER === 'mock') return true;
  if (env.MAIL_PROVIDER === 'resend') {
    return Boolean(env.RESEND_API_KEY && env.MAIL_FROM);
  }
  if (env.MAIL_PROVIDER === 'smtp') {
    return Boolean(env.SMTP_HOST && env.MAIL_FROM);
  }
  return false;
};

export const getMailerStatus = () => ({
  configured: isMailerConfigured(),
  provider: env.MAIL_PROVIDER,
  from: env.MAIL_FROM,
  riskThresholdPct: env.NOTIFY_RISK_THRESHOLD_PCT,
  autoEnabled: env.notifyAutoEnabled,
  autoHour: env.NOTIFY_AUTO_HOUR,
  timezone: env.NOTIFY_TIMEZONE,
});

const getSmtpTransporter = () => {
  if (!smtpTransporter) {
    smtpTransporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.smtpSecure,
      auth: env.SMTP_USER
        ? {
            user: env.SMTP_USER,
            pass: env.SMTP_PASS,
          }
        : undefined,
    });
  }
  return smtpTransporter;
};

export const sendMail = async ({ to, subject, html, text }) => {
  if (!isMailerConfigured()) {
    throw new Error(
      'Serviço de e-mail não configurado. Defina MAIL_PROVIDER (resend ou smtp) e as credenciais no .env.',
    );
  }

  if (env.MAIL_PROVIDER === 'mock') {
    const id = `mock_${crypto.randomUUID().slice(0, 8)}`;
    console.log(`[Mailer Mock] Para: ${to} | Assunto: ${subject} | ID: ${id}`);
    return { provider: 'mock', messageId: id };
  }

  if (env.MAIL_PROVIDER === 'resend') {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: env.MAIL_FROM,
        to: [to],
        subject,
        html,
        text,
      }),
    });

    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(body?.message || body?.error || `Erro Resend HTTP ${response.status}`);
    }
    return { provider: 'resend', messageId: body?.id || '' };
  }

  if (env.MAIL_PROVIDER === 'smtp') {
    const transporter = getSmtpTransporter();
    const info = await transporter.sendMail({
      from: env.MAIL_FROM,
      to,
      subject,
      html,
      text,
    });
    return { provider: 'smtp', messageId: info?.messageId || '' };
  }

  throw new Error(`Provedor de e-mail desconhecido: ${env.MAIL_PROVIDER}`);
};
