-- =====================================================================
-- SCHEMA SUPABASE - DIÁRIO DE CLASSE SENAI (FREQUÊNCIA E CONTEÚDOS 2027)
-- Prefixo "diario_" para conviver sem conflitos no mesmo projeto do sistemaChamada
-- Execute este script no SQL Editor do Supabase.
-- =====================================================================

-- 1. Alunos por turma
create table if not exists public.diario_alunos (
  id text primary key,
  turma_id text not null,
  matricula text not null,
  nome text not null,
  email text default '',
  notebook text default '',
  patrimonio text default '',
  ativo boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists idx_diario_alunos_turma on public.diario_alunos (turma_id, ativo);

-- 2. Planejamento e Diário de Conteúdos por dia/UC
create table if not exists public.diario_aulas (
  id text primary key,
  turma_id text not null,
  uc_codigo text not null,
  semestre integer not null,
  data date not null,
  semana integer,
  qtd_aulas integer not null default 0,
  professor text not null default '',
  status text not null default 'NÃO PLANEJADO',
  aula_teorica text not null default '',
  aula_pratica text not null default '',
  avaliacao text not null default '',
  capacidades text not null default '',
  recursos text not null default '',
  updated_at timestamptz not null default now()
);

create index if not exists idx_diario_aulas_filtro on public.diario_aulas (turma_id, uc_codigo, semestre, data);

-- 3. Registro de Chamada (P, F, A, R ou número de faltas parciais 1..9)
create table if not exists public.diario_chamadas (
  id text primary key, -- formato: "{aula_id}__{aluno_id}"
  aula_id text not null references public.diario_aulas(id) on delete cascade,
  aluno_id text not null references public.diario_alunos(id) on delete cascade,
  turma_id text not null,
  uc_codigo text not null,
  semestre integer not null,
  codigo text not null,
  updated_at timestamptz not null default now()
);

create index if not exists idx_diario_chamadas_uc on public.diario_chamadas (turma_id, uc_codigo, semestre);

-- 4. Notas por aluno / UC / semestre
create table if not exists public.diario_notas (
  id text primary key, -- formato: "{turma_id}_{uc_codigo}_{semestre}__{aluno_id}"
  turma_id text not null,
  uc_codigo text not null,
  semestre integer not null,
  aluno_id text not null references public.diario_alunos(id) on delete cascade,
  nota numeric(5,2),
  updated_at timestamptz not null default now()
);

-- =====================================================================
-- RLS (Row Level Security) - políticas de acesso
-- Ajuste conforme a autenticação adotada pela sua unidade SENAI.
-- =====================================================================
alter table public.diario_alunos enable row level security;
alter table public.diario_aulas enable row level security;
alter table public.diario_chamadas enable row level security;
alter table public.diario_notas enable row level security;

drop policy if exists "diario_alunos_all" on public.diario_alunos;
create policy "diario_alunos_all" on public.diario_alunos for all using (true) with check (true);

drop policy if exists "diario_aulas_all" on public.diario_aulas;
create policy "diario_aulas_all" on public.diario_aulas for all using (true) with check (true);

drop policy if exists "diario_chamadas_all" on public.diario_chamadas;
create policy "diario_chamadas_all" on public.diario_chamadas for all using (true) with check (true);

drop policy if exists "diario_notas_all" on public.diario_notas;
create policy "diario_notas_all" on public.diario_notas for all using (true) with check (true);
