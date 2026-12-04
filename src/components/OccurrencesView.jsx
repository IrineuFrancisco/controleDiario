import React, { useState, useMemo, useEffect } from 'react';
import {
  FileWarning,
  Megaphone,
  UserCheck,
  Search,
  Download,
  Edit3,
  Trash2,
  X,
  Save,
  Calendar,
  Clock,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { getTurmaUcs, formatDateBR, getWeekdayShort } from '../data/academico2027';
import { downloadCSV } from '../services/diarioService';

const GENERAL_CATEGORIES = [
  'Comunicação Geral',
  'Orientação Pedagógica',
  'Orientação Disciplinar',
  'Infraestrutura / Laboratório',
  'Aviso de Avaliação / Prazo',
  'Outro',
];

const STUDENT_CATEGORIES = [
  'Atraso',
  'Saída Antecipada',
  'Orientação Disciplinar',
  'Orientação Pedagógica',
  'Atendimento / Acompanhamento',
  'Elogio / Destaque',
  'Outro',
];

const CATEGORY_STYLES = {
  'Comunicação Geral': 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300',
  'Orientação Pedagógica': 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300',
  'Orientação Disciplinar': 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300',
  'Infraestrutura / Laboratório': 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  'Aviso de Avaliação / Prazo': 'bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300',
  Atraso: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  'Saída Antecipada': 'bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-300',
  'Atendimento / Acompanhamento': 'bg-cyan-100 text-cyan-800 dark:bg-cyan-900/40 dark:text-cyan-300',
  'Elogio / Destaque': 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
};

const OccurrencesView = ({
  turma,
  uc,
  semestre,
  students,
  occurrences,
  initialIntent,
  onClearInitialIntent,
  onCreateOccurrence,
  onUpdateOccurrence,
  onDeleteOccurrence,
}) => {
  const turmaUcs = getTurmaUcs(turma.id, semestre);
  const todayISO = new Date().toISOString().split('T')[0];

  const [typeFilter, setTypeFilter] = useState('TODOS'); // TODOS | GERAL | ALUNO
  const [studentFilter, setStudentFilter] = useState('TODOS');
  const [categoryFilter, setCategoryFilter] = useState('TODAS');
  const [search, setSearch] = useState('');

  const [editing, setEditing] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Aplica atalho vindo da aba Chamada ou Alunos
  useEffect(() => {
    if (!initialIntent) return;
    if (initialIntent.mode === 'filter-student' && initialIntent.alunoId) {
      setTypeFilter('ALUNO');
      setStudentFilter(initialIntent.alunoId);
    } else if (initialIntent.mode === 'new-general') {
      setEditing({
        id: null,
        tipo: 'GERAL',
        alunoId: '',
        data: initialIntent.data || todayISO,
        horario: '',
        ucCodigo: initialIntent.ucCodigo ?? uc.codigo,
        categoria: 'Comunicação Geral',
        titulo: '',
        descricao: '',
      });
    } else if (initialIntent.mode === 'new-student') {
      setEditing({
        id: null,
        tipo: 'ALUNO',
        alunoId: initialIntent.alunoId || students[0]?.id || '',
        data: initialIntent.data || todayISO,
        horario: '',
        ucCodigo: initialIntent.ucCodigo ?? uc.codigo,
        categoria: 'Orientação Disciplinar',
        titulo: '',
        descricao: '',
      });
    }
    onClearInitialIntent?.();
  }, [initialIntent, onClearInitialIntent, students, todayISO, uc.codigo]);

  const allCategories = useMemo(() => {
    const set = new Set([...GENERAL_CATEGORIES, ...STUDENT_CATEGORIES]);
    occurrences.forEach((o) => {
      if (o.categoria) set.add(o.categoria);
    });
    return Array.from(set);
  }, [occurrences]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return occurrences.filter((o) => {
      if (typeFilter !== 'TODOS' && o.tipo !== typeFilter) return false;
      if (studentFilter !== 'TODOS' && o.aluno_id !== studentFilter) return false;
      if (categoryFilter !== 'TODAS' && o.categoria !== categoryFilter) return false;
      if (!q) return true;
      return (
        (o.titulo || '').toLowerCase().includes(q) ||
        (o.descricao || '').toLowerCase().includes(q) ||
        (o.aluno_nome || '').toLowerCase().includes(q) ||
        (o.categoria || '').toLowerCase().includes(q) ||
        (o.uc_codigo || '').toLowerCase().includes(q) ||
        formatDateBR(o.data).includes(q)
      );
    });
  }, [occurrences, typeFilter, studentFilter, categoryFilter, search]);

  const summary = useMemo(() => {
    const generalCount = occurrences.filter((o) => o.tipo === 'GERAL').length;
    const studentItems = occurrences.filter((o) => o.tipo === 'ALUNO');
    const uniqueStudents = new Set(studentItems.map((o) => o.aluno_id).filter(Boolean)).size;
    return {
      total: occurrences.length,
      generalCount,
      studentCount: studentItems.length,
      uniqueStudents,
    };
  }, [occurrences]);

  const openNew = (tipo) => {
    setErrorMsg('');
    setEditing({
      id: null,
      tipo,
      alunoId: tipo === 'ALUNO' ? (studentFilter !== 'TODOS' ? studentFilter : students[0]?.id || '') : '',
      data: todayISO,
      horario: '',
      ucCodigo: uc.codigo,
      categoria: tipo === 'GERAL' ? 'Comunicação Geral' : 'Atraso',
      titulo: '',
      descricao: '',
    });
  };

  const openEdit = (o) => {
    setErrorMsg('');
    setEditing({
      id: o.id,
      tipo: o.tipo,
      alunoId: o.aluno_id || '',
      data: o.data,
      horario: o.horario || '',
      ucCodigo: o.uc_codigo || '',
      categoria: o.categoria || (o.tipo === 'GERAL' ? 'Comunicação Geral' : 'Outro'),
      titulo: o.titulo || '',
      descricao: o.descricao || '',
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!editing) return;
    setSubmitting(true);
    setErrorMsg('');
    try {
      const payload = {
        tipo: editing.tipo,
        alunoId: editing.tipo === 'ALUNO' ? editing.alunoId : null,
        data: editing.data,
        horario: editing.horario || '',
        ucCodigo: editing.ucCodigo || '',
        categoria: editing.categoria,
        titulo: editing.titulo.trim(),
        descricao: editing.descricao.trim(),
      };
      if (editing.id) {
        await onUpdateOccurrence(editing.id, payload);
        setNotice('Ocorrência atualizada com sucesso.');
      } else {
        await onCreateOccurrence(payload);
        setNotice('Ocorrência registrada com sucesso.');
      }
      setEditing(null);
    } catch (err) {
      setErrorMsg(err.message || 'Erro ao salvar ocorrência.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (o) => {
    if (!window.confirm(`Excluir a ocorrência "${o.titulo}" de ${formatDateBR(o.data)}?`)) return;
    setErrorMsg('');
    try {
      await onDeleteOccurrence(o.id);
      setNotice('Ocorrência excluída.');
    } catch (err) {
      setErrorMsg(err.message || 'Erro ao excluir ocorrência.');
    }
  };

  const handleExportCSV = () => {
    const headers = [
      'DATA',
      'HORÁRIO',
      'TIPO',
      'CATEGORIA',
      'UC',
      'ALUNO',
      'MATRÍCULA',
      'TÍTULO / RESUMO',
      'DESCRIÇÃO / ORIENTAÇÃO',
      'REGISTRADO POR',
    ];
    const rows = filtered.map((o) => [
      o.data,
      o.horario || '',
      o.tipo === 'GERAL' ? 'GERAL DA TURMA' : 'INDIVIDUAL',
      o.categoria,
      o.uc_codigo || 'Geral',
      o.tipo === 'ALUNO' ? o.aluno_nome || '' : 'Toda a Turma',
      o.tipo === 'ALUNO' ? o.aluno_matricula || '' : '',
      o.titulo,
      o.descricao,
      o.registrado_por || '',
    ]);
    downloadCSV(`ocorrencias_${turma.nome}_sem${semestre}_2027.csv`, headers, rows);
  };

  const modalCategories = editing?.tipo === 'ALUNO' ? STUDENT_CATEGORIES : GENERAL_CATEGORIES;

  return (
    <div className="w-full space-y-4">
      {notice && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-200 font-semibold flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{notice}</span>
          </div>
          <button type="button" onClick={() => setNotice('')} className="p-1 hover:bg-black/5 rounded">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {errorMsg && !editing && (
        <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-senai-red-dark dark:text-red-300 font-semibold flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button type="button" onClick={() => setErrorMsg('')} className="p-1 hover:bg-black/5 rounded">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Cards de Resumo */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-senai-charcoal border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 shadow-sm">
          <div className="text-[11px] font-bold uppercase text-neutral-500 dark:text-neutral-400">
            Total de Registros
          </div>
          <div className="mt-1.5 text-2xl font-black text-neutral-900 dark:text-white font-mono">
            {summary.total}
          </div>
          <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
            Turma {turma.nome} · {semestre}º Sem
          </p>
        </div>

        <div className="bg-white dark:bg-senai-charcoal border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 shadow-sm">
          <div className="text-[11px] font-bold uppercase text-neutral-500 dark:text-neutral-400">
            Gerais da Turma
          </div>
          <div className="mt-1.5 text-2xl font-black text-sky-600 dark:text-sky-400 font-mono">
            {summary.generalCount}
          </div>
          <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
            Comunicações e orientações por dia
          </p>
        </div>

        <div className="bg-white dark:bg-senai-charcoal border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 shadow-sm">
          <div className="text-[11px] font-bold uppercase text-neutral-500 dark:text-neutral-400">
            Individuais (Alunos)
          </div>
          <div className="mt-1.5 text-2xl font-black text-senai-red font-mono">
            {summary.studentCount}
          </div>
          <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
            Atrasos, saídas e orientações
          </p>
        </div>

        <div className="bg-white dark:bg-senai-charcoal border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 shadow-sm">
          <div className="text-[11px] font-bold uppercase text-neutral-500 dark:text-neutral-400">
            Alunos c/ Registro
          </div>
          <div className="mt-1.5 text-2xl font-black text-neutral-900 dark:text-white font-mono">
            {summary.uniqueStudents}
          </div>
          <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
            de {students.length} aluno(s) na turma
          </p>
        </div>
      </div>

      {/* Barra de Filtros e Ações */}
      <div className="bg-white dark:bg-senai-charcoal border border-neutral-200 dark:border-neutral-800 border-l-4 border-l-senai-red rounded-xl p-4 shadow-sm space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg bg-neutral-100 dark:bg-senai-dark p-1 border border-neutral-200 dark:border-neutral-800">
              {[
                { id: 'TODOS', label: 'Todas' },
                { id: 'GERAL', label: 'Geral da Turma' },
                { id: 'ALUNO', label: 'Por Aluno' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setTypeFilter(opt.id);
                    if (opt.id === 'GERAL') setStudentFilter('TODOS');
                  }}
                  className={`px-3 py-1 rounded-md text-xs font-bold transition-colors ${
                    typeFilter === opt.id
                      ? 'bg-senai-red text-white shadow-sm'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar título, descrição, aluno ou data..."
                className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-senai-dark focus:outline-none focus:ring-2 focus:ring-senai-red w-64"
              />
            </div>

            <select
              value={studentFilter}
              onChange={(e) => {
                setStudentFilter(e.target.value);
                if (e.target.value !== 'TODOS') setTypeFilter('ALUNO');
              }}
              className="text-xs font-semibold rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-senai-dark px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-senai-red max-w-[220px]"
            >
              <option value="TODOS">Todos os Alunos</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>{s.nome}</option>
              ))}
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="text-xs font-semibold rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-senai-dark px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-senai-red"
            >
              <option value="TODAS">Todas Categorias</option>
              {allCategories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openNew('GERAL')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-extrabold uppercase tracking-wide bg-sky-600 hover:bg-sky-700 text-white transition-colors"
            >
              <Megaphone className="w-3.5 h-3.5" />
              Ocorrência Geral
            </button>
            <button
              type="button"
              onClick={() => openNew('ALUNO')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-extrabold uppercase tracking-wide bg-senai-red hover:bg-senai-red-dark text-white transition-colors"
            >
              <UserCheck className="w-3.5 h-3.5" />
              Ocorrência de Aluno
            </button>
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
      </div>

      {/* Lista de Ocorrências */}
      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center shadow-sm">
          <FileWarning className="w-10 h-10 text-neutral-400 mx-auto" />
          <h3 className="mt-3 text-sm font-black text-neutral-800 dark:text-white">
            Nenhuma ocorrência registrada para os filtros selecionados
          </h3>
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            Use os botões acima para registrar uma comunicação geral do dia de aula ou uma ocorrência
            individual de aluno (atraso, saída antecipada, orientação disciplinar, etc.).
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((o) => {
            const isGeneral = o.tipo === 'GERAL';
            return (
              <div
                key={o.id}
                className={`bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 border-l-4 ${
                  isGeneral ? 'border-l-sky-500' : 'border-l-senai-red'
                } rounded-xl p-4 shadow-sm`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1.5 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-extrabold uppercase text-[10px] ${
                          isGeneral
                            ? 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300'
                            : 'bg-red-100 text-senai-red-dark dark:bg-red-950/50 dark:text-red-300'
                        }`}
                      >
                        {isGeneral ? <Megaphone className="w-3 h-3" /> : <UserCheck className="w-3 h-3" />}
                        {isGeneral ? 'Geral da Turma' : o.aluno_nome || 'Aluno'}
                      </span>

                      <span
                        className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                          CATEGORY_STYLES[o.categoria] ||
                          'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {o.categoria}
                      </span>

                      {o.uc_codigo && (
                        <span className="px-2 py-0.5 rounded bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 font-bold text-[10px]">
                          UC: {o.uc_codigo}
                        </span>
                      )}

                      <span className="inline-flex items-center gap-1 text-neutral-500 dark:text-neutral-400 font-semibold">
                        <Calendar className="w-3 h-3" />
                        {formatDateBR(o.data)} ({getWeekdayShort(o.data)})
                      </span>

                      {o.horario && (
                        <span className="inline-flex items-center gap-1 text-neutral-500 dark:text-neutral-400 font-mono">
                          <Clock className="w-3 h-3" />
                          {o.horario}
                        </span>
                      )}
                    </div>

                    <h4 className="text-sm font-black text-neutral-900 dark:text-white">{o.titulo}</h4>

                    {o.descricao && (
                      <p className="text-xs text-neutral-600 dark:text-neutral-300 whitespace-pre-line leading-relaxed">
                        {o.descricao}
                      </p>
                    )}

                    <div className="text-[10px] text-neutral-400 pt-1">
                      Registrado por <strong className="text-neutral-500 dark:text-neutral-300">{o.registrado_por || 'Instrutor'}</strong>
                      {o.tipo === 'ALUNO' && o.aluno_matricula ? ` · Matrícula ${o.aluno_matricula}` : ''}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEdit(o)}
                      title="Editar ocorrência"
                      className="p-1.5 rounded-lg text-senai-red hover:bg-red-50 dark:hover:bg-red-950/40"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(o)}
                      title="Excluir ocorrência"
                      className="p-1.5 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-900/30"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Criar / Editar Ocorrência */}
      {editing && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          onClick={() => !submitting && setEditing(null)}
        >
          <form
            onSubmit={handleSubmit}
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden"
          >
            <div
              className={`${
                editing.tipo === 'GERAL' ? 'bg-sky-600' : 'bg-senai-red'
              } px-5 py-4 text-white flex items-center justify-between`}
            >
              <div className="flex items-center gap-2">
                {editing.tipo === 'GERAL' ? (
                  <Megaphone className="w-4 h-4" />
                ) : (
                  <UserCheck className="w-4 h-4" />
                )}
                <h3 className="font-black uppercase tracking-wide text-sm">
                  {editing.id ? 'Editar Ocorrência' : 'Nova Ocorrência'} ·{' '}
                  {editing.tipo === 'GERAL' ? 'Geral da Turma' : 'Individual (Aluno)'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-1 hover:bg-white/10 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs">
              {errorMsg && (
                <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 text-senai-red-dark dark:text-red-300 font-semibold">
                  {errorMsg}
                </div>
              )}

              {/* Alternar tipo quando criando */}
              {!editing.id && (
                <div className="inline-flex rounded-lg bg-neutral-100 dark:bg-senai-dark p-1 border border-neutral-200 dark:border-neutral-800 w-full">
                  <button
                    type="button"
                    onClick={() =>
                      setEditing({
                        ...editing,
                        tipo: 'GERAL',
                        alunoId: '',
                        categoria: 'Comunicação Geral',
                      })
                    }
                    className={`flex-1 py-1.5 rounded-md text-xs font-bold transition-colors ${
                      editing.tipo === 'GERAL'
                        ? 'bg-sky-600 text-white'
                        : 'text-neutral-600 dark:text-neutral-300'
                    }`}
                  >
                    Geral da Turma (Dia de Aula)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setEditing({
                        ...editing,
                        tipo: 'ALUNO',
                        alunoId: editing.alunoId || students[0]?.id || '',
                        categoria: 'Atraso',
                      })
                    }
                    className={`flex-1 py-1.5 rounded-md text-xs font-bold transition-colors ${
                      editing.tipo === 'ALUNO'
                        ? 'bg-senai-red text-white'
                        : 'text-neutral-600 dark:text-neutral-300'
                    }`}
                  >
                    Individual (Por Aluno)
                  </button>
                </div>
              )}

              {editing.tipo === 'ALUNO' && (
                <div>
                  <label className="block font-bold text-slate-500 mb-1">Aluno *</label>
                  <select
                    required
                    value={editing.alunoId}
                    onChange={(e) => setEditing({ ...editing, alunoId: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                  >
                    <option value="">Selecione um aluno...</option>
                    {students.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.nome} {s.matricula ? `(${s.matricula})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-500 mb-1">Data *</label>
                  <input
                    type="date"
                    required
                    value={editing.data}
                    onChange={(e) => setEditing({ ...editing, data: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-2"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-500 mb-1">Horário (opc.)</label>
                  <input
                    type="time"
                    value={editing.horario}
                    onChange={(e) => setEditing({ ...editing, horario: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-2"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-500 mb-1">UC (opc.)</label>
                  <select
                    value={editing.ucCodigo}
                    onChange={(e) => setEditing({ ...editing, ucCodigo: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-2"
                  >
                    <option value="">Geral da Turma</option>
                    {turmaUcs.map((u) => (
                      <option key={u.codigo} value={u.codigo}>{u.codigo}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-500 mb-1">Categoria *</label>
                <select
                  value={editing.categoria}
                  onChange={(e) => setEditing({ ...editing, categoria: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                >
                  {modalCategories.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-500 mb-1">Título / Resumo *</label>
                <input
                  type="text"
                  required
                  value={editing.titulo}
                  onChange={(e) => setEditing({ ...editing, titulo: e.target.value })}
                  placeholder={
                    editing.tipo === 'GERAL'
                      ? 'Ex.: Orientação geral sobre entrega do projeto e uso de celulares'
                      : 'Ex.: Saída antecipada autorizada pela coordenação'
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-500 mb-1">Detalhes / Observações</label>
                <textarea
                  rows={4}
                  value={editing.descricao}
                  onChange={(e) => setEditing({ ...editing, descricao: e.target.value })}
                  placeholder="Descreva os detalhes da comunicação, orientação ou ocorrência..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3"
                />
              </div>
            </div>

            <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submitting}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-extrabold uppercase tracking-wide disabled:opacity-60 text-white ${
                  editing.tipo === 'GERAL'
                    ? 'bg-sky-600 hover:bg-sky-700'
                    : 'bg-senai-red hover:bg-senai-red-dark'
                }`}
              >
                <Save className="w-3.5 h-3.5" />
                {submitting ? 'Salvando...' : 'Salvar Ocorrência'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default OccurrencesView;
