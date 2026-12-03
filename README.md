# Diário de Classe SENAI-SP — Controle de Frequência e Conteúdos (2027)

Sistema web full-stack (**React + Vite + Express + PostgreSQL + JWT + Docker Compose**) para controle de frequência, carga horária e planejamento de conteúdos das turmas **DEV01** (Qua/Sex) e **DEV02** (Ter/Qui) em **Osvaldo Cruz – SP**.

## Arquitetura e Segurança

- **Backend modular em Express + PostgreSQL (`pg`)**: queries 100% parametrizadas e validação estrita de entrada com **Zod**.
- **Autenticação JWT de alta segurança**:
  - **Access Token (JWT HS256, 15 min)** em cookie `HttpOnly; Secure; SameSite=Strict`.
  - **Refresh Token rotativo (8h)** armazenado apenas como hash SHA-256 em `diario_refresh_tokens`, com **detecção de reuso** (revoga toda a família de tokens se um token revogado for reutilizado).
  - **Troca obrigatória de senha inicial**: bloqueia todas as rotas `/api/*` até o instrutor definir uma senha forte (mín. 10 caracteres, maiúscula, minúscula e número/símbolo).
  - **Hash de senha**: `scrypt` endurecido (`N=32768, r=8, p=1`) com `timingSafeEqual` e atualização automática de hashes legados migrados do SQLite.
  - **Proteção contra força bruta**: rate limiting por IP real (`CF-Connecting-IP` / `trust proxy`) + bloqueio de conta (`locked_until`) após 5 tentativas inválidas.
- **Hardening HTTP e Docker**:
  - `helmet` com **CSP restritiva**, `HSTS`, `X-Frame-Options: DENY`, `Referrer-Policy: same-origin` e proteção **CSRF** por validação de `Origin`/`Referer`.
  - **Trilha de auditoria (`diario_audit_log`)** para logins, falhas, trocas de senha, alterações de alunos e downloads de backup.
  - **Sem modo offline**: o frontend nunca exibe dados sem sessão autenticada no servidor.
  - **Containers isolados**: app roda como usuário não-root (`node`), filesystem `read_only`, `cap_drop: ALL`, `no-new-privileges`, porta exposta apenas em `127.0.0.1:3001`, e PostgreSQL sem porta exposta para o host.

## Como executar com Docker Compose (Local ou OCI)

1. Crie o arquivo `.env` a partir do exemplo e gere segredos fortes:
   ```bash
   cp .env.example .env
   openssl rand -hex 48   # use como JWT_SECRET
   openssl rand -hex 24   # use como POSTGRES_PASSWORD
   ```
   > Na **OCI atrás de Nginx + Cloudflare (HTTPS)**, configure:
   > - `APP_ORIGIN=https://seu-subdominio.seudominio.com.br`
   > - `TRUST_PROXY=1`
   > - `COOKIE_SECURE=true`

2. Suba os containers:
   ```bash
   docker compose up --build -d
   ```

3. Verifique a saúde da aplicação:
   ```bash
   curl http://127.0.0.1:3001/api/health
   ```

## Migrar dados do antigo SQLite (`data/diario.db`)

Se você já possui dados em `data/diario.db`, execute a migração dentro do container da aplicação montando o arquivo somente leitura:

```bash
docker compose run --rm -v "$(pwd)/data:/tmp/sqlite:ro" app node server/scripts/migrate-sqlite-to-pg.js /tmp/sqlite/diario.db
```

## Backup do PostgreSQL

- **Pela interface web:** botão **Backup** na barra superior (baixa JSON estruturado sem hashes/tokens e registra auditoria).
- **Via `pg_dump` no servidor/OCI:**
  ```bash
  docker compose exec -T db pg_dump -U diario_app diario_senai | gzip > backup-$(date +%F).sql.gz
  ```

## Acesso inicial dos instrutores

No primeiro boot (caso a tabela `diario_usuarios` esteja vazia), o servidor cria:
- `wagner.sabor@sp.senai.br`
- `irineu.souza@sp.senai.br`

A senha inicial é definida em `DEFAULT_INSTRUCTOR_PASSWORD` no `.env` (padrão `Senai@2027!`) e **exige troca obrigatória no primeiro acesso**.
