import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool.js';
import { logAudit } from '../security/audit.js';
import { getClientIp } from '../middlewares/ipFilter.js';

const router = Router();

const turmaIdSchema = z.string().trim().min(2).max(20);
const semestreSchema = z.coerce.number().int().min(1).max(2);

const occurrenceSchema = z
  .object({
    turmaId: turmaIdSchema,
    semestre: semestreSchema,
    ucCodigo: z.string().trim().max(30).optional().default(''),
    tipo: z.enum(['GERAL', 'ALUNO']),
    alunoId: z.string().trim().max(100).nullable().optional().default(null),
    data: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data deve estar no formato YYYY-MM-DD.'),
    horario: z
      .string()
      .trim()
      .refine((v) => v === '' || /^\d{2}:\d{2}$/.test(v), 'Horário inválido (use HH:MM).')
      .optional()
      .default(''),
    categoria: z.string().trim().min(1).max(60).optional().default('Comunicação Geral'),
    titulo: z.string().trim().min(2, 'Informe um título ou resumo da ocorrência.').max(180),
    descricao: z.string().trim().max(4000).optional().default(''),
  })
  .refine((v) => v.tipo !== 'ALUNO' || Boolean(v.alunoId), {
    message: 'Selecione o aluno para ocorrências individuais.',
    path: ['alunoId'],
  });

const listOccurrences = async (turmaId, semestre) => {
  const { rows } = await query(
    `SELECT o.id,
            o.turma_id,
            o.semestre,
            o.uc_codigo,
            o.tipo,
            o.aluno_id,
            o.data,
            o.horario,
            o.categoria,
            o.titulo,
            o.descricao,
            o.registrado_por,
            o.created_at,
            o.updated_at,
            a.nome AS aluno_nome,
            a.matricula AS aluno_matricula
     FROM diario_ocorrencias o
     LEFT JOIN diario_alunos a ON a.id = o.aluno_id
     WHERE o.turma_id = $1 AND o.semestre = $2
     ORDER BY o.data DESC, o.created_at DESC`,
    [turmaId, semestre],
  );
  return rows;
};

router.get('/', async (req, res, next) => {
  try {
    const turmaId = turmaIdSchema.parse(req.query.turmaId || 'DEV01');
    const semestre = semestreSchema.parse(req.query.semestre || 1);
    const data = await listOccurrences(turmaId, semestre);
    return res.json({ data });
  } catch (err) {
    return next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const o = occurrenceSchema.parse(req.body);
    const id = `oc_${o.turmaId.toLowerCase()}_s${o.semestre}_${crypto.randomUUID().slice(0, 8)}`;
    const alunoId = o.tipo === 'ALUNO' ? o.alunoId : null;

    await query(
      `INSERT INTO diario_ocorrencias
         (id, turma_id, semestre, uc_codigo, tipo, aluno_id, data, horario, categoria, titulo, descricao, registrado_por)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [
        id,
        o.turmaId,
        o.semestre,
        o.ucCodigo,
        o.tipo,
        alunoId,
        o.data,
        o.horario,
        o.categoria,
        o.titulo,
        o.descricao,
        req.user.nome || req.user.username,
      ],
    );

    await logAudit({
      userId: req.user.id,
      username: req.user.username,
      action: 'OCCURRENCE_CREATED',
      details: { id, turmaId: o.turmaId, semestre: o.semestre, tipo: o.tipo, alunoId, data: o.data, categoria: o.categoria },
      ip: getClientIp(req),
    });

    const data = await listOccurrences(o.turmaId, o.semestre);
    return res.status(201).json({ data });
  } catch (err) {
    return next(err);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    const id = z.string().trim().min(1).max(120).parse(req.params.id);
    const o = occurrenceSchema.parse(req.body);
    const alunoId = o.tipo === 'ALUNO' ? o.alunoId : null;

    const updated = await query(
      `UPDATE diario_ocorrencias
       SET uc_codigo = $1,
           tipo = $2,
           aluno_id = $3,
           data = $4,
           horario = $5,
           categoria = $6,
           titulo = $7,
           descricao = $8,
           updated_at = NOW()
       WHERE id = $9 AND turma_id = $10 AND semestre = $11
       RETURNING id`,
      [
        o.ucCodigo,
        o.tipo,
        alunoId,
        o.data,
        o.horario,
        o.categoria,
        o.titulo,
        o.descricao,
        id,
        o.turmaId,
        o.semestre,
      ],
    );

    if (updated.rowCount === 0) {
      return res.status(404).json({ error: 'Ocorrência não encontrada.' });
    }

    await logAudit({
      userId: req.user.id,
      username: req.user.username,
      action: 'OCCURRENCE_UPDATED',
      details: { id, turmaId: o.turmaId, semestre: o.semestre, tipo: o.tipo, alunoId },
      ip: getClientIp(req),
    });

    const data = await listOccurrences(o.turmaId, o.semestre);
    return res.json({ data });
  } catch (err) {
    return next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const id = z.string().trim().min(1).max(120).parse(req.params.id);
    const turmaId = turmaIdSchema.parse(req.query.turmaId || 'DEV01');
    const semestre = semestreSchema.parse(req.query.semestre || 1);

    await query(
      'DELETE FROM diario_ocorrencias WHERE id = $1 AND turma_id = $2 AND semestre = $3',
      [id, turmaId, semestre],
    );

    await logAudit({
      userId: req.user.id,
      username: req.user.username,
      action: 'OCCURRENCE_DELETED',
      details: { id, turmaId, semestre },
      ip: getClientIp(req),
    });

    const data = await listOccurrences(turmaId, semestre);
    return res.json({ data });
  } catch (err) {
    return next(err);
  }
});

export default router;
