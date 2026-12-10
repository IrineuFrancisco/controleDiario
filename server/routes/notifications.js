import { Router } from 'express';
import { z } from 'zod';
import { getMailerStatus, isMailerConfigured } from '../services/mailer.js';
import {
  previewLessonNotifications,
  sendLessonNotifications,
  getNotificationHistory,
} from '../services/notifications.js';
import { getClientIp } from '../middlewares/ipFilter.js';
import { notificationSendRateLimiter } from '../middlewares/rateLimit.js';

const router = Router();

const turmaIdSchema = z.string().trim().min(2).max(20);
const ucCodigoSchema = z.string().trim().min(1).max(30);
const semestreSchema = z.coerce.number().int().min(1).max(2);
const aulaIdSchema = z.string().trim().min(1).max(150);

const sendSchema = z.object({
  turmaId: turmaIdSchema,
  ucCodigo: ucCodigoSchema,
  semestre: semestreSchema,
  aulaId: aulaIdSchema,
  studentIds: z.array(z.string().trim().min(1).max(100)).min(1, 'Selecione pelo menos um aluno.').max(150),
});

router.get('/status', (_req, res) => {
  return res.json(getMailerStatus());
});

router.get('/preview', async (req, res, next) => {
  try {
    const turmaId = turmaIdSchema.parse(req.query.turmaId || 'DEV01');
    const ucCodigo = ucCodigoSchema.parse(req.query.ucCodigo || '');
    const semestre = semestreSchema.parse(req.query.semestre || 1);
    const aulaId = aulaIdSchema.parse(req.query.aulaId || '');

    const preview = await previewLessonNotifications({ turmaId, ucCodigo, semestre, aulaId });
    return res.json(preview);
  } catch (err) {
    return next(err);
  }
});

router.post('/send', notificationSendRateLimiter, async (req, res, next) => {
  try {
    if (!isMailerConfigured()) {
      return res.status(400).json({
        error:
          'Envio de e-mail desativado. Configure MAIL_PROVIDER (resend ou smtp) e as credenciais no arquivo .env do servidor.',
      });
    }

    const { turmaId, ucCodigo, semestre, aulaId, studentIds } = sendSchema.parse(req.body);
    const result = await sendLessonNotifications({
      turmaId,
      ucCodigo,
      semestre,
      aulaId,
      studentIds,
      mode: 'MANUAL',
      triggeredBy: req.user.nome || req.user.username,
      userId: req.user.id,
      username: req.user.username,
      ip: getClientIp(req),
    });

    return res.json(result);
  } catch (err) {
    return next(err);
  }
});

router.get('/history', async (req, res, next) => {
  try {
    const turmaId = turmaIdSchema.parse(req.query.turmaId || 'DEV01');
    const ucCodigo = ucCodigoSchema.parse(req.query.ucCodigo || '');
    const semestre = semestreSchema.parse(req.query.semestre || 1);
    const data = await getNotificationHistory({ turmaId, ucCodigo, semestre });
    return res.json({ data });
  } catch (err) {
    return next(err);
  }
});

export default router;
