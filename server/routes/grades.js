import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../db/pool.js';
import { getGradesBundle } from '../db/queries.js';
import { logAudit } from '../security/audit.js';
import { getClientIp } from '../middlewares/ipFilter.js';

const router = Router();

const turmaIdSchema = z.string().trim().min(2).max(20);
const ucCodigoSchema = z.string().trim().min(1).max(30);
const semestreSchema = z.coerce.number().int().min(1).max(2);

const assessmentCreateSchema = z.object({
  turmaId: turmaIdSchema,
  ucCodigo: ucCodigoSchema,
  semestre: semestreSchema,
  nome: z.string().trim().min(1, 'Nome da avaliação é obrigatório.').max(120),
  tipo: z.string().trim().max(40).optional().default('Avaliação'),
  peso: z.coerce
    .number()
    .gt(0, 'O peso deve ser maior que zero.')
    .max(1000, 'Peso máximo permitido é 1000.'),
  data: z
    .string()
    .trim()
    .refine((v) => v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v), 'Data inválida (use YYYY-MM-DD).')
    .optional()
    .default(''),
  descricao: z.string().trim().max(500).optional().default(''),
});

const assessmentUpdateSchema = z.object({
  turmaId: turmaIdSchema,
  ucCodigo: ucCodigoSchema,
  semestre: semestreSchema,
  nome: z.string().trim().min(1, 'Nome da avaliação é obrigatório.').max(120),
  tipo: z.string().trim().max(40).optional().default('Avaliação'),
  peso: z.coerce
    .number()
    .gt(0, 'O peso deve ser maior que zero.')
    .max(1000, 'Peso máximo permitido é 1000.'),
  data: z
    .string()
    .trim()
    .refine((v) => v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v), 'Data inválida (use YYYY-MM-DD).')
    .optional()
    .default(''),
  descricao: z.string().trim().max(500).optional().default(''),
});

const copyAssessmentsSchema = z.object({
  turmaId: turmaIdSchema,
  ucCodigo: ucCodigoSchema,
  semestre: semestreSchema,
  sourceTurmaId: turmaIdSchema,
  sourceUcCodigo: ucCodigoSchema,
  sourceSemestre: semestreSchema,
});

const scoreSchema = z.object({
  turmaId: turmaIdSchema,
  ucCodigo: ucCodigoSchema,
  semestre: semestreSchema,
  avaliacaoId: z.string().trim().min(1).max(120),
  alunoId: z.string().trim().min(1).max(100),
  nota: z.union([z.string(), z.number(), z.null()]).optional().default(''),
});

const importScoresSchema = z.object({
  turmaId: turmaIdSchema,
  ucCodigo: ucCodigoSchema,
  semestre: semestreSchema,
  entries: z
    .array(
      z.object({
        avaliacaoId: z.string().trim().min(1).max(120),
        alunoId: z.string().trim().min(1).max(100),
        nota: z.union([z.string(), z.number(), z.null()]).optional().default(''),
      }),
    )
    .min(1, 'Nenhuma nota válida para importar.')
    .max(2000),
});

const parseScoreValue = (raw) => {
  const clean = String(raw ?? '').trim();
  if (clean === '') return null;
  const num = Number(clean.replace(',', '.'));
  if (Number.isNaN(num) || num < 0 || num > 100) {
    const err = new Error('A nota deve ser um número entre 0 e 100.');
    err.status = 400;
    throw err;
  }
  return Math.round(num * 100) / 100;
};

router.get('/', async (req, res, next) => {
  try {
    const turmaId = turmaIdSchema.parse(req.query.turmaId || 'DEV01');
    const ucCodigo = ucCodigoSchema.parse(req.query.ucCodigo || '');
    const semestre = semestreSchema.parse(req.query.semestre || 1);
    const bundle = await getGradesBundle(turmaId, ucCodigo, semestre);
    return res.json(bundle);
  } catch (err) {
    return next(err);
  }
});

