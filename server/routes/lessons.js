import { Router } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../db/pool.js';
import { ensureLessons } from '../db/queries.js';
import { getTurmaUcs } from '../../src/data/academico2027.js';
import { logAudit } from '../security/audit.js';
import { getClientIp } from '../middlewares/ipFilter.js';

const router = Router();

const turmaIdSchema = z.string().trim().min(2).max(20);
const ucCodigoSchema = z.string().trim().min(1).max(30);
const semestreSchema = z.coerce.number().int().min(1).max(2);

const lessonSchema = z.object({
  id: z.string().trim().min(1).max(150),
  turma_id: turmaIdSchema,
  uc_codigo: ucCodigoSchema,
  semestre: semestreSchema,
  data: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data deve estar no formato YYYY-MM-DD.'),
  semana: z.coerce.number().int().min(1).max(30).nullable().optional().default(null),
  qtd_aulas: z.coerce.number().int().min(0).max(20).default(0),
  professor: z.string().trim().max(80).optional().default(''),
  status: z.string().trim().max(40).optional().default('NÃO PLANEJADO'),
  aula_teorica: z.string().max(4000).optional().default(''),
  aula_pratica: z.string().max(4000).optional().default(''),
  avaliacao: z.string().max(2000).optional().default(''),
  capacidades: z.string().max(2000).optional().default(''),
  recursos: z.string().max(2000).optional().default(''),
});

const importLessonItemSchema = z.object({
  data: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data deve estar no formato YYYY-MM-DD.'),
  semana: z.coerce.number().int().min(1).max(30).nullable().optional(),
  qtd_aulas: z.coerce.number().int().min(0).max(20).optional(),
  professor: z.string().trim().max(80).optional(),
  status: z.string().trim().max(40).optional(),
  aula_teorica: z.string().max(4000).optional(),
  aula_pratica: z.string().max(4000).optional(),
  avaliacao: z.string().max(2000).optional(),
  capacidades: z.string().max(2000).optional(),
  recursos: z.string().max(2000).optional(),
});

const importLessonsSchema = z.object({
  turmaId: turmaIdSchema,
  ucCodigo: ucCodigoSchema,
  semestre: semestreSchema,
  lessons: z.array(importLessonItemSchema).min(1, 'Nenhuma aula válida encontrada no CSV.').max(100),
});

router.get('/', async (req, res, next) => {
  try {
    const turmaId = turmaIdSchema.parse(req.query.turmaId || 'DEV01');
    const ucCodigo = ucCodigoSchema.parse(req.query.ucCodigo || '');
    const semestre = semestreSchema.parse(req.query.semestre || 1);
    const data = await ensureLessons(turmaId, ucCodigo, semestre);
    return res.json({ data, source: 'server' });
  } catch (err) {
    return next(err);
  }
});

router.get('/turma', async (req, res, next) => {
  try {
    const turmaId = turmaIdSchema.parse(req.query.turmaId || 'DEV01');
    const semestre = semestreSchema.parse(req.query.semestre || 1);
    const ucs = getTurmaUcs(turmaId, semestre);
    const result = {};
    for (const uc of ucs) {
      result[uc.codigo] = await ensureLessons(turmaId, uc.codigo, semestre);
    }
    return res.json({ data: result, source: 'server' });
  } catch (err) {
    return next(err);
  }
});

router.put('/', async (req, res, next) => {
  try {
    const l = lessonSchema.parse(req.body);
    await query(
      `INSERT INTO diario_aulas
         (id, turma_id, uc_codigo, semestre, data, semana, qtd_aulas, professor, status,
          aula_teorica, aula_pratica, avaliacao, capacidades, recursos, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, NOW())
       ON CONFLICT (id) DO UPDATE SET
         data = EXCLUDED.data,
         semana = EXCLUDED.semana,
         qtd_aulas = EXCLUDED.qtd_aulas,
         professor = EXCLUDED.professor,
         status = EXCLUDED.status,
         aula_teorica = EXCLUDED.aula_teorica,
         aula_pratica = EXCLUDED.aula_pratica,
         avaliacao = EXCLUDED.avaliacao,
         capacidades = EXCLUDED.capacidades,
         recursos = EXCLUDED.recursos,
         updated_at = NOW()`,
      [
        l.id,
        l.turma_id,
        l.uc_codigo,
        l.semestre,
        l.data,
        l.semana,
        l.qtd_aulas,
        l.professor,
        l.status,
        l.aula_teorica,
        l.aula_pratica,
        l.avaliacao,
        l.capacidades,
        l.recursos,
      ],
    );

    const data = await ensureLessons(l.turma_id, l.uc_codigo, l.semestre);
    return res.json({ data });
  } catch (err) {
    return next(err);
  }
});

