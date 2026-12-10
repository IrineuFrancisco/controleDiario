import React, { useState, useMemo, useEffect } from 'react';
import {
  CheckCheck,
  Download,
  Search,
  Table2,
  CalendarCheck,
  Eraser,
  AlertTriangle,
  FileWarning,
  Mail,
} from 'lucide-react';
import {
  calculateStudentAttendance,
  formatDateBR,
  formatShortDateBR,
  getWeekdayShort,
} from '../data/academico2027';
import { downloadCSV } from '../services/diarioService';
import NotifyAbsencesModal from './NotifyAbsencesModal';

const AttendanceView = ({
  turma,
  uc,
  semestre,
  students,
  lessons,
  attendanceMap,
  gradesMap,
  occurrences = [],
  onSaveAttendanceBatch,
  onOpenGradesTab,
  onQuickOccurrence,
}) => {
  const [mode, setMode] = useState('daily'); // 'daily' | 'matrix'
  const [search, setSearch] = useState('');
  const [showNotifyModal, setShowNotifyModal] = useState(false);

  const classLessons = useMemo(
    () => lessons.filter((l) => l.status !== 'FERIADO' && Number(l.qtd_aulas) > 0),
    [lessons],
  );

  const [selectedLessonId, setSelectedLessonId] = useState(() => classLessons[0]?.id || '');

  useEffect(() => {
    if (!classLessons.some((l) => l.id === selectedLessonId)) {
      setSelectedLessonId(classLessons[0]?.id || '');
    }
  }, [classLessons, selectedLessonId]);

  const selectedLesson = classLessons.find((l) => l.id === selectedLessonId) || classLessons[0];

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        s.nome.toLowerCase().includes(q) ||
        String(s.matricula).toLowerCase().includes(q),
    );
  }, [students, search]);

  const handleSetCode = (lessonId, studentId, codigo) => {
    onSaveAttendanceBatch([{ aulaId: lessonId, alunoId: studentId, codigo }]);
  };

  const handleMarkAll = (codigo) => {
    if (!selectedLesson) return;
    const entries = filteredStudents.map((s) => ({
      aulaId: selectedLesson.id,
      alunoId: s.id,
      codigo,
    }));
    onSaveAttendanceBatch(entries);
  };

  const handleExportCSV = () => {
    const headers = [
      'ALUNO',
      'MAT.',
      'SITUAÇÃO',
      'NOTA',
      '% PRESENÇA PREV',
      '% PRESENÇA REAL',
      'QTD P.',
      'QTD F',
      'ATES.',
      ...lessons.map((l) => `${formatDateBR(l.data)} (${l.qtd_aulas}a)`),
    ];

    const rows = students.map((student) => {
      const stats = calculateStudentAttendance(student.id, lessons, attendanceMap, uc.totalAulas);
      return [
        student.nome,
        student.matricula,
        stats.situacao,
        gradesMap[student.id] ?? '',
        stats.pctPrevisto.toFixed(1),
        stats.pctRealizado.toFixed(1),
        stats.qtdPresencas,
        stats.qtdFaltas,
        stats.qtdAtestados,
        ...lessons.map((l) => {
          if (l.status === 'FERIADO') return 'FERIADO';
          return attendanceMap[`${l.id}__${student.id}`] || '';
        }),
      ];
    });

    downloadCSV(`chamada_${turma.nome}_${uc.codigo}_sem${semestre}_2027.csv`, headers, rows);
  };

  const codePillStyle = (code) => {
    if (!code) return 'bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500';
    const c = String(code).toUpperCase();
    if (c === 'P' || c === 'R') return 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300 font-bold';
    if (c === 'F') return 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300 font-bold';
    if (c === 'A') return 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300 font-bold';
    return 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 font-bold';
  };

  const maxPartial = selectedLesson ? Math.max(0, Number(selectedLesson.qtd_aulas) - 1) : 0;
  const partialOptions = Array.from({ length: maxPartial }, (_, i) => String(i + 1));

  return (
    <div className="space-y-4">
      {/* Barra superior de controles */}
      <div className="bg-white dark:bg-senai-charcoal border border-neutral-200 dark:border-neutral-800 border-l-4 border-l-senai-red rounded-xl p-4 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-neutral-100 dark:bg-senai-dark p-1 border border-neutral-200 dark:border-neutral-800">
            <button
              type="button"
              onClick={() => setMode('daily')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition-colors ${
                mode === 'daily'
                  ? 'bg-senai-red text-white shadow-sm'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900'
              }`}
            >
              <CalendarCheck className="w-3.5 h-3.5" />
              Chamada do Dia
            </button>
            <button
              type="button"
              onClick={() => setMode('matrix')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition-colors ${
                mode === 'matrix'
                  ? 'bg-senai-red text-white shadow-sm'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900'
              }`}
            >
              <Table2 className="w-3.5 h-3.5" />
              Grade Completa (Planilha)
            </button>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar aluno ou matrícula..."
              className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-senai-dark focus:outline-none focus:ring-2 focus:ring-senai-red w-56"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] text-neutral-600 dark:text-neutral-400 bg-neutral-100 dark:bg-senai-dark px-2.5 py-1 rounded border border-neutral-200 dark:border-neutral-800">
            <strong>P</strong>=Presente · <strong>F</strong>=Falta · <strong>A</strong>=Atestado · <strong>1–{Math.max(1, maxPartial)}</strong>=Faltas parciais
          </span>
          <button
            type="button"
            onClick={handleExportCSV}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-senai-dark hover:bg-neutral-800 dark:bg-neutral-700 dark:hover:bg-neutral-600 text-white transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar CSV
          </button>
        </div>
      </div>

      {/* MODO 1: CHAMADA DO DIA */}
      {mode === 'daily' && selectedLesson && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-senai-charcoal border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <div>
                <label className="block text-[10px] font-extrabold uppercase tracking-wider text-neutral-500 mb-1">
                  Data da Aula ({uc.codigo})
                </label>
                <select
                  value={selectedLesson.id}
                  onChange={(e) => setSelectedLessonId(e.target.value)}
                  className="text-sm font-bold rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-senai-dark px-3 py-2 focus:outline-none focus:ring-2 focus:ring-senai-red"
                >
                  {classLessons.map((l) => (
                    <option key={l.id} value={l.id}>
                      Sem. {l.semana}/20 · {formatDateBR(l.data)} ({getWeekdayShort(l.data)}) — {l.qtd_aulas} aulas
                    </option>
                  ))}
                </select>
              </div>

              <div className="text-xs text-neutral-500 dark:text-neutral-400 border-l-2 border-senai-red pl-3 max-w-md">
                <div className="font-bold text-neutral-800 dark:text-neutral-100">
                  Prof. {selectedLesson.professor || 'Não definido'} · {selectedLesson.status}
                </div>
                <p className="truncate mt-0.5">
                  {selectedLesson.aula_teorica || 'Conteúdo ainda não preenchido na aba Conteúdos.'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleMarkAll('P')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-extrabold uppercase tracking-wide bg-senai-red hover:bg-senai-red-dark text-white transition-colors"
              >
                <CheckCheck className="w-4 h-4" />
                Todos Presentes (P)
              </button>
              <button
                type="button"
                onClick={() => handleMarkAll('')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold bg-neutral-100 hover:bg-neutral-200 dark:bg-senai-dark dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300 border border-neutral-200 dark:border-neutral-700 transition-colors"
              >
                <Eraser className="w-3.5 h-3.5" />
                Limpar Dia
              </button>
              {onQuickOccurrence && (
                <button
                  type="button"
                  onClick={() =>
                    onQuickOccurrence({
                      mode: 'new-general',
                      data: selectedLesson.data,
                      ucCodigo: uc.codigo,
                    })
                  }
                  title="Registrar uma ocorrência ou comunicação geral para esta data"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold bg-sky-600 hover:bg-sky-700 text-white transition-colors"
                >
                  <FileWarning className="w-3.5 h-3.5" />
                  Ocorrência do Dia
                  {occurrences.filter((o) => o.data === selectedLesson.data).length > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-white/20 text-[10px] font-black">
                      {occurrences.filter((o) => o.data === selectedLesson.data).length}
                    </span>
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowNotifyModal(true)}
                title="Visualizar faltas desta aula e enviar notificações por e-mail"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white transition-colors"
              >
                <Mail className="w-3.5 h-3.5" />
                Notificar Faltas
              </button>
            </div>
          </div>

          {/* Lista de alunos para chamada rápida */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredStudents.map((student, idx) => {
                const currentCode = attendanceMap[`${selectedLesson.id}__${student.id}`] || '';
                const stats = calculateStudentAttendance(student.id, lessons, attendanceMap, uc.totalAulas);

                return (
                  <div
                    key={student.id}
                    className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="text-xs font-mono text-slate-400 w-6 text-right shrink-0">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <div className="min-w-0">
                        <div className="font-bold text-sm text-slate-800 dark:text-slate-100 truncate">
                          {student.nome}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          <span className="font-mono">Mat. {student.matricula}</span>
                          <span>·</span>
                          <span className={stats.pctPrevisto < 80 ? 'text-rose-600 dark:text-rose-400 font-bold' : ''}>
                            Freq. Prev: {stats.pctPrevisto.toFixed(1)}%
                          </span>
                          <span>·</span>
                          <span>
                            {stats.qtdPresencas}P / {stats.qtdFaltas}F
                            {stats.qtdAtestados > 0 ? ` / ${stats.qtdAtestados}A` : ''}
                          </span>
                          {stats.situacao === 'REPROVADO FALTA' && (
                            <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400 font-bold">
                              <AlertTriangle className="w-3 h-3" /> Acima de 25% faltas
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Botões de chamada rápida */}
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {[
                        { code: 'P', label: 'P', active: 'bg-emerald-600 text-white shadow-sm' },
                        { code: 'F', label: 'F', active: 'bg-rose-600 text-white shadow-sm' },
                        { code: 'A', label: 'A', active: 'bg-sky-600 text-white shadow-sm' },
                        { code: 'R', label: 'R', active: 'bg-indigo-600 text-white shadow-sm' },
                      ].map((btn) => (
                        <button
                          key={btn.code}
                          type="button"
                          onClick={() =>
                            handleSetCode(
                              selectedLesson.id,
                              student.id,
                              currentCode === btn.code ? '' : btn.code,
                            )
                          }
                          className={`w-8 h-8 rounded-lg text-xs font-black transition-all ${
                            currentCode === btn.code
                              ? btn.active
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                          }`}
                        >
                          {btn.label}
                        </button>
                      ))}

                      {partialOptions.length > 0 && (
                        <select
                          aria-label="Faltas parciais"
                          value={partialOptions.includes(currentCode) ? currentCode : ''}
                          onChange={(e) => handleSetCode(selectedLesson.id, student.id, e.target.value)}
                          className={`h-8 px-2 rounded-lg text-xs font-bold border transition-colors ${
                            partialOptions.includes(currentCode)
                              ? 'bg-amber-500 text-white border-amber-500'
                              : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          <option value="">Falta parcial</option>
                          {partialOptions.map((n) => (
                            <option key={n} value={n}>
                              {n} {n === '1' ? 'falta' : 'faltas'}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* MODO 2: GRADE COMPLETA (PLANILHA) */}
      {mode === 'matrix' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                <tr>
                  <th className="sticky left-0 z-20 bg-slate-100 dark:bg-slate-800 px-3 py-2.5 text-left font-bold min-w-[220px] border-r border-slate-200 dark:border-slate-700">
                    ALUNO
                  </th>
                  <th className="px-2 py-2.5 text-center font-bold">SITUAÇÃO</th>
                  <th className="px-2 py-2.5 text-center font-bold">NOTA</th>
                  <th className="px-2 py-2.5 text-center font-bold">% PREV</th>
                  <th className="px-2 py-2.5 text-center font-bold">P / F</th>
                  {lessons.map((l) => (
                    <th
                      key={l.id}
                      className={`px-1.5 py-2 text-center font-bold min-w-[54px] border-l border-slate-200 dark:border-slate-700 ${
                        l.status === 'FERIADO' ? 'bg-yellow-100/80 dark:bg-yellow-900/30 text-yellow-800 dark:text-yellow-300' : ''
                      }`}
                      title={l.aula_teorica || formatDateBR(l.data)}
                    >
                      <div>{formatShortDateBR(l.data)}</div>
                      <div className="text-[10px] font-normal opacity-75">
                        {l.status === 'FERIADO' ? 'FER' : `${l.qtd_aulas}a`}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredStudents.map((student) => {
                  const stats = calculateStudentAttendance(student.id, lessons, attendanceMap, uc.totalAulas);
                  return (
                    <tr key={student.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="sticky left-0 z-10 bg-white dark:bg-slate-900 px-3 py-2 font-semibold text-slate-800 dark:text-slate-100 border-r border-slate-200 dark:border-slate-800 truncate max-w-[230px]">
                        <div className="truncate">{student.nome}</div>
                        <div className="text-[10px] font-mono text-slate-400">{student.matricula}</div>
                      </td>
                      <td className="px-2 py-2 text-center whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            stats.situacao === 'REPROVADO FALTA'
                              ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300'
                              : stats.situacao === 'ALERTA FALTA'
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                                : stats.situacao === 'APROVADO'
                                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                                  : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                          }`}
                        >
                          {stats.situacao}
                        </span>
                      </td>
                      <td className="px-2 py-1.5 text-center">
                        <button
                          type="button"
                          onClick={onOpenGradesTab}
                          title="Nota final calculada automaticamente. Clique para gerenciar na aba Notas."
                          className={`inline-flex items-center justify-center min-w-[2.5rem] px-2 py-1 rounded-lg text-xs font-mono font-bold transition-colors ${
                            gradesMap[student.id] === undefined || gradesMap[student.id] === ''
                              ? 'bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700'
                              : Number(gradesMap[student.id]) >= 50
                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300 hover:bg-emerald-200 dark:hover:bg-emerald-900/60'
                                : 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300 hover:bg-rose-200 dark:hover:bg-rose-900/60'
                          }`}
                        >
                          {gradesMap[student.id] ?? '—'}
                        </button>
                      </td>
                      <td className="px-2 py-2 text-center font-mono font-bold">
                        {stats.pctPrevisto.toFixed(0)}%
                      </td>
                      <td className="px-2 py-2 text-center font-mono whitespace-nowrap">
                        <span className="text-emerald-600 dark:text-emerald-400">{stats.qtdPresencas}</span>
                        <span className="text-slate-400">/</span>
                        <span className="text-rose-600 dark:text-rose-400">{stats.qtdFaltas}</span>
                      </td>
                      {lessons.map((l) => {
                        if (l.status === 'FERIADO') {
                          return (
                            <td
                              key={l.id}
                              className="px-1 py-1.5 text-center bg-yellow-50/70 dark:bg-yellow-900/15 text-[10px] text-yellow-700 dark:text-yellow-400 border-l border-slate-100 dark:border-slate-800"
                            >
                              —
                            </td>
                          );
                        }
                        const code = attendanceMap[`${l.id}__${student.id}`] || '';
                        const cycleNext = () => {
                          const order = ['', 'P', 'F', 'A'];
                          const next = order[(order.indexOf(code) + 1) % order.length];
                          handleSetCode(l.id, student.id, next);
                        };
                        return (
                          <td
                            key={l.id}
                            className="px-1 py-1 text-center border-l border-slate-100 dark:border-slate-800"
                          >
                            <button
                              type="button"
                              onClick={cycleNext}
                              title="Clique para alternar P / F / A"
                              className={`w-8 h-7 rounded-md text-[11px] transition-colors ${codePillStyle(code)}`}
                            >
                              {code || '·'}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {showNotifyModal && selectedLesson && (
        <NotifyAbsencesModal
          turma={turma}
          uc={uc}
          semestre={semestre}
          lesson={selectedLesson}
          onClose={() => setShowNotifyModal(false)}
        />
      )}
    </div>
  );
};

export default AttendanceView;
