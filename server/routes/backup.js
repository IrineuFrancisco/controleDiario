import { Router } from 'express';
import { query } from '../db/pool.js';
import { logAudit } from '../security/audit.js';
import { getClientIp } from '../middlewares/ipFilter.js';

const router = Router();

// Exporta backup estruturado em JSON (excluindo hashes de senha e tokens)
router.get('/', async (req, res, next) => {
  try {
    const [alunos, aulas, chamadas, notas, avaliacoes, avaliacaoNotas, ocorrencias, notificacoes] =
      await Promise.all([
        query('SELECT * FROM diario_alunos ORDER BY turma_id, nome'),
        query('SELECT * FROM diario_aulas ORDER BY turma_id, uc_codigo, semestre, data'),
        query('SELECT * FROM diario_chamadas ORDER BY turma_id, uc_codigo, semestre, id'),
        query('SELECT * FROM diario_notas ORDER BY turma_id, uc_codigo, semestre, id'),
        query('SELECT * FROM diario_avaliacoes ORDER BY turma_id, uc_codigo, semestre, ordem, id'),
        query('SELECT * FROM diario_avaliacao_notas ORDER BY turma_id, uc_codigo, semestre, id'),
        query('SELECT * FROM diario_ocorrencias ORDER BY turma_id, semestre, data DESC, id'),
        query('SELECT * FROM diario_notificacoes ORDER BY created_at DESC, id'),
      ]);

    const stamp = new Date().toISOString().slice(0, 10);
    const payload = {
      exportedAt: new Date().toISOString(),
      exportedBy: req.user.username,
      version: 5,
      counts: {
        alunos: alunos.rows.length,
        aulas: aulas.rows.length,
        chamadas: chamadas.rows.length,
        notas: notas.rows.length,
        avaliacoes: avaliacoes.rows.length,
        avaliacaoNotas: avaliacaoNotas.rows.length,
        ocorrencias: ocorrencias.rows.length,
        notificacoes: notificacoes.rows.length,
      },
      data: {
        diario_alunos: alunos.rows,
        diario_aulas: aulas.rows,
        diario_chamadas: chamadas.rows,
        diario_notas: notas.rows,
        diario_avaliacoes: avaliacoes.rows,
        diario_avaliacao_notas: avaliacaoNotas.rows,
        diario_ocorrencias: ocorrencias.rows,
        diario_notificacoes: notificacoes.rows,
      },
    };

    await logAudit({
      userId: req.user.id,
      username: req.user.username,
      action: 'BACKUP_DOWNLOAD',
      details: payload.counts,
      ip: getClientIp(req),
    });

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="diario-backup-${stamp}.json"`);
    res.setHeader('Cache-Control', 'no-store');
    return res.send(JSON.stringify(payload, null, 2));
  } catch (err) {
    return next(err);
  }
});

export default router;
