import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool.js';
import { ensureLessons } from '../db/queries.js';
import { getTurmaUcs } from '../../src/data/academico2027.js';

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

export default router;
