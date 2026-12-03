import { query, withTransaction } from './pool.js';
import {
  SEED_STUDENTS,
  getTurmaUcs,
  generateUcLessons2027,
} from '../../src/data/academico2027.js';

export const ensureSeedStudents = async (turmaId) => {
  const { rows } = await query(
    'SELECT COUNT(*)::int AS total FROM diario_alunos WHERE turma_id = $1',
    [turmaId],
  );
  if (rows[0].total === 0 && SEED_STUDENTS[turmaId]?.length) {
    await withTransaction(async (client) => {
      for (const s of SEED_STUDENTS[turmaId]) {
        await client.query(
          `INSERT INTO diario_alunos
             (id, turma_id, matricula, nome, email, notebook, patrimonio, ativo)
           VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE)
           ON CONFLICT (id) DO NOTHING`,
          [
            s.id,
            s.turma_id,
            s.matricula || '',
            s.nome || '',
            s.email || '',
            s.notebook || '',
            s.patrimonio || '',
          ],
        );
      }
    });
  }
};

export const getActiveStudents = async (turmaId) => {
  await ensureSeedStudents(turmaId);
  const { rows } = await query(
    'SELECT * FROM diario_alunos WHERE turma_id = $1 AND ativo = TRUE',
    [turmaId],
  );
  return rows
    .map((r) => ({ ...r, ativo: Boolean(r.ativo) }))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
};

export const ensureLessons = async (turmaId, ucCodigo, semestre) => {
  const uc = getTurmaUcs(turmaId, semestre).find((u) => u.codigo === ucCodigo);
  if (!uc) return [];

  const { rows } = await query(
    'SELECT COUNT(*)::int AS total FROM diario_aulas WHERE turma_id = $1 AND uc_codigo = $2 AND semestre = $3',
    [turmaId, ucCodigo, semestre],
  );

  if (rows[0].total === 0) {
    const generated = generateUcLessons2027(turmaId, uc, semestre);
    await withTransaction(async (client) => {
      for (const l of generated) {
        await client.query(
          `INSERT INTO diario_aulas
             (id, turma_id, uc_codigo, semestre, data, semana, qtd_aulas, professor, status,
              aula_teorica, aula_pratica, avaliacao, capacidades, recursos)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
           ON CONFLICT (id) DO NOTHING`,
          [
            l.id,
            l.turma_id,
            l.uc_codigo,
            Number(l.semestre),
            l.data,
            l.semana ?? null,
            Number(l.qtd_aulas ?? 0),
            l.professor || '',
            l.status || 'NÃO PLANEJADO',
            l.aula_teorica || '',
            l.aula_pratica || '',
            l.avaliacao || '',
            l.capacidades || '',
            l.recursos || '',
          ],
        );
      }
    });
  }

  const result = await query(
    'SELECT * FROM diario_aulas WHERE turma_id = $1 AND uc_codigo = $2 AND semestre = $3 ORDER BY data ASC',
    [turmaId, ucCodigo, semestre],
  );
  return result.rows;
};

export const getAttendanceMap = async (turmaId, ucCodigo, semestre) => {
  const { rows } = await query(
    'SELECT id, codigo FROM diario_chamadas WHERE turma_id = $1 AND uc_codigo = $2 AND semestre = $3',
    [turmaId, ucCodigo, semestre],
  );
  const map = {};
  for (const r of rows) {
    map[r.id] = r.codigo;
  }
  return map;
};

export const getGradesMap = async (turmaId, ucCodigo, semestre) => {
  const { rows } = await query(
    'SELECT aluno_id, nota FROM diario_notas WHERE turma_id = $1 AND uc_codigo = $2 AND semestre = $3',
    [turmaId, ucCodigo, semestre],
  );
  const map = {};
  for (const r of rows) {
    if (r.nota !== null && r.nota !== undefined) {
      map[r.aluno_id] = String(Number(r.nota));
    }
  }
  return map;
};
