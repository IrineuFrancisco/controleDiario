import React from 'react';
import {
  BookOpen,
  CheckCircle2,
  Clock,
  AlertTriangle,
  ClipboardCheck,
  FileText,
  Users,
  CalendarDays,
} from 'lucide-react';
import {
  LESSON_DURATION_HOURS,
  PROFESSORES,
  getTurmaUcs,
  calculateStudentAttendance,
} from '../data/academico2027';

const DashboardView = ({
  turma,
  semestre,
  allUcLessons,
  students,
  attendanceMap,
  selectedUcCode,
  onSelectUcAndTab,
}) => {
  const turmaUcs = getTurmaUcs(turma.id, semestre);
  const ucStats = turmaUcs.map((uc) => {
    const lessons = allUcLessons[uc.codigo] || [];
    const concludedLessons = lessons.filter((l) => l.status === 'CONCLUÍDO');
    const plannedLessons = lessons.filter(
      (l) => l.status === 'PLANEJADO' || l.status === 'MATERIAL OK',
    );

    const aulasConcluidas = concludedLessons.reduce((acc, l) => acc + (Number(l.qtd_aulas) || 0), 0);
    const horasConcluidas = aulasConcluidas * LESSON_DURATION_HOURS;
    const faltamAulas = Math.max(0, uc.totalAulas - aulasConcluidas);
    const faltamHoras = faltamAulas * LESSON_DURATION_HOURS;
    const pctConcluido = Math.min(100, Math.round((aulasConcluidas / uc.totalAulas) * 100));

    const byProfessor = {};
    PROFESSORES.forEach((p) => {
      const aulasProf = concludedLessons
        .filter((l) => l.professor === p)
        .reduce((acc, l) => acc + (Number(l.qtd_aulas) || 0), 0);
      byProfessor[p] = {
        aulas: aulasProf,
        horas: aulasProf * LESSON_DURATION_HOURS,
      };
    });

    return {
      uc,
      aulasConcluidas,
      horasConcluidas,
      faltamAulas,
      faltamHoras,
      pctConcluido,
      plannedCount: plannedLessons.length,
      concludedCount: concludedLessons.length,
      byProfessor,
    };
  });

  const totalObjAulas = ucStats.reduce((acc, s) => acc + s.uc.totalAulas, 0);
  const totalDoneAulas = ucStats.reduce((acc, s) => acc + s.aulasConcluidas, 0);
  const totalObjHoras = ucStats.reduce((acc, s) => acc + s.uc.cargaHoraria, 0);
  const totalDoneHoras = totalDoneAulas * LESSON_DURATION_HOURS;
  const overallPct = totalObjAulas ? Math.min(100, Math.round((totalDoneAulas / totalObjAulas) * 100)) : 0;

  const currentUc = turmaUcs.find((u) => u.codigo === selectedUcCode) || turmaUcs[0];
  const currentLessons = allUcLessons[currentUc.codigo] || [];
  const studentsAtRisk = students
    .map((student) => ({
      student,
      stats: calculateStudentAttendance(
        student.id,
        currentLessons,
        attendanceMap,
        currentUc.totalAulas,
      ),
    }))
    .filter((item) => item.stats.situacao === 'ALERTA FALTA' || item.stats.situacao === 'REPROVADO FALTA');

  return (
    <div className="space-y-6">
      {/* Faixa Banner SENAI-SP da Turma */}
      <div className="bg-senai-dark senai-stripes text-white rounded-xl border-l-4 border-senai-red p-5 shadow-md flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-widest text-senai-red bg-white/95 px-2.5 py-0.5 rounded-[3px]">
            <span>Turma {turma.nome}</span>
            <span>·</span>
            <span>{semestre}º Semestre 2027</span>
          </div>
          <h2 className="mt-2.5 text-xl sm:text-2xl font-black tracking-tight">
            Painel de Carga Horária e Frequência
          </h2>
          <p className="text-xs text-neutral-300 mt-1 flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <CalendarDays className="w-3.5 h-3.5 text-senai-red" />
              Aulas: {turma.diasLabel} (20 semanas letivas)
            </span>
            <span>·</span>
            <span>{students.length} alunos matriculados</span>
          </p>
        </div>

        <div className="min-w-[210px] bg-white/5 border border-white/10 rounded-lg p-3.5">
          <div className="flex items-center justify-between text-xs font-bold">
            <span className="text-neutral-300 uppercase tracking-wider text-[10px]">Avanço Geral</span>
            <span className="text-white font-black">{overallPct}%</span>
          </div>
          <div className="mt-2 h-2 w-full rounded-sm bg-white/15 overflow-hidden">
            <div
              className="h-full bg-senai-red transition-all"
              style={{ width: `${overallPct}%` }}
            />
          </div>
          <div className="mt-1.5 text-[11px] text-neutral-300 font-mono">
            {totalDoneHoras.toFixed(1).replace('.0', '')}h / {totalObjHoras}h ({totalDoneAulas}/{totalObjAulas} aulas)
          </div>
        </div>
      </div>

      {/* KPIs superiores */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-senai-charcoal border border-neutral-200 dark:border-neutral-800 border-t-[3px] border-t-senai-red rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between text-neutral-500 dark:text-neutral-400 text-[11px] font-extrabold uppercase tracking-wider">
            <span>Aulas Concluídas</span>
            <CheckCircle2 className="w-4 h-4 text-senai-red" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-neutral-900 dark:text-white">{totalDoneAulas}</span>
            <span className="text-sm font-semibold text-neutral-400">/ {totalObjAulas} aulas</span>
          </div>
          <div className="mt-3 h-1.5 w-full rounded-sm bg-neutral-100 dark:bg-neutral-800 overflow-hidden">
            <div
              className="h-full bg-senai-red transition-all"
              style={{ width: `${overallPct}%` }}
            />
          </div>
        </div>

        <div className="bg-white dark:bg-senai-charcoal border border-neutral-200 dark:border-neutral-800 border-t-[3px] border-t-neutral-800 dark:border-t-neutral-400 rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between text-neutral-500 dark:text-neutral-400 text-[11px] font-extrabold uppercase tracking-wider">
            <span>Carga Horária</span>
            <Clock className="w-4 h-4 text-neutral-700 dark:text-neutral-300" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-neutral-900 dark:text-white">
              {totalDoneHoras.toFixed(1).replace('.0', '')}h
            </span>
            <span className="text-sm font-semibold text-neutral-400">/ {totalObjHoras}h</span>
          </div>
          <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">
            45 min por aula · {turmaUcs.length} UCs no semestre
          </p>
        </div>

        <div className="bg-white dark:bg-senai-charcoal border border-neutral-200 dark:border-neutral-800 border-t-[3px] border-t-senai-blue rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between text-neutral-500 dark:text-neutral-400 text-[11px] font-extrabold uppercase tracking-wider">
            <span>Alunos Ativos</span>
            <Users className="w-4 h-4 text-senai-blue dark:text-sky-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-neutral-900 dark:text-white">{students.length}</span>
            <span className="text-sm font-semibold text-neutral-400">na turma {turma.nome}</span>
          </div>
          <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">
            Dias de aula: {turma.diasLabel}
          </p>
        </div>

        <div className="bg-white dark:bg-senai-charcoal border border-neutral-200 dark:border-neutral-800 border-t-[3px] border-t-amber-500 rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between text-neutral-500 dark:text-neutral-400 text-[11px] font-extrabold uppercase tracking-wider">
            <span>Alertas ({currentUc.codigo})</span>
            <AlertTriangle className={`w-4 h-4 ${studentsAtRisk.length > 0 ? 'text-senai-red' : 'text-neutral-400'}`} />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className={`text-2xl font-black ${studentsAtRisk.length > 0 ? 'text-senai-red' : 'text-neutral-900 dark:text-white'}`}>
              {studentsAtRisk.length}
            </span>
            <span className="text-sm font-semibold text-neutral-400">abaixo de 80%</span>
          </div>
          <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">
            Mínimo obrigatório SENAI: 75% de presença
          </p>
        </div>
      </div>

      {/* Resumo de Carga Horária por UC */}
      <div>
        <div className="flex items-center gap-2.5 mb-3">
          <span className="w-1.5 h-5 bg-senai-red rounded-[1px]" />
          <BookOpen className="w-4 h-4 text-senai-red" />
          <h3 className="text-sm font-black uppercase tracking-wider text-neutral-800 dark:text-neutral-100">
            Unidades Curriculares — {turma.nome} ({semestre}º Semestre 2027)
          </h3>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {ucStats.map(({ uc, aulasConcluidas, horasConcluidas, faltamAulas, faltamHoras, pctConcluido, plannedCount, byProfessor }) => (
            <div
              key={uc.codigo}
              className="bg-white dark:bg-senai-charcoal border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 shadow-sm flex flex-col justify-between gap-4 hover:border-senai-red/50 transition-colors"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className={`w-2 h-10 rounded-[2px] ${uc.cor}`} />
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-black text-base text-neutral-900 dark:text-white tracking-tight">
                          {uc.codigo}
                        </span>
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-neutral-100 dark:bg-senai-dark text-neutral-700 dark:text-neutral-300 border border-neutral-200 dark:border-neutral-700">
                          {uc.cargaHoraria}h · {uc.totalAulas} aulas
                        </span>
                      </div>
                      <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5 font-medium">
                        {uc.nome}
                      </p>
                    </div>
                  </div>
                  <span className="text-sm font-black text-senai-red">{pctConcluido}%</span>
                </div>

                {/* Barra de progresso */}
                <div className="mt-4 h-2 w-full rounded-sm bg-neutral-100 dark:bg-senai-dark overflow-hidden">
                  <div
                    className="h-full bg-senai-red transition-all"
                    style={{ width: `${pctConcluido}%` }}
                  />
                </div>

                {/* Tabela estilo planilha: Objetivo / Professores / Faltam */}
                <div className="mt-4 overflow-hidden rounded-lg border border-neutral-200 dark:border-neutral-800 text-xs">
                  <table className="w-full text-left">
                    <thead className="bg-neutral-100 dark:bg-senai-dark text-neutral-600 dark:text-neutral-400 uppercase text-[10px]">
                      <tr>
                        <th className="px-3 py-2 font-extrabold tracking-wider">Indicador</th>
                        <th className="px-3 py-2 font-extrabold tracking-wider text-right">Aulas</th>
                        <th className="px-3 py-2 font-extrabold tracking-wider text-right">Horas</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                      <tr>
                        <td className="px-3 py-1.5 font-semibold text-neutral-700 dark:text-neutral-300">Objetivo UC</td>
                        <td className="px-3 py-1.5 text-right font-mono">{uc.totalAulas}</td>
                        <td className="px-3 py-1.5 text-right font-mono">{uc.cargaHoraria}h</td>
                      </tr>
                      {PROFESSORES.map((prof) => (
                        <tr key={prof} className="text-neutral-500 dark:text-neutral-400">
                          <td className="px-3 py-1.5">Ministradas · {prof}</td>
                          <td className="px-3 py-1.5 text-right font-mono">{byProfessor[prof].aulas}</td>
                          <td className="px-3 py-1.5 text-right font-mono">
                            {byProfessor[prof].horas.toFixed(2).replace(/\.00$/, '')}h
                          </td>
                        </tr>
                      ))}
                      <tr className="bg-emerald-50/70 dark:bg-emerald-900/15 font-bold text-emerald-700 dark:text-emerald-300">
                        <td className="px-3 py-1.5">Total Concluído</td>
                        <td className="px-3 py-1.5 text-right font-mono">{aulasConcluidas}</td>
                        <td className="px-3 py-1.5 text-right font-mono">
                          {horasConcluidas.toFixed(2).replace(/\.00$/, '')}h
                        </td>
                      </tr>
                      <tr className="bg-red-50/70 dark:bg-red-950/30 font-bold text-senai-red-dark dark:text-red-300">
                        <td className="px-3 py-1.5">Faltam ({100 - pctConcluido}%)</td>
                        <td className="px-3 py-1.5 text-right font-mono">{faltamAulas}</td>
                        <td className="px-3 py-1.5 text-right font-mono">
                          {faltamHoras.toFixed(2).replace(/\.00$/, '')}h
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-neutral-100 dark:border-neutral-800">
                <span className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                  {plannedCount} dia(s) planejado(s)
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectUcAndTab(uc.codigo, 'attendance')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-extrabold uppercase tracking-wide bg-senai-red hover:bg-senai-red-dark text-white transition-colors"
                  >
                    <ClipboardCheck className="w-3.5 h-3.5" />
                    Chamada
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectUcAndTab(uc.codigo, 'lessons')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-neutral-100 hover:bg-neutral-200 dark:bg-senai-dark dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-200 border border-neutral-200 dark:border-neutral-700 transition-colors"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    Conteúdos
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default DashboardView;
