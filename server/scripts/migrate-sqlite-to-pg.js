import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { initDatabase } from '../db/init.js';
import { pool, withTransaction } from '../db/pool.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_SQLITE_PATH = path.resolve(__dirname, '../../data/diario.db');

const sqlitePath = process.argv[2] ? path.resolve(process.argv[2]) : DEFAULT_SQLITE_PATH;

if (!fs.existsSync(sqlitePath)) {
  console.error(`[Migração] Arquivo SQLite não encontrado: ${sqlitePath}`);
  process.exit(1);
}

const run = async () => {
  console.log(`[Migração] Lendo SQLite: ${sqlitePath}`);
  const sqlite = new DatabaseSync(sqlitePath, { open: true, readOnly: true });

  await initDatabase();

  const readTable = (table) => {
    try {
      return sqlite.prepare(`SELECT * FROM ${table}`).all();
    } catch {
      return [];
    }
  };

  const usuarios = readTable('diario_usuarios');
  const alunos = readTable('diario_alunos');
  const aulas = readTable('diario_aulas');
  const chamadas = readTable('diario_chamadas');
  const notas = readTable('diario_notas');

  console.log(
    `[Migração] Encontrados -> usuários: ${usuarios.length}, alunos: ${alunos.length}, aulas: ${aulas.length}, chamadas: ${chamadas.length}, notas: ${notas.length}`,
  );

  await withTransaction(async (client) => {
    for (const u of usuarios) {
      await client.query(
        `INSERT INTO diario_usuarios
           (id, username, nome, password_hash, must_change_password, ativo)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (id) DO UPDATE SET
           username = EXCLUDED.username,
           nome = EXCLUDED.nome,
           password_hash = EXCLUDED.password_hash,
           must_change_password = EXCLUDED.must_change_password,
           ativo = EXCLUDED.ativo,
           updated_at = NOW()`,
        [
          u.id,
          String(u.username || '').trim().toLowerCase(),
          u.nome,
          u.password_hash,
          Boolean(u.must_change_password),
          Boolean(u.ativo),
        ],
      );
    }

    for (const a of alunos) {
      await client.query(
        `INSERT INTO diario_alunos
           (id, turma_id, matricula, nome, email, notebook, patrimonio, ativo)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (id) DO UPDATE SET
           turma_id = EXCLUDED.turma_id,
           matricula = EXCLUDED.matricula,
           nome = EXCLUDED.nome,
           email = EXCLUDED.email,
           notebook = EXCLUDED.notebook,
           patrimonio = EXCLUDED.patrimonio,
           ativo = EXCLUDED.ativo`,
        [
          a.id,
          a.turma_id,
          a.matricula || '',
          a.nome || '',
          a.email || '',
          a.notebook || '',
          a.patrimonio || '',
          Boolean(a.ativo),
        ],
      );
    }

    for (const l of aulas) {
      await client.query(
        `INSERT INTO diario_aulas
           (id, turma_id, uc_codigo, semestre, data, semana, qtd_aulas, professor, status,
            aula_teorica, aula_pratica, avaliacao, capacidades, recursos)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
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

    for (const c of chamadas) {
      await client.query(
        `INSERT INTO diario_chamadas
           (id, aula_id, aluno_id, turma_id, uc_codigo, semestre, codigo)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (id) DO UPDATE SET
           codigo = EXCLUDED.codigo,
           updated_at = NOW()`,
        [c.id, c.aula_id, c.aluno_id, c.turma_id, c.uc_codigo, Number(c.semestre), c.codigo],
      );
    }

    for (const n of notas) {
      await client.query(
        `INSERT INTO diario_notas
           (id, turma_id, uc_codigo, semestre, aluno_id, nota)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (id) DO UPDATE SET
           nota = EXCLUDED.nota,
           updated_at = NOW()`,
        [n.id, n.turma_id, n.uc_codigo, Number(n.semestre), n.aluno_id, n.nota],
      );
    }
  });

  sqlite.close();
  await pool.end();
  console.log('[Migração] Concluída com sucesso no PostgreSQL!');
};

run().catch(async (err) => {
  console.error('[Migração] Erro:', err);
  await pool.end();
  process.exit(1);
});
