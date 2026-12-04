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
      map[r.aluno_id] = String(Math.round(Number(r.nota)));
    }
  }
  return map;
};

export const getGradesBundle = async (turmaId, ucCodigo, semestre) => {
  const [assessmentsRes, scoresRes] = await Promise.all([
    query(
      `SELECT id, turma_id, uc_codigo, semestre, nome, tipo, peso, data, descricao, ordem
       FROM diario_avaliacoes
       WHERE turma_id = $1 AND uc_codigo = $2 AND semestre = $3
       ORDER BY ordem ASC, created_at ASC`,
      [turmaId, ucCodigo, semestre],
    ),
    query(
      `SELECT avaliacao_id, aluno_id, nota
       FROM diario_avaliacao_notas
       WHERE turma_id = $1 AND uc_codigo = $2 AND semestre = $3`,
      [turmaId, ucCodigo, semestre],
    ),
  ]);

  const assessments = assessmentsRes.rows.map((a) => ({
    ...a,
    peso: Number(a.peso),
    ordem: Number(a.ordem),
  }));

  const weightByAssessment = new Map(assessments.map((a) => [a.id, a.peso]));
  const scores = {};
  const accByStudent = new Map();

  for (const r of scoresRes.rows) {
    const peso = weightByAssessment.get(r.avaliacao_id);
    if (peso === undefined) continue;
    const notaNum = Number(r.nota);
    scores[`${r.avaliacao_id}__${r.aluno_id}`] = String(notaNum);

    const acc = accByStudent.get(r.aluno_id) || { weightedSum: 0, weightTotal: 0, gradedCount: 0 };
    acc.weightedSum += notaNum * peso;
    acc.weightTotal += peso;
    acc.gradedCount += 1;
    accByStudent.set(r.aluno_id, acc);
  }

  const totalCount = assessments.length;
  const finalGrades = {};
  const data = {};

  if (totalCount > 0) {
    for (const [alunoId, acc] of accByStudent.entries()) {
      if (acc.weightTotal > 0) {
        const final = Math.round(acc.weightedSum / acc.weightTotal);
        finalGrades[alunoId] = { final, gradedCount: acc.gradedCount, totalCount };
        data[alunoId] = String(final);
      }
    }
  } else {
    // Fallback para notas legadas quando nenhuma avaliação ponderada foi cadastrada ainda
    const legacy = await getGradesMap(turmaId, ucCodigo, semestre);
    for (const [alunoId, val] of Object.entries(legacy)) {
      const final = Math.round(Number(val));
      finalGrades[alunoId] = { final, gradedCount: 1, totalCount: 1 };
      data[alunoId] = String(final);
    }
  }

  return { assessments, scores, finalGrades, data };
};
