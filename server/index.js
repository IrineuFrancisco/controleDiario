import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import {
  SEED_STUDENTS,
  getTurmaUcs,
  generateUcLessons2027,
} from '../src/data/academico2027.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const DB_PATH = path.join(DATA_DIR, 'diario.db');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const PORT = Number(process.env.PORT || 3001);
const HOST = process.env.HOST || '0.0.0.0';

// Lista opcional de IPs autorizados (ex.: ALLOWED_IPS=127.0.0.1,10.111.3.17,10.111.3.20)
const ALLOWED_IPS = (process.env.ALLOWED_IPS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const SESSION_COOKIE = 'diario_session';
const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 horas
const LOGIN_MAX_ATTEMPTS = 5;
const LOGIN_WINDOW_MS = 10 * 60 * 1000; // 10 minutos
const DEFAULT_INITIAL_PASSWORD = process.env.DEFAULT_INSTRUCTOR_PASSWORD || 'senai2027';

fs.mkdirSync(DATA_DIR, { recursive: true });

// =====================================================================
// CRIPTOGRAFIA DE SENHAS (scrypt nativo do Node.js)
// =====================================================================
const hashPassword = (plain) => {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(plain), salt, 64).toString('hex');
  return `${salt}:${derived}`;
};

const verifyPassword = (plain, storedHash) => {
  const [salt, keyHex] = String(storedHash || '').split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(String(plain), salt, 64);
  const expected = Buffer.from(keyHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
};

// =====================================================================
// BANCO DE DADOS LOCAL (SQLite embutido no Node.js)
// =====================================================================
const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS diario_usuarios (
    id TEXT PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    nome TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    must_change_password INTEGER NOT NULL DEFAULT 1,
    ativo INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS diario_alunos (
    id TEXT PRIMARY KEY,
    turma_id TEXT NOT NULL,
    matricula TEXT NOT NULL,
    nome TEXT NOT NULL,
    email TEXT DEFAULT '',
    notebook TEXT DEFAULT '',
    patrimonio TEXT DEFAULT '',
    ativo INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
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
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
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
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_diario_chamadas_uc
    ON diario_chamadas (turma_id, uc_codigo, semestre);

  CREATE TABLE IF NOT EXISTS diario_notas (
    id TEXT PRIMARY KEY,
    turma_id TEXT NOT NULL,
    uc_codigo TEXT NOT NULL,
    semestre INTEGER NOT NULL,
    aluno_id TEXT NOT NULL REFERENCES diario_alunos(id) ON DELETE CASCADE,
    nota REAL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

// Seed inicial e migração automática dos usuários instrutores
const ensureDefaultUsers = () => {
  const count = db.prepare('SELECT COUNT(*) AS total FROM diario_usuarios').get().total;
  if (count === 0) {
    const insert = db.prepare(`
      INSERT INTO diario_usuarios (id, username, nome, password_hash, must_change_password, ativo)
      VALUES (?, ?, ?, ?, 1, 1)
    `);
    insert.run('inst_wagner', 'wagner.sabor@sp.senai.br', 'WAGNER', hashPassword(DEFAULT_INITIAL_PASSWORD));
    insert.run('inst_irineu', 'irineu.souza@sp.senai.br', 'IRINEU', hashPassword(DEFAULT_INITIAL_PASSWORD));
  } else {
    db.prepare(
      "UPDATE diario_usuarios SET username = 'wagner.sabor@sp.senai.br', updated_at = datetime('now') WHERE id = 'inst_wagner' AND username = 'wagner'",
    ).run();
    db.prepare(
      "UPDATE diario_usuarios SET username = 'irineu.souza@sp.senai.br', updated_at = datetime('now') WHERE id = 'inst_irineu' AND username = 'irineu'",
    ).run();
  }
};
ensureDefaultUsers();

// =====================================================================
// SESSÕES E RATE LIMIT DE LOGIN
// =====================================================================
const sessions = new Map(); // token -> { userId, username, nome, expiresAt }
const loginAttempts = new Map(); // ip -> { count, resetAt }

const getClientIp = (req) => {
  const raw = req.socket?.remoteAddress || '';
  return raw.startsWith('::ffff:') ? raw.slice(7) : raw;
};

const isIpAllowed = (ip) => {
  if (ALLOWED_IPS.length === 0) return true;
  if (ip === '127.0.0.1' || ip === '::1') return true;
  return ALLOWED_IPS.includes(ip);
};

const parseCookies = (req) => {
  const header = req.headers.cookie || '';
  const out = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      out[k] = decodeURIComponent(v);
    }
  }
  return out;
};

const getSession = (req) => {
  const cookies = parseCookies(req);
  const token = cookies[SESSION_COOKIE];
  if (!token) return null;
  const session = sessions.get(token);
  if (!session) return null;
  if (Date.now() > session.expiresAt) {
    sessions.delete(token);
    return null;
  }
  return { token, ...session };
};

const buildSessionCookie = (req, token, maxAgeSeconds) => {
  const isHttps = req.headers['x-forwarded-proto'] === 'https';
  const parts = [
    `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'SameSite=Strict',
    'Path=/',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (isHttps) parts.push('Secure');
  return parts.join('; ');
};

const checkRateLimit = (ip) => {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || now > entry.resetAt) return { blocked: false };
  if (entry.count >= LOGIN_MAX_ATTEMPTS) {
    const minsLeft = Math.ceil((entry.resetAt - now) / 60000);
    return { blocked: true, minsLeft };
  }
  return { blocked: false };
};

const recordFailedLogin = (ip) => {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(ip, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
  } else {
    entry.count += 1;
  }
};

const clearFailedLogins = (ip) => {
  loginAttempts.delete(ip);
};

// =====================================================================
// HELPERS DE CONSULTA / SEED
// =====================================================================
const toPlain = (row) => (row ? { ...row } : null);

const ensureSeedStudents = (turmaId) => {
  const countRow = db
    .prepare('SELECT COUNT(*) AS total FROM diario_alunos WHERE turma_id = ?')
    .get(turmaId);

  if (countRow.total === 0 && SEED_STUDENTS[turmaId]?.length) {
    const insert = db.prepare(`
      INSERT OR IGNORE INTO diario_alunos
        (id, turma_id, matricula, nome, email, notebook, patrimonio, ativo)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1)
    `);
    db.exec('BEGIN');
    try {
      for (const s of SEED_STUDENTS[turmaId]) {
        insert.run(
          s.id,
          s.turma_id,
          s.matricula || '',
          s.nome || '',
          s.email || '',
          s.notebook || '',
          s.patrimonio || '',
        );
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }
};

const getActiveStudents = (turmaId) => {
  ensureSeedStudents(turmaId);
  const rows = db
    .prepare('SELECT * FROM diario_alunos WHERE turma_id = ? AND ativo = 1')
    .all(turmaId)
    .map((r) => ({ ...r, ativo: Boolean(r.ativo) }));
  return rows.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
};

const ensureLessons = (turmaId, ucCodigo, semestre) => {
  const uc = getTurmaUcs(turmaId, semestre).find((u) => u.codigo === ucCodigo);
  if (!uc) return [];

  const countRow = db
    .prepare(
      'SELECT COUNT(*) AS total FROM diario_aulas WHERE turma_id = ? AND uc_codigo = ? AND semestre = ?',
    )
    .get(turmaId, ucCodigo, semestre);

  if (countRow.total === 0) {
    const generated = generateUcLessons2027(turmaId, uc, semestre);
    const insert = db.prepare(`
      INSERT OR IGNORE INTO diario_aulas
        (id, turma_id, uc_codigo, semestre, data, semana, qtd_aulas, professor, status,
         aula_teorica, aula_pratica, avaliacao, capacidades, recursos)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    db.exec('BEGIN');
    try {
      for (const l of generated) {
        insert.run(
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
        );
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }

  return db
    .prepare(
      'SELECT * FROM diario_aulas WHERE turma_id = ? AND uc_codigo = ? AND semestre = ? ORDER BY data ASC',
    )
    .all(turmaId, ucCodigo, semestre)
    .map(toPlain);
};

const getAttendanceMap = (turmaId, ucCodigo, semestre) => {
  const rows = db
    .prepare(
      'SELECT id, codigo FROM diario_chamadas WHERE turma_id = ? AND uc_codigo = ? AND semestre = ?',
    )
    .all(turmaId, ucCodigo, semestre);
  const map = {};
  for (const r of rows) {
    map[r.id] = r.codigo;
  }
  return map;
};

const getGradesMap = (turmaId, ucCodigo, semestre) => {
  const rows = db
    .prepare(
      'SELECT aluno_id, nota FROM diario_notas WHERE turma_id = ? AND uc_codigo = ? AND semestre = ?',
    )
    .all(turmaId, ucCodigo, semestre);
  const map = {};
  for (const r of rows) {
    if (r.nota !== null && r.nota !== undefined) {
      map[r.aluno_id] = String(r.nota);
    }
  }
  return map;
};

// =====================================================================
// HELPERS HTTP / ARQUIVOS ESTÁTICOS
// =====================================================================
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

const securityHeaders = () => ({
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'same-origin',
});

const sendJson = (res, status, payload, extraHeaders = {}) => {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...securityHeaders(),
    ...extraHeaders,
  });
  res.end(JSON.stringify(payload));
};

const readBody = (req) =>
  new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 5 * 1024 * 1024) {
        reject(new Error('Payload muito grande'));
      }
    });
    req.on('end', () => {
      if (!body.trim()) return resolve({});
      try {
        resolve(JSON.parse(body));
      } catch {
        reject(new Error('JSON inválido'));
      }
    });
    req.on('error', reject);
  });

