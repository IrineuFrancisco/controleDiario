import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { query } from '../db/pool.js';
import { getActiveStudents, ensureLessons, getAttendanceMap } from '../db/queries.js';
import { getTurmaUcs, calculateStudentAttendance, TURMAS_2027 } from '../../src/data/academico2027.js';
import { isMailerConfigured, sendMail } from './mailer.js';
import { buildAbsenceEmail } from './notificationTemplate.js';
import { logAudit } from '../security/audit.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const getAbsenceCountForCode = (code, qtdAulasDia) => {
  const clean = String(code ?? '').trim().toUpperCase();
  if (!clean || clean === 'P' || clean === 'R' || clean === 'A') return 0;
  if (clean === 'F') return Number(qtdAulasDia) || 0;
  const num = Number(clean);
  if (!Number.isNaN(num) && num > 0) return Math.min(num, Number(qtdAulasDia) || num);
  return 0;
};

const classifyRisk = (pctLimiteUsado) => {
  if (pctLimiteUsado > 100) return 'ULTRAPASSADO';
  if (pctLimiteUsado >= 80) return 'CRITICO';
  if (pctLimiteUsado >= env.NOTIFY_RISK_THRESHOLD_PCT) return 'ATENCAO';
  return 'INFORMATIVO';
};

export const previewLessonNotifications = async ({ turmaId, ucCodigo, semestre, aulaId }) => {
  const uc = getTurmaUcs(turmaId, semestre).find((u) => u.codigo === ucCodigo);
  if (!uc) {
    const err = new Error('Unidade Curricular não encontrada.');
    err.status = 404;
    throw err;
  }

  const [students, lessons, attendanceMap, sentRes] = await Promise.all([
    getActiveStudents(turmaId),
    ensureLessons(turmaId, ucCodigo, semestre),
    getAttendanceMap(turmaId, ucCodigo, semestre),
    query(
      `SELECT aluno_id, MAX(created_at) AS last_sent_at
       FROM diario_notificacoes
       WHERE aula_id = $1 AND status = 'SENT'
       GROUP BY aluno_id`,
      [aulaId],
    ),
  ]);

  const lesson = lessons.find((l) => l.id === aulaId);
  if (!lesson) {
    const err = new Error('Aula não encontrada.');
    err.status = 404;
    throw err;
  }

  const sentByStudent = new Map(sentRes.rows.map((r) => [r.aluno_id, r.last_sent_at]));
  const limiteFaltas = Math.max(1, Math.floor(uc.totalAulas * 0.25));
  const candidates = [];

  for (const student of students) {
    const code = attendanceMap[`${aulaId}__${student.id}`];
    const faltasDia = getAbsenceCountForCode(code, lesson.qtd_aulas);
    if (faltasDia <= 0) continue;

    const stats = calculateStudentAttendance(student.id, lessons, attendanceMap, uc.totalAulas);
    const pctLimiteUsado = Math.round((stats.qtdFaltas / limiteFaltas) * 100);
    const nivelRisco = classifyRisk(pctLimiteUsado);
    const eligibleByRisk = pctLimiteUsado >= env.NOTIFY_RISK_THRESHOLD_PCT;
    const email = String(student.email || '').trim();
    const hasValidEmail = EMAIL_REGEX.test(email);
    const lastNotifiedAt = sentByStudent.get(student.id) || null;
    const alreadyNotified = Boolean(lastNotifiedAt);

    candidates.push({
      alunoId: student.id,
      nome: student.nome,
      matricula: student.matricula || '',
      email,
      hasValidEmail,
      codigo: String(code || '').toUpperCase(),
      faltasDia,
      faltasAcumuladas: stats.qtdFaltas,
      limiteFaltas,
      pctLimiteUsado,
      pctPresencaPrevista: Number(stats.pctPrevisto.toFixed(1)),
      nivelRisco,
      eligibleByRisk,
      alreadyNotified,
      lastNotifiedAt,
      defaultSelected: eligibleByRisk && hasValidEmail && !alreadyNotified,
    });
  }

  candidates.sort((a, b) => b.pctLimiteUsado - a.pctLimiteUsado || a.nome.localeCompare(b.nome, 'pt-BR'));

  return {
    lesson: {
      id: lesson.id,
      data: lesson.data,
      semana: lesson.semana,
      qtd_aulas: lesson.qtd_aulas,
    },
    uc: {
      codigo: uc.codigo,
      nome: uc.nome,
      totalAulas: uc.totalAulas,
      limiteFaltas,
    },
    riskThresholdPct: env.NOTIFY_RISK_THRESHOLD_PCT,
    mailerConfigured: isMailerConfigured(),
    candidates,
  };
};