router.post('/assessments', async (req, res, next) => {
  try {
    const a = assessmentCreateSchema.parse(req.body);
    const maxOrderRes = await query(
      `SELECT COALESCE(MAX(ordem), -1)::int AS max_ordem
       FROM diario_avaliacoes
       WHERE turma_id = $1 AND uc_codigo = $2 AND semestre = $3`,
      [a.turmaId, a.ucCodigo, a.semestre],
    );
    const nextOrder = (maxOrderRes.rows[0]?.max_ordem ?? -1) + 1;
    const id = `av_${a.turmaId.toLowerCase()}_${a.ucCodigo.toLowerCase()}_s${a.semestre}_${crypto.randomUUID().slice(0, 8)}`;

    await query(
      `INSERT INTO diario_avaliacoes
         (id, turma_id, uc_codigo, semestre, nome, tipo, peso, data, descricao, ordem)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [id, a.turmaId, a.ucCodigo, a.semestre, a.nome, a.tipo, a.peso, a.data, a.descricao, nextOrder],
    );

    await logAudit({
      userId: req.user.id,
      username: req.user.username,
      action: 'ASSESSMENT_CREATED',
      details: { id, turmaId: a.turmaId, ucCodigo: a.ucCodigo, semestre: a.semestre, nome: a.nome, peso: a.peso },
      ip: getClientIp(req),
    });

    const bundle = await getGradesBundle(a.turmaId, a.ucCodigo, a.semestre);
    return res.status(201).json(bundle);
  } catch (err) {
    return next(err);
  }
});

router.put('/assessments/:id', async (req, res, next) => {
  try {
    const id = z.string().trim().min(1).max(120).parse(req.params.id);
    const a = assessmentUpdateSchema.parse(req.body);

    const updated = await query(
      `UPDATE diario_avaliacoes
       SET nome = $1,
           tipo = $2,
           peso = $3,
           data = $4,
           descricao = $5,
           updated_at = NOW()
       WHERE id = $6 AND turma_id = $7 AND uc_codigo = $8 AND semestre = $9
       RETURNING id`,
      [a.nome, a.tipo, a.peso, a.data, a.descricao, id, a.turmaId, a.ucCodigo, a.semestre],
    );

    if (updated.rowCount === 0) {
      return res.status(404).json({ error: 'Avaliação não encontrada.' });
    }

    const bundle = await getGradesBundle(a.turmaId, a.ucCodigo, a.semestre);
    return res.json(bundle);
  } catch (err) {
    return next(err);
  }
});

router.delete('/assessments/:id', async (req, res, next) => {
  try {
    const id = z.string().trim().min(1).max(120).parse(req.params.id);
    const turmaId = turmaIdSchema.parse(req.query.turmaId || 'DEV01');
    const ucCodigo = ucCodigoSchema.parse(req.query.ucCodigo || '');
    const semestre = semestreSchema.parse(req.query.semestre || 1);

    await query(
      'DELETE FROM diario_avaliacoes WHERE id = $1 AND turma_id = $2 AND uc_codigo = $3 AND semestre = $4',
      [id, turmaId, ucCodigo, semestre],
    );

    await logAudit({
      userId: req.user.id,
      username: req.user.username,
      action: 'ASSESSMENT_DELETED',
      details: { id, turmaId, ucCodigo, semestre },
      ip: getClientIp(req),
    });

    const bundle = await getGradesBundle(turmaId, ucCodigo, semestre);
    return res.json(bundle);
  } catch (err) {
    return next(err);
  }
});

router.post('/assessments/copy', async (req, res, next) => {
  try {
    const { turmaId, ucCodigo, semestre, sourceTurmaId, sourceUcCodigo, sourceSemestre } =
      copyAssessmentsSchema.parse(req.body);

    const sourceRes = await query(
      `SELECT nome, tipo, peso, data, descricao, ordem
       FROM diario_avaliacoes
       WHERE turma_id = $1 AND uc_codigo = $2 AND semestre = $3
       ORDER BY ordem ASC, created_at ASC`,
      [sourceTurmaId, sourceUcCodigo, sourceSemestre],
    );

    if (sourceRes.rows.length === 0) {
      return res.status(404).json({
        error: `Nenhuma avaliação cadastrada em ${sourceTurmaId} · ${sourceUcCodigo} (${sourceSemestre}º Sem) para copiar.`,
      });
    }

    const copied = await withTransaction(async (client) => {
      const maxRes = await client.query(
        `SELECT COALESCE(MAX(ordem), -1)::int AS max_ordem
         FROM diario_avaliacoes
         WHERE turma_id = $1 AND uc_codigo = $2 AND semestre = $3`,
        [turmaId, ucCodigo, semestre],
      );
      let nextOrder = (maxRes.rows[0]?.max_ordem ?? -1) + 1;

      for (const src of sourceRes.rows) {
        const newId = `av_${turmaId.toLowerCase()}_${ucCodigo.toLowerCase()}_s${semestre}_${crypto.randomUUID().slice(0, 8)}`;
        await client.query(
          `INSERT INTO diario_avaliacoes
             (id, turma_id, uc_codigo, semestre, nome, tipo, peso, data, descricao, ordem)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
          [
            newId,
            turmaId,
            ucCodigo,
            semestre,
            src.nome,
            src.tipo,
            Number(src.peso),
            src.data || '',
            src.descricao || '',
            nextOrder,
          ],
        );
        nextOrder += 1;
      }

      return sourceRes.rows.length;
    });

    await logAudit({
      userId: req.user.id,
      username: req.user.username,
      action: 'ASSESSMENTS_COPIED',
      details: {
        from: `${sourceTurmaId}/${sourceUcCodigo}/S${sourceSemestre}`,
        to: `${turmaId}/${ucCodigo}/S${semestre}`,
        copied,
      },
      ip: getClientIp(req),
    });

    const bundle = await getGradesBundle(turmaId, ucCodigo, semestre);
    return res.json({ ...bundle, copied });
  } catch (err) {
    return next(err);
  }
});