const serveStatic = (req, res, pathname) => {
  if (!fs.existsSync(DIST_DIR)) {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', ...securityHeaders() });
    res.end(
      'API do Diário de Classe ativa em /api.\n' +
        'Para servir a interface web por aqui, execute "npm run build" (ou "npm start").',
    );
    return;
  }

  const safePath = path.normalize(pathname).replace(/^(\.\.[/\\])+/, '');
  let filePath = path.join(DIST_DIR, safePath === '/' ? 'index.html' : safePath);

  if (!filePath.startsWith(DIST_DIR)) {
    res.writeHead(403, securityHeaders());
    res.end('Acesso negado');
    return;
  }

  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST_DIR, 'index.html');
  }

  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    ...securityHeaders(),
  });
  fs.createReadStream(filePath).pipe(res);
};

// =====================================================================
// ROTAS DA API LOCAL
// =====================================================================
const server = http.createServer(async (req, res) => {
  const clientIp = getClientIp(req);
  if (!isIpAllowed(clientIp)) {
    return sendJson(res, 403, { error: 'Acesso restrito aos computadores dos instrutores.' });
  }

  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const { pathname, searchParams } = url;

  try {
    // Rotas públicas
    if (req.method === 'GET' && pathname === '/api/health') {
      return sendJson(res, 200, { ok: true, mode: 'local-server' });
    }

    if (req.method === 'POST' && pathname === '/api/auth/login') {
      const rate = checkRateLimit(clientIp);
      if (rate.blocked) {
        return sendJson(res, 429, {
          error: `Muitas tentativas inválidas. Aguarde ${rate.minsLeft} minuto(s) para tentar novamente.`,
        });
      }

      const { username, password } = await readBody(req);
      const cleanUser = String(username || '').trim().toLowerCase();
      const user = db
        .prepare('SELECT * FROM diario_usuarios WHERE username = ? AND ativo = 1')
        .get(cleanUser);

      if (!user || !verifyPassword(password, user.password_hash)) {
        recordFailedLogin(clientIp);
        return sendJson(res, 401, { error: 'Usuário ou senha inválidos.' });
      }

      clearFailedLogins(clientIp);
      const token = crypto.randomBytes(32).toString('hex');
      sessions.set(token, {
        userId: user.id,
        username: user.username,
        nome: user.nome,
        expiresAt: Date.now() + SESSION_TTL_MS,
      });

      return sendJson(
        res,
        200,
        {
          user: {
            id: user.id,
            username: user.username,
            nome: user.nome,
            mustChangePassword: Boolean(user.must_change_password),
          },
        },
        { 'Set-Cookie': buildSessionCookie(req, token, Math.floor(SESSION_TTL_MS / 1000)) },
      );
    }

    if (req.method === 'POST' && pathname === '/api/auth/logout') {
      const current = getSession(req);
      if (current) sessions.delete(current.token);
      return sendJson(
        res,
        200,
        { ok: true },
        { 'Set-Cookie': buildSessionCookie(req, '', 0) },
      );
    }

    if (req.method === 'GET' && pathname === '/api/auth/me') {
      const current = getSession(req);
      if (!current) {
        return sendJson(res, 401, { authenticated: false });
      }
      const user = db
        .prepare('SELECT id, username, nome, must_change_password FROM diario_usuarios WHERE id = ? AND ativo = 1')
        .get(current.userId);
      if (!user) {
        sessions.delete(current.token);
        return sendJson(res, 401, { authenticated: false });
      }
      return sendJson(res, 200, {
        authenticated: true,
        user: {
          id: user.id,
          username: user.username,
          nome: user.nome,
          mustChangePassword: Boolean(user.must_change_password),
        },
      });
    }

    // Todas as demais rotas /api/* exigem instrutor autenticado
    if (pathname.startsWith('/api/')) {
      const session = getSession(req);
      if (!session) {
        return sendJson(res, 401, { error: 'Sessão expirada ou não autenticada.' });
      }

      // Troca de senha do instrutor logado
      if (req.method === 'POST' && pathname === '/api/auth/change-password') {
        const { currentPassword, newPassword } = await readBody(req);
        if (!newPassword || String(newPassword).length < 6) {
          return sendJson(res, 400, { error: 'A nova senha deve ter pelo menos 6 caracteres.' });
        }
        const user = db
          .prepare('SELECT * FROM diario_usuarios WHERE id = ? AND ativo = 1')
          .get(session.userId);
        if (!user || !verifyPassword(currentPassword, user.password_hash)) {
          return sendJson(res, 400, { error: 'Senha atual incorreta.' });
        }
        db.prepare(
          "UPDATE diario_usuarios SET password_hash = ?, must_change_password = 0, updated_at = datetime('now') WHERE id = ?",
        ).run(hashPassword(newPassword), user.id);
        return sendJson(res, 200, { ok: true });
      }

      // Backup do banco SQLite (restrito a instrutor autenticado)
      if (req.method === 'GET' && pathname === '/api/backup') {
        db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
        const stamp = new Date().toISOString().slice(0, 10);
        const data = fs.readFileSync(DB_PATH);
        res.writeHead(200, {
          'Content-Type': 'application/octet-stream',
          'Content-Disposition': `attachment; filename="diario-backup-${stamp}.db"`,
          'Cache-Control': 'no-store',
          ...securityHeaders(),
        });
        res.end(data);
        return;
      }

      // ALUNOS
      if (req.method === 'GET' && pathname === '/api/students') {
        const turmaId = searchParams.get('turmaId') || 'DEV01';
        return sendJson(res, 200, { data: getActiveStudents(turmaId), source: 'server' });
      }

      if (req.method === 'PUT' && pathname === '/api/students') {
        const s = await readBody(req);
        if (!s.id || !s.turma_id || !s.nome) {
          return sendJson(res, 400, { error: 'Campos obrigatórios: id, turma_id, nome' });
        }
        db.prepare(`
          INSERT INTO diario_alunos (id, turma_id, matricula, nome, email, notebook, patrimonio, ativo)
          VALUES (?, ?, ?, ?, ?, ?, ?, 1)
          ON CONFLICT(id) DO UPDATE SET
            turma_id = excluded.turma_id,
            matricula = excluded.matricula,
            nome = excluded.nome,
            email = excluded.email,
            notebook = excluded.notebook,
            patrimonio = excluded.patrimonio,
            ativo = 1
        `).run(
          s.id,
          s.turma_id,
          s.matricula || '',
          s.nome,
          s.email || '',
          s.notebook || '',
          s.patrimonio || '',
        );
        return sendJson(res, 200, { data: getActiveStudents(s.turma_id) });
      }

      if (req.method === 'DELETE' && pathname.startsWith('/api/students/')) {
        const studentId = decodeURIComponent(pathname.slice('/api/students/'.length));
        const turmaId = searchParams.get('turmaId') || 'DEV01';
        db.prepare('UPDATE diario_alunos SET ativo = 0 WHERE id = ?').run(studentId);
        return sendJson(res, 200, { data: getActiveStudents(turmaId) });
      }

      // AULAS / CONTEÚDOS
      if (req.method === 'GET' && pathname === '/api/lessons') {
        const turmaId = searchParams.get('turmaId') || 'DEV01';
        const ucCodigo = searchParams.get('ucCodigo') || '';
        const semestre = Number(searchParams.get('semestre') || 1);
        return sendJson(res, 200, {
          data: ensureLessons(turmaId, ucCodigo, semestre),
          source: 'server',
        });
      }

      if (req.method === 'GET' && pathname === '/api/lessons/turma') {
        const turmaId = searchParams.get('turmaId') || 'DEV01';
        const semestre = Number(searchParams.get('semestre') || 1);
        const ucs = getTurmaUcs(turmaId, semestre);
        const result = {};
        for (const uc of ucs) {
          result[uc.codigo] = ensureLessons(turmaId, uc.codigo, semestre);
        }
        return sendJson(res, 200, { data: result, source: 'server' });
      }

      if (req.method === 'PUT' && pathname === '/api/lessons') {
        const l = await readBody(req);
        if (!l.id || !l.turma_id || !l.uc_codigo || !l.data) {
          return sendJson(res, 400, { error: 'Campos obrigatórios da aula ausentes' });
        }
        db.prepare(`
          INSERT INTO diario_aulas
            (id, turma_id, uc_codigo, semestre, data, semana, qtd_aulas, professor, status,
             aula_teorica, aula_pratica, avaliacao, capacidades, recursos, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
          ON CONFLICT(id) DO UPDATE SET
            data = excluded.data,
            semana = excluded.semana,
            qtd_aulas = excluded.qtd_aulas,
            professor = excluded.professor,
            status = excluded.status,
            aula_teorica = excluded.aula_teorica,
            aula_pratica = excluded.aula_pratica,
            avaliacao = excluded.avaliacao,
            capacidades = excluded.capacidades,
            recursos = excluded.recursos,
            updated_at = datetime('now')
        `).run(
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
        );
        return sendJson(res, 200, {
          data: ensureLessons(l.turma_id, l.uc_codigo, Number(l.semestre)),
        });
      }

      // CHAMADA / FREQUÊNCIA
      if (req.method === 'GET' && pathname === '/api/attendance') {
        const turmaId = searchParams.get('turmaId') || 'DEV01';
        const ucCodigo = searchParams.get('ucCodigo') || '';
        const semestre = Number(searchParams.get('semestre') || 1);
        return sendJson(res, 200, {
          data: getAttendanceMap(turmaId, ucCodigo, semestre),
        });
      }

      if (req.method === 'POST' && pathname === '/api/attendance/batch') {
        const { turmaId, ucCodigo, semestre, entries = [] } = await readBody(req);
        const upsert = db.prepare(`
          INSERT INTO diario_chamadas
            (id, aula_id, aluno_id, turma_id, uc_codigo, semestre, codigo, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))
          ON CONFLICT(id) DO UPDATE SET
            codigo = excluded.codigo,
            updated_at = datetime('now')
        `);
        const del = db.prepare('DELETE FROM diario_chamadas WHERE id = ?');

        db.exec('BEGIN');
        try {
          for (const { aulaId, alunoId, codigo } of entries) {
            const id = `${aulaId}__${alunoId}`;
            const clean = String(codigo ?? '').trim().toUpperCase();
            if (!clean) {
              del.run(id);
            } else {
              upsert.run(id, aulaId, alunoId, turmaId, ucCodigo, Number(semestre), clean);
            }
          }
          db.exec('COMMIT');
        } catch (err) {
          db.exec('ROLLBACK');
          throw err;
        }

        return sendJson(res, 200, {
          data: getAttendanceMap(turmaId, ucCodigo, Number(semestre)),
        });
      }

      // NOTAS
      if (req.method === 'GET' && pathname === '/api/grades') {
        const turmaId = searchParams.get('turmaId') || 'DEV01';
        const ucCodigo = searchParams.get('ucCodigo') || '';
        const semestre = Number(searchParams.get('semestre') || 1);
        return sendJson(res, 200, {
          data: getGradesMap(turmaId, ucCodigo, semestre),
        });
      }

      if (req.method === 'PUT' && pathname === '/api/grades') {
        const { turmaId, ucCodigo, semestre, alunoId, nota } = await readBody(req);
        const id = `${turmaId}_${ucCodigo}_${semestre}__${alunoId}`;
        const clean = String(nota ?? '').trim();

        if (clean === '') {
          db.prepare('DELETE FROM diario_notas WHERE id = ?').run(id);
        } else {
          db.prepare(`
            INSERT INTO diario_notas (id, turma_id, uc_codigo, semestre, aluno_id, nota, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
            ON CONFLICT(id) DO UPDATE SET
              nota = excluded.nota,
              updated_at = datetime('now')
          `).run(id, turmaId, ucCodigo, Number(semestre), alunoId, Number(clean));
        }

        return sendJson(res, 200, {
          data: getGradesMap(turmaId, ucCodigo, Number(semestre)),
        });
      }

      return sendJson(res, 404, { error: 'Rota da API não encontrada' });
    }

    // Frontend compilado (dist/)
    return serveStatic(req, res, pathname);
  } catch (err) {
    console.error('[Erro API]', err);
    return sendJson(res, 500, { error: err.message || 'Erro interno no servidor local' });
  }
});

const getLanAddresses = () => {
  const nets = os.networkInterfaces();
  const ips = [];
  for (const iface of Object.values(nets)) {
    for (const addr of iface || []) {
      if (addr.family === 'IPv4' && !addr.internal) {
        ips.push(addr.address);
      }
    }
  }
  return ips;
};

server.listen(PORT, HOST, () => {
  console.log('\n==============================================================');
  console.log('  SENAI-SP · Diário de Classe — Servidor Local Protegido');
  console.log('==============================================================');
  console.log(`  Local:        http://localhost:${PORT}`);
  for (const ip of getLanAddresses()) {
    console.log(`  Rede local:   http://${ip}:${PORT}`);
  }
  console.log(`  Banco SQLite: ${DB_PATH}`);
  console.log(
    `  Filtro IP:    ${ALLOWED_IPS.length ? ALLOWED_IPS.join(', ') : 'Desativado (use ALLOWED_IPS para restringir)'}`,
  );
  console.log('==============================================================\n');
});