export const sendLessonNotifications = async ({
  turmaId,
  ucCodigo,
  semestre,
  aulaId,
  studentIds = null,
  mode = 'MANUAL',
  triggeredBy = 'Sistema',
  userId = null,
  username = null,
  ip = '',
}) => {
  const preview = await previewLessonNotifications({ turmaId, ucCodigo, semestre, aulaId });
  const turmaNome = TURMAS_2027[turmaId]?.nome || turmaId;

  const selectedSet = Array.isArray(studentIds) ? new Set(studentIds) : null;
  const targets = preview.candidates.filter((c) => {
    if (selectedSet) return selectedSet.has(c.alunoId);
    return c.defaultSelected;
  });

  const results = [];
  let sent = 0;
  let failed = 0;
  let skipped = 0;

  for (const c of targets) {
    if (!c.hasValidEmail) {
      skipped += 1;
      results.push({ alunoId: c.alunoId, nome: c.nome, status: 'SKIPPED', reason: 'Sem e-mail válido' });
      continue;
    }

    const { subject, html, text } = buildAbsenceEmail({
      studentName: c.nome,
      turmaNome,
      ucCodigo: preview.uc.codigo,
      ucNome: preview.uc.nome,
      dataAula: preview.lesson.data,
      faltasDia: c.faltasDia,
      qtdAulasDia: preview.lesson.qtd_aulas,
      faltasAcumuladas: c.faltasAcumuladas,
      limiteFaltas: c.limiteFaltas,
      pctLimiteUsado: c.pctLimiteUsado,
      pctPresencaPrevista: c.pctPresencaPrevista,
      nivelRisco: c.nivelRisco,
    });

    const id = `ntf_${crypto.randomUUID().slice(0, 12)}`;
    try {
      const mailRes = await sendMail({ to: c.email, subject, html, text });
      await query(
        `INSERT INTO diario_notificacoes
           (id, aula_id, aluno_id, turma_id, uc_codigo, semestre, data_aula, canal, destinatario,
            faltas_dia, faltas_acumuladas, limite_faltas, pct_limite_usado, nivel_risco,
            modo_disparo, status, provider, provider_message_id, erro, enviado_por)
         VALUES ($1,$2,$3,$4,$5,$6,$7,'email',$8,$9,$10,$11,$12,$13,$14,'SENT',$15,$16,'',$17)`,
        [
          id,
          aulaId,
          c.alunoId,
          turmaId,
          ucCodigo,
          semestre,
          preview.lesson.data,
          c.email,
          c.faltasDia,
          c.faltasAcumuladas,
          c.limiteFaltas,
          c.pctLimiteUsado,
          c.nivelRisco,
          mode,
          mailRes.provider,
          mailRes.messageId || '',
          triggeredBy,
        ],
      );
      sent += 1;
      results.push({ alunoId: c.alunoId, nome: c.nome, email: c.email, status: 'SENT' });
    } catch (err) {
      await query(
        `INSERT INTO diario_notificacoes
           (id, aula_id, aluno_id, turma_id, uc_codigo, semestre, data_aula, canal, destinatario,
            faltas_dia, faltas_acumuladas, limite_faltas, pct_limite_usado, nivel_risco,
            modo_disparo, status, provider, provider_message_id, erro, enviado_por)
         VALUES ($1,$2,$3,$4,$5,$6,$7,'email',$8,$9,$10,$11,$12,$13,$14,'FAILED',$15,'',$16,$17)`,
        [
          id,
          aulaId,
          c.alunoId,
          turmaId,
          ucCodigo,
          semestre,
          preview.lesson.data,
          c.email,
          c.faltasDia,
          c.faltasAcumuladas,
          c.limiteFaltas,
          c.pctLimiteUsado,
          c.nivelRisco,
          mode,
          env.MAIL_PROVIDER,
          String(err.message || 'Falha no envio').slice(0, 500),
          triggeredBy,
        ],
      );
      failed += 1;
      results.push({
        alunoId: c.alunoId,
        nome: c.nome,
        email: c.email,
        status: 'FAILED',
        error: err.message || 'Falha no envio',
      });
    }
  }

  if (sent > 0 || failed > 0) {
    await logAudit({
      userId,
      username,
      action: mode === 'AUTO' ? 'NOTIFICATIONS_AUTO_SENT' : 'NOTIFICATIONS_SENT',
      details: { turmaId, ucCodigo, semestre, aulaId, sent, failed, skipped },
      ip,
    });
  }

  return { sent, failed, skipped, results };
};