router.put('/score', async (req, res, next) => {
  try {
    const { turmaId, ucCodigo, semestre, avaliacaoId, alunoId, nota } = scoreSchema.parse(req.body);
    const parsedNota = parseScoreValue(nota);
    const id = `${avaliacaoId}__${alunoId}`;

    if (parsedNota === null) {
      await query('DELETE FROM diario_avaliacao_notas WHERE id = $1', [id]);
    } else {
      await query(
        `INSERT INTO diario_avaliacao_notas
           (id, avaliacao_id, aluno_id, turma_id, uc_codigo, semestre, nota, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
         ON CONFLICT (id) DO UPDATE SET
           nota = EXCLUDED.nota,
           updated_at = NOW()`,
        [id, avaliacaoId, alunoId, turmaId, ucCodigo, semestre, parsedNota],
      );
    }

    const bundle = await getGradesBundle(turmaId, ucCodigo, semestre);
    return res.json(bundle);
  } catch (err) {
    return next(err);
  }
});

router.post('/import', async (req, res, next) => {
  try {
    const { turmaId, ucCodigo, semestre, entries } = importScoresSchema.parse(req.body);

    const summary = await withTransaction(async (client) => {
      let saved = 0;
      let cleared = 0;

      for (const entry of entries) {
        const parsedNota = parseScoreValue(entry.nota);
        const id = `${entry.avaliacaoId}__${entry.alunoId}`;
        if (parsedNota === null) {
          const del = await client.query('DELETE FROM diario_avaliacao_notas WHERE id = $1', [id]);
          if (del.rowCount > 0) cleared += 1;
        } else {
          await client.query(
            `INSERT INTO diario_avaliacao_notas
               (id, avaliacao_id, aluno_id, turma_id, uc_codigo, semestre, nota, updated_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
             ON CONFLICT (id) DO UPDATE SET
               nota = EXCLUDED.nota,
               updated_at = NOW()`,
            [id, entry.avaliacaoId, entry.alunoId, turmaId, ucCodigo, semestre, parsedNota],
          );
          saved += 1;
        }
      }

      return { saved, cleared };
    });

    await logAudit({
      userId: req.user.id,
      username: req.user.username,
      action: 'GRADES_IMPORTED',
      details: { turmaId, ucCodigo, semestre, ...summary },
      ip: getClientIp(req),
    });

    const bundle = await getGradesBundle(turmaId, ucCodigo, semestre);
    return res.json({ ...bundle, summary });
  } catch (err) {
    return next(err);
  }
});

export default router;
