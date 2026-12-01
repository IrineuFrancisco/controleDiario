import React, { useState, useMemo } from 'react';
import { UserPlus, Trash2, Edit3, Search, Download, X, Save, Laptop } from 'lucide-react';
import { calculateStudentAttendance } from '../data/academico2027';
import { downloadCSV } from '../services/diarioService';

const StudentsView = ({
  turma,
  uc,
  students,
  lessons,
  attendanceMap,
  onSaveStudent,
  onRemoveStudent,
}) => {
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        s.nome.toLowerCase().includes(q) ||
        String(s.matricula).toLowerCase().includes(q) ||
        (s.email || '').toLowerCase().includes(q),
    );
  }, [students, search]);

  const openNew = () => {
    setEditing({
      id: `${turma.id.toLowerCase()}_${Date.now()}`,
      turma_id: turma.id,
      matricula: '',
      nome: '',
      email: '',
      notebook: '',
      patrimonio: '',
    });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!editing || !editing.nome.trim()) return;
    onSaveStudent({
      ...editing,
      nome: editing.nome.trim(),
      matricula: editing.matricula.trim(),
      email: editing.email.trim(),
    });
    setEditing(null);
  };

  const handleExport = () => {
    downloadCSV(
      `alunos_${turma.nome}_2027.csv`,
      ['MATRÍCULA', 'NOME', 'E-MAIL', 'NOTEBOOK', 'PATRIMÔNIO'],
      students.map((s) => [s.matricula, s.nome, s.email, s.notebook, s.patrimonio]),
    );
  };

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-senai-charcoal border border-neutral-200 dark:border-neutral-800 border-l-4 border-l-senai-red rounded-xl p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar aluno, matrícula ou e-mail..."
            className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-senai-dark focus:outline-none focus:ring-2 focus:ring-senai-red w-72"
          />
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-extrabold uppercase tracking-wide bg-senai-red hover:bg-senai-red-dark text-white transition-colors"
          >
            <UserPlus className="w-3.5 h-3.5" />
            Novo Aluno
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-senai-dark hover:bg-neutral-800 dark:bg-neutral-700 dark:hover:bg-neutral-600 text-white transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar CSV
          </button>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 uppercase text-[10px]">
              <tr>
                <th className="px-4 py-3 font-bold">Matrícula</th>
                <th className="px-4 py-3 font-bold">Aluno</th>
                <th className="px-4 py-3 font-bold">E-mail</th>
                <th className="px-4 py-3 font-bold">Notebook / Patr.</th>
                <th className="px-4 py-3 font-bold text-center">Freq. ({uc.codigo})</th>
                <th className="px-4 py-3 font-bold text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((student) => {
                const stats = calculateStudentAttendance(student.id, lessons, attendanceMap, uc.totalAulas);
                return (
                  <tr key={student.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-mono text-slate-500">{student.matricula}</td>
                    <td className="px-4 py-3 font-bold text-slate-800 dark:text-slate-100">{student.nome}</td>
                    <td className="px-4 py-3 text-slate-500 dark:text-slate-400">{student.email || '—'}</td>
                    <td className="px-4 py-3 text-slate-500 dark:text-slate-400">
                      {student.notebook ? (
                        <span className="inline-flex items-center gap-1 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md font-mono text-[11px]">
                          <Laptop className="w-3 h-3" /> #{student.notebook} ({student.patrimonio || 's/p'})
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-4 py-3 text-center font-mono font-bold">
                      <span className={stats.pctPrevisto < 80 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}>
                        {stats.pctPrevisto.toFixed(1)}%
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setEditing({ ...student })}
                        className="p-1.5 rounded-lg text-senai-red hover:bg-red-50 dark:hover:bg-red-950/40 mr-1"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`Remover ${student.nome} da turma ${turma.nome}?`)) {
                            onRemoveStudent(student.id);
                          }
                        }}
                        className="p-1.5 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-900/30"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {editing && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          onClick={() => setEditing(null)}
        >
          <form
            onSubmit={handleSubmit}
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden"
          >
            <div className="bg-senai-red px-5 py-4 text-white flex items-center justify-between">
              <h3 className="font-black uppercase tracking-wide text-sm">Cadastro de Aluno · {turma.nome}</h3>
              <button type="button" onClick={() => setEditing(null)} className="p-1 hover:bg-white/10 rounded-lg">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-500 mb-1">Nome Completo</label>
                <input
                  type="text"
                  required
                  value={editing.nome}
                  onChange={(e) => setEditing({ ...editing, nome: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-500 mb-1">Matrícula</label>
                  <input
                    type="text"
                    required
                    value={editing.matricula}
                    onChange={(e) => setEditing({ ...editing, matricula: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-500 mb-1">Notebook #</label>
                  <input
                    type="text"
                    value={editing.notebook}
                    onChange={(e) => setEditing({ ...editing, notebook: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-500 mb-1">E-mail SENAI</label>
                  <input
                    type="email"
                    value={editing.email}
                    onChange={(e) => setEditing({ ...editing, email: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-500 mb-1">Patrimônio</label>
                  <input
                    type="text"
                    value={editing.patrimonio}
                    onChange={(e) => setEditing({ ...editing, patrimonio: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                  />
                </div>
              </div>
            </div>
            <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-extrabold uppercase tracking-wide bg-senai-red hover:bg-senai-red-dark text-white"
              >
                <Save className="w-3.5 h-3.5" />
                Salvar
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default StudentsView;