export const getNotificationHistory = async ({ turmaId, ucCodigo, semestre, limit = 100 }) => {
  const { rows } = await query(
    `SELECT n.*, a.nome AS aluno_nome, a.matricula AS aluno_matricula
     FROM diario_notificacoes n
     LEFT JOIN diario_alunos a ON a.id = n.aluno_id
     WHERE n.turma_id = $1 AND n.uc_codigo = $2 AND n.semestre = $3
     ORDER BY n.created_at DESC
     LIMIT $4`,
    [turmaId, ucCodigo, semestre, limit],
  );
  return rows;
};

const getNowInTimezone = (timeZone) => {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hour12: false,
  });
  const parts = Object.fromEntries(fmt.formatToParts(new Date()).map((p) => [p.type, p.value]));
  return {
    dateISO: `${parts.year}-${parts.month}-${parts.day}`,
    hour: Number(parts.hour),
  };
};

export const runDailyAutoNotifications = async () => {
  if (!env.notifyAutoEnabled || !isMailerConfigured()) return { processedLessons: 0, sent: 0 };

  const { dateISO, hour } = getNowInTimezone(env.NOTIFY_TIMEZONE);
  if (hour < env.NOTIFY_AUTO_HOUR) return { processedLessons: 0, sent: 0 };

  const { rows: todayLessons } = await query(
    `SELECT DISTINCT a.id, a.turma_id, a.uc_codigo, a.semestre
     FROM diario_aulas a
     JOIN diario_chamadas c ON c.aula_id = a.id
     WHERE a.data = $1`,
    [dateISO],
  );

  let totalSent = 0;
  for (const l of todayLessons) {
    const res = await sendLessonNotifications({
      turmaId: l.turma_id,
      ucCodigo: l.uc_codigo,
      semestre: Number(l.semestre),
      aulaId: l.id,
      studentIds: null, // apenas elegíveis pelo patamar de risco e ainda não notificados
      mode: 'AUTO',
      triggeredBy: 'Agendador Diário',
    });
    totalSent += res.sent;
  }

  return { processedLessons: todayLessons.length, sent: totalSent };
};

export const startDailyNotificationScheduler = () => {
  if (!env.notifyAutoEnabled) return null;
  const intervalMs = 5 * 60 * 1000; // verifica a cada 5 minutos
  const timer = setInterval(() => {
    runDailyAutoNotifications().catch((err) => {
      console.error('[Agendador Notificações] Erro:', err.message);
    });
  }, intervalMs);
  timer.unref();
  console.log(
    `  Notificações: Automático ativo às ${String(env.NOTIFY_AUTO_HOUR).padStart(2, '0')}h (${env.NOTIFY_TIMEZONE}) · patamar >= ${env.NOTIFY_RISK_THRESHOLD_PCT}%`,
  );
  return timer;
};
