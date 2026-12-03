import { query } from '../db/pool.js';

export const logAudit = async ({
  userId = null,
  username = null,
  action,
  details = {},
  ip = '',
}) => {
  try {
    await query(
      `INSERT INTO diario_audit_log (user_id, username, action, details, ip_address)
       VALUES ($1, $2, $3, $4::jsonb, $5)`,
      [userId, username, action, JSON.stringify(details || {}), String(ip || '').slice(0, 64)],
    );
  } catch (err) {
    console.error('[Audit Log Error]', err.message);
  }
};