router.post('/import', async (req, res, next) => {
  try {
    const { turmaId, ucCodigo, semestre, lessons } = importLessonsSchema.parse(req.body);

    // Garante que as aulas base da UC já existam antes do match por data
    await ensureLessons(turmaId, ucCodigo, semestre);

    const summary = await withTransaction(async (client) => {
      const existingRes = await client.query(
        'SELECT * FROM diario_aulas WHERE turma_id = $1 AND uc_codigo = $2 AND semestre = $3',
        [turmaId, ucCodigo, semestre],
      );

      const byDate = new Map();
      for (const row of existingRes.rows) {
        if (!byDate.has(row.data)) {
          byDate.set(row.data, row);
        }
      }

      let updated = 0;
      let created = 0;

      for (const item of lessons) {
        const existing = byDate.get(item.data);

        const nextTeorica = item.aula_teorica !== undefined ? item.aula_teorica : existing?.aula_teorica || '';
        const nextPratica = item.aula_pratica !== undefined ? item.aula_pratica : existing?.aula_pratica || '';
        const hasContent = Boolean(nextTeorica.trim() || nextPratica.trim());

        let nextStatus = item.status || existing?.status || 'NÃO PLANEJADO';
        if (nextStatus === 'NÃO PLANEJADO' && hasContent) {
          nextStatus = 'PLANEJADO';
        }

        if (existing) {
          await client.query(
            `UPDATE diario_aulas
             SET semana = $1,
                 qtd_aulas = $2,
                 professor = $3,
                 status = $4,
                 aula_teorica = $5,
                 aula_pratica = $6,
                 avaliacao = $7,
                 capacidades = $8,
                 recursos = $9,
                 updated_at = NOW()
             WHERE id = $10`,
            [
              item.semana !== undefined ? item.semana : existing.semana,
              item.qtd_aulas !== undefined ? item.qtd_aulas : existing.qtd_aulas,
              item.professor !== undefined && item.professor !== '' ? item.professor : existing.professor,
              nextStatus,
              nextTeorica,
              nextPratica,
              item.avaliacao !== undefined ? item.avaliacao : existing.avaliacao,
              item.capacidades !== undefined ? item.capacidades : existing.capacidades,
              item.recursos !== undefined ? item.recursos : existing.recursos,
              existing.id,
            ],
          );
          updated += 1;
        } else {
          const newId = `${turmaId}_${ucCodigo}_${semestre}_${item.data}_import`;
          await client.query(
            `INSERT INTO diario_aulas
               (id, turma_id, uc_codigo, semestre, data, semana, qtd_aulas, professor, status,
                aula_teorica, aula_pratica, avaliacao, capacidades, recursos, updated_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, NOW())
             ON CONFLICT (id) DO UPDATE SET
               semana = EXCLUDED.semana,
               qtd_aulas = EXCLUDED.qtd_aulas,
               professor = EXCLUDED.professor,
               status = EXCLUDED.status,
               aula_teorica = EXCLUDED.aula_teorica,
               aula_pratica = EXCLUDED.aula_pratica,
               avaliacao = EXCLUDED.avaliacao,
               capacidades = EXCLUDED.capacidades,
               recursos = EXCLUDED.recursos,
               updated_at = NOW()`,
            [
              newId,
              turmaId,
              ucCodigo,
              semestre,
              item.data,
              item.semana ?? null,
              item.qtd_aulas ?? 0,
              item.professor || '',
              nextStatus,
              nextTeorica,
              nextPratica,
              item.avaliacao || '',
              item.capacidades || '',
              item.recursos || '',
            ],
          );
          created += 1;
        }
      }

      return { updated, created };
    });

    await logAudit({
      userId: req.user.id,
      username: req.user.username,
      action: 'LESSONS_IMPORTED',
      details: { turmaId, ucCodigo, semestre, ...summary },
      ip: getClientIp(req),
    });

    const data = await ensureLessons(turmaId, ucCodigo, semestre);
    return res.json({ data, summary });
  } catch (err) {
    return next(err);
  }
});

export default router;
