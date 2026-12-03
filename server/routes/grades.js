import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool.js';
import { getGradesMap } from '../db/queries.js';

const router = Router();

const gradeSchema = z.object({
  turmaId: z.string().trim().min(2).max(20),
  ucCodigo: z.string().trim().min(1).max(30),
  semestre: z.coerce.number().int().min(1).max(2),
  alunoId: z.string().trim().min(1).max(100),
  nota: z.union([z.string(), z.number(), z.null()]).optional().default(''),
});

router.get('/', async (req, res, next) => {
  try {
    const turmaId = z.string().trim().min(2).max(20).parse(req.query.turmaId || 'DEV01');
    const ucCodigo = z.string().trim().min(1).max(30).parse(req.query.ucCodigo || '');
    const semestre = z.coerce.number().int().min(1).max(2).parse(req.query.semestre || 1);
    const data = await getGradesMap(turmaId, ucCodigo, semestre);
    return res.json({ data });
  } catch (err) {
    return next(err);
  }
});

router.put('/', async (req, res, next) => {
  try {
    const { turmaId, ucCodigo, semestre, alunoId, nota } = gradeSchema.parse(req.body);
    const id = `${turmaId}_${ucCodigo}_${semestre}__${alunoId}`;
    const clean = String(nota ?? '').trim();

    if (clean === '') {
      await query('DELETE FROM diario_notas WHERE id = $1', [id]);
    } else {
      const num = Number(clean.replace(',', '.'));
      if (Number.isNaN(num) || num < 0 || num > 100) {
        return res.status(400).json({ error: 'A nota deve ser um número entre 0 e 100.' });
      }
      await query(
        `INSERT INTO diario_notas (id, turma_id, uc_codigo, semestre, aluno_id, nota, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, NOW())
         ON CONFLICT (id) DO UPDATE SET
           nota = EXCLUDED.nota,
           updated_at = NOW()`,
        [id, turmaId, ucCodigo, semestre, alunoId, num],
      );
    }

    const data = await getGradesMap(turmaId, ucCodigo, semestre);
    return res.json({ data });
  } catch (err) {
    return next(err);
  }
});

export default router;
