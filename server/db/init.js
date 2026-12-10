import { env } from '../config/env.js';
import { query } from './pool.js';
import { hashPassword } from '../security/password.js';

export const initDatabase = async () => {
  await query(`
    CREATE TABLE IF NOT EXISTS diario_usuarios (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      nome TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      must_change_password BOOLEAN NOT NULL DEFAULT TRUE,
      ativo BOOLEAN NOT NULL DEFAULT TRUE,
      failed_login_attempts INTEGER NOT NULL DEFAULT 0,
      locked_until TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS diario_refresh_tokens (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES diario_usuarios(id) ON DELETE CASCADE,
      token_hash TEXT UNIQUE NOT NULL,
      family_id TEXT NOT NULL,
      expires_at TIMESTAMPTZ NOT NULL,
      revoked_at TIMESTAMPTZ,
      ip_address TEXT DEFAULT '',
      user_agent TEXT DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_diario_refresh_user
      ON diario_refresh_tokens (user_id, revoked_at);
    CREATE INDEX IF NOT EXISTS idx_diario_refresh_family
      ON diario_refresh_tokens (family_id);

    CREATE TABLE IF NOT EXISTS diario_audit_log (
      id BIGSERIAL PRIMARY KEY,
      user_id TEXT,
      username TEXT,
      action TEXT NOT NULL,
      details JSONB NOT NULL DEFAULT '{}'::jsonb,
      ip_address TEXT DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_diario_audit_created
      ON diario_audit_log (created_at DESC);

    CREATE TABLE IF NOT EXISTS diario_alunos (
      id TEXT PRIMARY KEY,
      turma_id TEXT NOT NULL,
      matricula TEXT NOT NULL,
      nome TEXT NOT NULL,
      email TEXT NOT NULL DEFAULT '',
      notebook TEXT NOT NULL DEFAULT '',
      patrimonio TEXT NOT NULL DEFAULT '',
      ativo BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_diario_alunos_turma
      ON diario_alunos (turma_id, ativo);

    CREATE TABLE IF NOT EXISTS diario_aulas (
      id TEXT PRIMARY KEY,
      turma_id TEXT NOT NULL,
      uc_codigo TEXT NOT NULL,
      semestre INTEGER NOT NULL,
      data TEXT NOT NULL,
      semana INTEGER,
      qtd_aulas INTEGER NOT NULL DEFAULT 0,
      professor TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'NÃO PLANEJADO',
      aula_teorica TEXT NOT NULL DEFAULT '',
      aula_pratica TEXT NOT NULL DEFAULT '',
      avaliacao TEXT NOT NULL DEFAULT '',
      capacidades TEXT NOT NULL DEFAULT '',
      recursos TEXT NOT NULL DEFAULT '',
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_diario_aulas_filtro
      ON diario_aulas (turma_id, uc_codigo, semestre, data);

    CREATE TABLE IF NOT EXISTS diario_chamadas (
      id TEXT PRIMARY KEY,
      aula_id TEXT NOT NULL REFERENCES diario_aulas(id) ON DELETE CASCADE,
      aluno_id TEXT NOT NULL REFERENCES diario_alunos(id) ON DELETE CASCADE,
      turma_id TEXT NOT NULL,
      uc_codigo TEXT NOT NULL,
      semestre INTEGER NOT NULL,
      codigo TEXT NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_diario_chamadas_uc
      ON diario_chamadas (turma_id, uc_codigo, semestre);

    CREATE TABLE IF NOT EXISTS diario_notas (
      id TEXT PRIMARY KEY,
      turma_id TEXT NOT NULL,
      uc_codigo TEXT NOT NULL,
      semestre INTEGER NOT NULL,
      aluno_id TEXT NOT NULL REFERENCES diario_alunos(id) ON DELETE CASCADE,
      nota NUMERIC(5,2),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_diario_notas_uc
      ON diario_notas (turma_id, uc_codigo, semestre);

    CREATE TABLE IF NOT EXISTS diario_avaliacoes (
      id TEXT PRIMARY KEY,
      turma_id TEXT NOT NULL,
      uc_codigo TEXT NOT NULL,
      semestre INTEGER NOT NULL,
      nome TEXT NOT NULL,
      tipo TEXT NOT NULL DEFAULT 'Avaliação',
      peso NUMERIC(6,2) NOT NULL DEFAULT 1,
      data TEXT NOT NULL DEFAULT '',
      descricao TEXT NOT NULL DEFAULT '',
      ordem INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_diario_avaliacoes_uc
      ON diario_avaliacoes (turma_id, uc_codigo, semestre, ordem);

    CREATE TABLE IF NOT EXISTS diario_avaliacao_notas (
      id TEXT PRIMARY KEY,
      avaliacao_id TEXT NOT NULL REFERENCES diario_avaliacoes(id) ON DELETE CASCADE,
      aluno_id TEXT NOT NULL REFERENCES diario_alunos(id) ON DELETE CASCADE,
      turma_id TEXT NOT NULL,
      uc_codigo TEXT NOT NULL,
      semestre INTEGER NOT NULL,
      nota NUMERIC(5,2) NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_diario_avaliacao_notas_uc
      ON diario_avaliacao_notas (turma_id, uc_codigo, semestre);

    CREATE TABLE IF NOT EXISTS diario_ocorrencias (
      id TEXT PRIMARY KEY,
      turma_id TEXT NOT NULL,
      semestre INTEGER NOT NULL,
      uc_codigo TEXT NOT NULL DEFAULT '',
      tipo TEXT NOT NULL,
      aluno_id TEXT REFERENCES diario_alunos(id) ON DELETE CASCADE,
      data TEXT NOT NULL,
      horario TEXT NOT NULL DEFAULT '',
      categoria TEXT NOT NULL DEFAULT 'Comunicação Geral',
      titulo TEXT NOT NULL,
      descricao TEXT NOT NULL DEFAULT '',
      registrado_por TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_diario_ocorrencias_turma
      ON diario_ocorrencias (turma_id, semestre, data DESC);
    CREATE INDEX IF NOT EXISTS idx_diario_ocorrencias_aluno
      ON diario_ocorrencias (aluno_id, data DESC);

    CREATE TABLE IF NOT EXISTS diario_notificacoes (
      id TEXT PRIMARY KEY,
      aula_id TEXT NOT NULL REFERENCES diario_aulas(id) ON DELETE CASCADE,
      aluno_id TEXT NOT NULL REFERENCES diario_alunos(id) ON DELETE CASCADE,
      turma_id TEXT NOT NULL,
      uc_codigo TEXT NOT NULL,
      semestre INTEGER NOT NULL,
      data_aula TEXT NOT NULL,
      canal TEXT NOT NULL DEFAULT 'email',
      destinatario TEXT NOT NULL,
      faltas_dia INTEGER NOT NULL,
      faltas_acumuladas INTEGER NOT NULL,
      limite_faltas INTEGER NOT NULL,
      pct_limite_usado INTEGER NOT NULL,
      nivel_risco TEXT NOT NULL DEFAULT 'ATENCAO',
      modo_disparo TEXT NOT NULL DEFAULT 'MANUAL',
      status TEXT NOT NULL,
      provider TEXT NOT NULL DEFAULT '',
      provider_message_id TEXT NOT NULL DEFAULT '',
      erro TEXT NOT NULL DEFAULT '',
      enviado_por TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_diario_notificacoes_aula
      ON diario_notificacoes (aula_id, aluno_id, status);
    CREATE INDEX IF NOT EXISTS idx_diario_notificacoes_uc
      ON diario_notificacoes (turma_id, uc_codigo, semestre, created_at DESC);
  `);

  // Seed inicial de instrutores caso a tabela esteja vazia
  const { rows } = await query('SELECT COUNT(*)::int AS total FROM diario_usuarios');
  if (rows[0].total === 0) {
    const initialHash = hashPassword(env.DEFAULT_INSTRUCTOR_PASSWORD);
    await query(
      `INSERT INTO diario_usuarios (id, username, nome, password_hash, must_change_password, ativo)
       VALUES
         ('inst_wagner', 'wagner.sabor@sp.senai.br', 'WAGNER', $1, TRUE, TRUE),
         ('inst_irineu', 'irineu.souza@sp.senai.br', 'IRINEU', $2, TRUE, TRUE)
       ON CONFLICT (id) DO NOTHING`,
      [initialHash, hashPassword(env.DEFAULT_INSTRUCTOR_PASSWORD)],
    );
  }

  // Limpeza de refresh tokens expirados há mais de 7 dias
  await query(
    `DELETE FROM diario_refresh_tokens
     WHERE expires_at < NOW() - INTERVAL '7 days'`,
  );
};
