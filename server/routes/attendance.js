import { Router } from 'express';
import { z } from 'zod';
import { withTransaction } from '../db/pool.js';
import { getAttendanceMap } from '../db/queries.js';

const router = Router();

const VALID_CODE_REGEX = /^(|P|F|A|R|[1-9])$/i;

const batchSchema = z.object({
  turmaId: z.string().trim().min(2).max(20),
  ucCodigo: z.string().trim().min(1).max(30),
  semestre: z.coerce.number().int().min(1).max(2),
  entries: z
    .array(
      z.object({
        aulaId: z.string().trim().min(1).max(150),
        alunoId: z.string().trim().min(1).max(100),
        codigo: z
          .union([z.string(), z.number()])
          .transform((v) => String(v ?? '').trim().toUpperCase())
          .refine((v) => VALID_CODE_REGEX.test(v), 'Código de chamada inválido.'),
      }),
    )
    .max(500),
});

router.get('/', async (req, res, next) => {
  try {
    const turmaId = z.string().trim().min(2).max(20).parse(req.query.turmaId || 'DEV01');
    const ucCodigo = z.string().trim().min(1).max(30).parse(req.query.ucCodigo || '');
    const semestre = z.coerce.number().int().min(1).max(2).parse(req.query.semestre || 1);
    const data = await getAttendanceMap(turmaId, ucCodigo, semestre);
    return res.json({ data });
  } catch (err) {
    return next(err);
  }
});

router.post('/batch', async (req, res, next) => {
  try {
    const { turmaId, ucCodigo, semestre, entries } = batchSchema.parse(req.body);

    await withTransaction(async (client) => {
      for (const { aulaId, alunoId, codigo } of entries) {
        const id = `${aulaId}__${alunoId}`;
        if (!codigo) {
          await client.query('DELETE FROM diario_chamadas WHERE id = $1', [id]);
        } else {
          await client.query(
            `INSERT INTO diario_chamadas
               (id, aula_id, aluno_id, turma_id, uc_codigo, semestre, codigo, updated_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
             ON CONFLICT (id) DO UPDATE SET
               codigo = EXCLUDED.codigo,
               updated_at = NOW()`,
            [id, aulaId, alunoId, turmaId, ucCodigo, semestre, codigo],
          );
        }
      }
    });

    const data = await getAttendanceMap(turmaId, ucCodigo, semestre);
    return res.json({ data });
  } catch (err) {
    return next(err);
  }
});

export default router;
