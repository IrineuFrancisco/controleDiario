import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../db/pool.js';
import { getActiveStudents } from '../db/queries.js';
import { logAudit } from '../security/audit.js';
import { getClientIp } from '../middlewares/ipFilter.js';

const router = Router();

const turmaIdSchema = z.string().trim().min(2).max(20).regex(/^[A-Z0-9_-]+$/i);

const studentSchema = z.object({
  id: z.string().trim().min(1).max(100),
  turma_id: turmaIdSchema,
  matricula: z.string().trim().max(50).optional().default(''),
  nome: z.string().trim().min(2, 'Nome do aluno é obrigatório.').max(150),
  email: z.string().trim().max(150).optional().default(''),
  notebook: z.string().trim().max(50).optional().default(''),
  patrimonio: z.string().trim().max(50).optional().default(''),
});

const importStudentsSchema = z.object({
  turmaId: turmaIdSchema,
  students: z
    .array(
      z.object({
        matricula: z.string().trim().max(50).optional().default(''),
        nome: z.string().trim().min(2, 'Nome do aluno é obrigatório.').max(150),
        email: z.string().trim().max(150).optional().default(''),
        notebook: z.string().trim().max(50).optional().default(''),
        patrimonio: z.string().trim().max(50).optional().default(''),
      }),
    )
    .min(1, 'Nenhum aluno válido encontrado no CSV.')
    .max(200),
});

const normalizeNameKey = (value) =>
  String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

router.get('/', async (req, res, next) => {
  try {
    const turmaId = turmaIdSchema.parse(req.query.turmaId || 'DEV01');
    const data = await getActiveStudents(turmaId);
    return res.json({ data, source: 'server' });
  } catch (err) {
    return next(err);
  }
});

router.put('/', async (req, res, next) => {
  try {
    const s = studentSchema.parse(req.body);
    await query(
      `INSERT INTO diario_alunos (id, turma_id, matricula, nome, email, notebook, patrimonio, ativo)
       VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE)
       ON CONFLICT (id) DO UPDATE SET
         turma_id = EXCLUDED.turma_id,
         matricula = EXCLUDED.matricula,
         nome = EXCLUDED.nome,
         email = EXCLUDED.email,
         notebook = EXCLUDED.notebook,
         patrimonio = EXCLUDED.patrimonio,
         ativo = TRUE`,
      [s.id, s.turma_id, s.matricula, s.nome, s.email, s.notebook, s.patrimonio],
    );

    await logAudit({
      userId: req.user.id,
      username: req.user.username,
      action: 'STUDENT_SAVED',
      details: { studentId: s.id, turmaId: s.turma_id },
      ip: getClientIp(req),
    });

    const data = await getActiveStudents(s.turma_id);
    return res.json({ data });
  } catch (err) {
    return next(err);
  }
});

router.post('/import', async (req, res, next) => {
  try {
    const { turmaId, students } = importStudentsSchema.parse(req.body);

    const summary = await withTransaction(async (client) => {
      const existingRes = await client.query(
        'SELECT * FROM diario_alunos WHERE turma_id = $1',
        [turmaId],
      );

      const byMatricula = new Map();
      const byName = new Map();
      for (const row of existingRes.rows) {
        const matKey = String(row.matricula || '').trim().toLowerCase();
        if (matKey) byMatricula.set(matKey, row);
        byName.set(normalizeNameKey(row.nome), row);
      }

      let updated = 0;
      let created = 0;

      for (const item of students) {
        const matKey = String(item.matricula || '').trim().toLowerCase();
        const nameKey = normalizeNameKey(item.nome);
        const match = (matKey && byMatricula.get(matKey)) || byName.get(nameKey);

        if (match) {
          await client.query(
            `UPDATE diario_alunos
             SET matricula = $1,
                 nome = $2,
                 email = $3,
                 notebook = $4,
                 patrimonio = $5,
                 ativo = TRUE
             WHERE id = $6`,
            [
              item.matricula || match.matricula || '',
              item.nome,
              item.email,
              item.notebook,
              item.patrimonio,
              match.id,
            ],
          );
          if (matKey) byMatricula.set(matKey, { ...match, ...item });
          byName.set(nameKey, { ...match, ...item });
          updated += 1;
        } else {
          const newId = `${turmaId.toLowerCase()}_${crypto.randomUUID().slice(0, 8)}`;
          await client.query(
            `INSERT INTO diario_alunos
               (id, turma_id, matricula, nome, email, notebook, patrimonio, ativo)
             VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE)`,
            [newId, turmaId, item.matricula, item.nome, item.email, item.notebook, item.patrimonio],
          );
          const inserted = { id: newId, turma_id: turmaId, ...item };
          if (matKey) byMatricula.set(matKey, inserted);
          byName.set(nameKey, inserted);
          created += 1;
        }
      }

      return { updated, created };
    });

    await logAudit({
      userId: req.user.id,
      username: req.user.username,
      action: 'STUDENTS_IMPORTED',
      details: { turmaId, ...summary },
      ip: getClientIp(req),
    });

    const data = await getActiveStudents(turmaId);
    return res.json({ data, summary });
  } catch (err) {
    return next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const studentId = z.string().trim().min(1).max(100).parse(req.params.id);
    const turmaId = turmaIdSchema.parse(req.query.turmaId || 'DEV01');
    await query('UPDATE diario_alunos SET ativo = FALSE WHERE id = $1', [studentId]);

    await logAudit({
      userId: req.user.id,
      username: req.user.username,
      action: 'STUDENT_REMOVED',
      details: { studentId, turmaId },
      ip: getClientIp(req),
    });

    const data = await getActiveStudents(turmaId);
    return res.json({ data });
  } catch (err) {
    return next(err);
  }
});

export default router;
