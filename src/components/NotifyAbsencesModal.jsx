import React, { useState, useEffect, useCallback } from 'react';
import {
  Mail,
  Send,
  X,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  History,
  Clock,
  RefreshCw,
} from 'lucide-react';
import { formatDateBR, getWeekdayShort } from '../data/academico2027';
import {
  getNotificationStatus,
  previewLessonNotifications,
  sendLessonNotifications,
  loadNotificationHistory,
} from '../services/diarioService';

const RISK_BADGE = {
  ULTRAPASSADO: {
    label: 'Limite Ultrapassado',
    cls: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300',
  },
  CRITICO: {
    label: 'Crítico (≥ 80%)',
    cls: 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300',
  },
  ATENCAO: {
    label: 'Atenção (≥ 50%)',
    cls: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  },
  INFORMATIVO: {
    label: 'Abaixo do Patamar',
    cls: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  },
};

const NotifyAbsencesModal = ({ turma, uc, semestre, lesson, onClose }) => {
  const [tab, setTab] = useState('preview'); // 'preview' | 'history'
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [status, setStatus] = useState(null);
  const [preview, setPreview] = useState(null);
  const [history, setHistory] = useState([]);
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [errorMsg, setErrorMsg] = useState('');
  const [sendResult, setSendResult] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [st, prev, hist] = await Promise.all([
        getNotificationStatus(),
        previewLessonNotifications({
          turmaId: turma.id,
          ucCodigo: uc.codigo,
          semestre,
          aulaId: lesson.id,
        }),
        loadNotificationHistory({
          turmaId: turma.id,
          ucCodigo: uc.codigo,
          semestre,
        }),
      ]);
      setStatus(st);
      setPreview(prev);
      setHistory(hist);
      setSelectedIds(
        new Set(prev.candidates.filter((c) => c.defaultSelected).map((c) => c.alunoId)),
      );
    } catch (err) {
      setErrorMsg(err.message || 'Erro ao carregar dados de notificação.');
    } finally {
      setLoading(false);
    }
  }, [turma.id, uc.codigo, semestre, lesson.id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const toggleStudent = (alunoId) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(alunoId)) next.delete(alunoId);
      else next.add(alunoId);
      return next;
    });
  };

  const handleSend = async () => {
    if (selectedIds.size === 0) return;
    setSending(true);
    setErrorMsg('');
    setSendResult(null);
    try {
      const res = await sendLessonNotifications({
        turmaId: turma.id,
        ucCodigo: uc.codigo,
        semestre,
        aulaId: lesson.id,
        studentIds: Array.from(selectedIds),
      });
      setSendResult(res);
      await loadData();
    } catch (err) {
      setErrorMsg(err.message || 'Erro ao enviar notificações.');
    } finally {
      setSending(false);
    }
  };

  const candidates = preview?.candidates || [];

  return (
    <div
      className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4"
      onClick={() => !sending && onClose()}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden"
      >
        {/* Cabeçalho */}
        <div className="bg-senai-dark px-5 py-4 text-white flex items-center justify-between border-b-4 border-senai-red">
          <div className="flex items-center gap-2.5">
            <Mail className="w-5 h-5 text-senai-red" />
            <div>
              <h3 className="font-black uppercase tracking-wide text-sm">
                Notificações de Faltas por E-mail · {uc.codigo} ({turma.nome})
              </h3>
              <p className="text-xs text-neutral-300">
                Aula de {formatDateBR(lesson.data)} ({getWeekdayShort(lesson.data)}) · Patamar de
                risco: ≥ {status?.riskThresholdPct ?? 50}% do limite de faltas
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={sending}
            onClick={onClose}
            className="p-1.5 hover:bg-white/10 rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sub-abas */}
        <div className="px-5 pt-3 bg-neutral-50 dark:bg-senai-dark/70 border-b border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-1 -mb-px">
            <button
              type="button"
              onClick={() => setTab('preview')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold uppercase tracking-wide border-b-2 transition-colors ${
                tab === 'preview'
                  ? 'border-senai-red text-senai-red bg-white dark:bg-slate-900'
                  : 'border-transparent text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
              }`}
            >
              <Mail className="w-3.5 h-3.5" />
              Faltas desta Aula ({candidates.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('history')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold uppercase tracking-wide border-b-2 transition-colors ${
                tab === 'history'
                  ? 'border-senai-red text-senai-red bg-white dark:bg-slate-900'
                  : 'border-transparent text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              Histórico da UC ({history.length})
            </button>
          </div>

          {status && (
            <div className="flex items-center gap-2 pb-2 text-[11px]">
              <span
                className={`px-2 py-0.5 rounded-full font-bold ${
                  status.configured
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                    : 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                }`}
              >
                {status.configured ? `Provedor: ${status.provider.toUpperCase()}` : 'E-mail não configurado'}
              </span>
              {status.autoEnabled && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300 font-bold">
                  <Clock className="w-3 h-3" />
                  Auto às {String(status.autoHour).padStart(2, '0')}h
                </span>
              )}
            </div>
          )}
        </div>

        {/* Conteúdo */}
        <div className="p-5 overflow-y-auto space-y-4 text-xs flex-1">
          {status && !status.configured && (
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-amber-900 dark:text-amber-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <strong>Envio de e-mail desativado no servidor.</strong> Para habilitar, configure{' '}
                <code className="font-mono">MAIL_PROVIDER=resend</code> (com{' '}
                <code className="font-mono">RESEND_API_KEY</code>) ou{' '}
                <code className="font-mono">MAIL_PROVIDER=smtp</code> no arquivo{' '}
                <code className="font-mono">.env</code>.
              </div>
            </div>
          )}

          {sendResult && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200 font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                Disparo concluído: <strong>{sendResult.sent}</strong> enviado(s)
                {sendResult.failed > 0 ? `, ${sendResult.failed} falha(s)` : ''}
                {sendResult.skipped > 0 ? `, ${sendResult.skipped} ignorado(s)` : ''}.
              </span>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-senai-red-dark dark:text-red-300 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {loading ? (
            <div className="py-12 text-center text-neutral-500 flex items-center justify-center gap-2">
              <RefreshCw className="w-4 h-4 animate-spin" />
              Carregando faltas e histórico...
            </div>
          ) : tab === 'preview' ? (
            candidates.length === 0 ? (
              <div className="py-12 text-center text-neutral-500">
                Nenhuma falta registrada para esta data (atestados e presenças não geram alerta).
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  Alunos com <strong>≥ {preview?.riskThresholdPct ?? 50}% do limite de faltas</strong>,
                  e-mail válido e ainda não notificados nesta aula já vêm pré-selecionados. Você
                  pode marcar ou desmarcar manualmente qualquer aluno antes de enviar.
                </p>

                <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left border-collapse">
                      <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 uppercase text-[10px]">
                        <tr>
                          <th className="px-3 py-2.5 text-center w-10">Env.</th>
                          <th className="px-3 py-2.5 font-bold">Aluno / E-mail</th>
                          <th className="px-3 py-2.5 font-bold text-center">Dia</th>
                          <th className="px-3 py-2.5 font-bold text-center">Placar de Faltas</th>
                          <th className="px-3 py-2.5 font-bold text-center">Risco</th>
                          <th className="px-3 py-2.5 font-bold text-center">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {candidates.map((c) => {
                          const risk = RISK_BADGE[c.nivelRisco] || RISK_BADGE.INFORMATIVO;
                          const checked = selectedIds.has(c.alunoId);
                          return (
                            <tr
                              key={c.alunoId}
                              className="hover:bg-slate-50 dark:hover:bg-slate-800/40"
                            >
                              <td className="px-3 py-2.5 text-center">
                                <input
                                  type="checkbox"
                                  disabled={!c.hasValidEmail}
                                  checked={checked}
                                  onChange={() => toggleStudent(c.alunoId)}
                                  className="rounded border-slate-300 text-senai-red focus:ring-senai-red"
                                />
                              </td>
                              <td className="px-3 py-2.5">
                                <div className="font-bold text-slate-800 dark:text-slate-100">
                                  {c.nome}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {c.hasValidEmail ? (
                                    c.email
                                  ) : (
                                    <span className="text-amber-600 dark:text-amber-400 font-semibold">
                                      Sem e-mail cadastrado (edite na aba Alunos)
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="px-3 py-2.5 text-center font-mono font-bold">
                                {c.faltasDia}a ({c.codigo})
                              </td>
                              <td className="px-3 py-2.5 text-center font-mono">
                                <strong>{c.faltasAcumuladas}</strong>/{c.limiteFaltas}{' '}
                                <span className="text-slate-400">({c.pctLimiteUsado}%)</span>
                              </td>
                              <td className="px-3 py-2.5 text-center whitespace-nowrap">
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${risk.cls}`}>
                                  {risk.label}
                                </span>
                              </td>
                              <td className="px-3 py-2.5 text-center whitespace-nowrap">
                                {c.alreadyNotified ? (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                                    Já notificado
                                  </span>
                                ) : (
                                  <span className="text-[10px] text-slate-400 font-semibold">
                                    Pendente
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )
          ) : history.length === 0 ? (
            <div className="py-12 text-center text-neutral-500">
              Nenhuma notificação enviada ainda para {uc.codigo} ({turma.nome}).
            </div>
          ) : (
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse">
                  <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 uppercase text-[10px]">
                    <tr>
                      <th className="px-3 py-2.5 font-bold">Aula</th>
                      <th className="px-3 py-2.5 font-bold">Aluno / Destinatário</th>
                      <th className="px-3 py-2.5 font-bold text-center">Placar</th>
                      <th className="px-3 py-2.5 font-bold text-center">Modo</th>
                      <th className="px-3 py-2.5 font-bold text-center">Status</th>
                      <th className="px-3 py-2.5 font-bold">Enviado por</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {history.map((h) => (
                      <tr key={h.id}>
                        <td className="px-3 py-2 whitespace-nowrap font-bold">
                          {formatDateBR(h.data_aula)}
                        </td>
                        <td className="px-3 py-2">
                          <div className="font-bold text-slate-800 dark:text-slate-100">
                            {h.aluno_nome || h.aluno_id}
                          </div>
                          <div className="text-[10px] text-slate-400">{h.destinatario}</div>
                        </td>
                        <td className="px-3 py-2 text-center font-mono">
                          {h.faltas_acumuladas}/{h.limite_faltas} ({h.pct_limite_usado}%)
                        </td>
                        <td className="px-3 py-2 text-center">
                          <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold">
                            {h.modo_disparo}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-center">
                          <span
                            title={h.erro || ''}
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              h.status === 'SENT'
                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                                : 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300'
                            }`}
                          >
                            {h.status === 'SENT' ? 'Enviado' : 'Falhou'}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-[11px] text-slate-500">
                          {h.enviado_por || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Rodapé */}
        <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between gap-2">
          <span className="text-[11px] text-slate-500">
            {tab === 'preview' ? `${selectedIds.size} aluno(s) selecionado(s)` : `${history.length} registro(s)`}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={sending}
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
            >
              Fechar
            </button>
            {tab === 'preview' && (
              <button
                type="button"
                disabled={sending || selectedIds.size === 0 || !status?.configured}
                onClick={handleSend}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-extrabold uppercase tracking-wide bg-senai-red hover:bg-senai-red-dark disabled:opacity-50 text-white"
              >
                <Send className="w-3.5 h-3.5" />
                {sending
                  ? 'Enviando...'
                  : `Enviar E-mail (${selectedIds.size})`}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default NotifyAbsencesModal;
