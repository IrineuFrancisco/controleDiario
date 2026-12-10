import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { env } from './config/env.js';
import { pool, query } from './db/pool.js';
import { initDatabase } from './db/init.js';
import { ipFilterMiddleware } from './middlewares/ipFilter.js';
import { csrfProtection } from './middlewares/csrf.js';
import { apiRateLimiter } from './middlewares/rateLimit.js';
import { requireAuth, requirePasswordChanged } from './middlewares/auth.js';
import { errorHandler } from './middlewares/errorHandler.js';
import authRoutes from './routes/auth.js';
import studentsRoutes from './routes/students.js';
import lessonsRoutes from './routes/lessons.js';
import attendanceRoutes from './routes/attendance.js';
import gradesRoutes from './routes/grades.js';
import occurrencesRoutes from './routes/occurrences.js';
import notificationsRoutes from './routes/notifications.js';
import backupRoutes from './routes/backup.js';
import { startDailyNotificationScheduler } from './services/notifications.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

const app = express();

app.disable('x-powered-by');
app.set('trust proxy', env.trustProxy);

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:'],
        fontSrc: ["'self'", 'data:'],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
      },
    },
    crossOriginEmbedderPolicy: false,
    hsts: env.isProd ? { maxAge: 31536000, includeSubDomains: true } : false,
    frameguard: { action: 'deny' },
    referrerPolicy: { policy: 'same-origin' },
  }),
);

app.use(cookieParser());
app.use(express.json({ limit: '1mb' }));
app.use(ipFilterMiddleware);

// Healthcheck público (usado pelo Docker HEALTHCHECK e monitoramento)
app.get('/api/health', async (_req, res) => {
  try {
    await query('SELECT 1');
    return res.json({ ok: true, mode: 'postgres', env: env.NODE_ENV });
  } catch {
    return res.status(503).json({ ok: false, error: 'Banco de dados indisponível' });
  }
});

// Proteção CSRF + Rate Limit + Cache-Control em todas as rotas /api/*
app.use('/api', (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});
app.use('/api', apiRateLimiter, csrfProtection);

// Rotas de autenticação
app.use('/api/auth', authRoutes);

// Rotas protegidas (exigem JWT válido + senha inicial já alterada)
app.use('/api/students', requireAuth, requirePasswordChanged, studentsRoutes);
app.use('/api/lessons', requireAuth, requirePasswordChanged, lessonsRoutes);
app.use('/api/attendance', requireAuth, requirePasswordChanged, attendanceRoutes);
app.use('/api/grades', requireAuth, requirePasswordChanged, gradesRoutes);
app.use('/api/occurrences', requireAuth, requirePasswordChanged, occurrencesRoutes);
app.use('/api/notifications', requireAuth, requirePasswordChanged, notificationsRoutes);
app.use('/api/backup', requireAuth, requirePasswordChanged, backupRoutes);

// 404 para rotas /api/* desconhecidas
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Rota da API não encontrada.' });
});

// Frontend compilado (dist/)
if (fs.existsSync(DIST_DIR)) {
  app.use(
    express.static(DIST_DIR, {
      index: 'index.html',
      maxAge: '1h',
    }),
  );
  app.use((req, res, next) => {
    if (req.method !== 'GET') return next();
    return res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
} else {
  app.use((req, res, next) => {
    if (req.method !== 'GET') return next();
    return res
      .status(200)
      .type('text/plain; charset=utf-8')
      .send('API do Diário de Classe ativa em /api. Execute "npm run build" para servir o frontend.');
  });
}

app.use(errorHandler);

const start = async () => {
  await initDatabase();

  const server = app.listen(env.PORT, env.HOST, () => {
    console.log('\n==============================================================');
    console.log('  SENAI-SP · Diário de Classe — Express + PostgreSQL + JWT');
    console.log('==============================================================');
    console.log(`  Ambiente:     ${env.NODE_ENV}`);
    console.log(`  Endereço:     http://${env.HOST}:${env.PORT}`);
    console.log(`  Trust Proxy:  ${env.trustProxy}`);
    console.log(
      `  Filtro IP:    ${env.allowedIps.length ? env.allowedIps.join(', ') : 'Desativado (proteção via Cloudflare Access)'}`,
    );
    startDailyNotificationScheduler();
    console.log('==============================================================\n');
  });

  const shutdown = async (signal) => {
    console.log(`\n[Shutdown] Recebido ${signal}. Encerrando servidor...`);
    server.close(async () => {
      await pool.end();
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
};

start().catch((err) => {
  console.error('[Fatal] Falha ao iniciar servidor:', err);
  process.exit(1);
});
