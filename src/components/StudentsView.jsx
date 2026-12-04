import React, { useState, useMemo, useRef } from 'react';
import {
  UserPlus,
  Trash2,
  Edit3,
  Search,
  Download,
  Upload,
  X,
  Save,
  Laptop,
  CheckCircle2,
  AlertCircle,
  FileWarning,
} from 'lucide-react';
import { calculateStudentAttendance } from '../data/academico2027';
import { downloadCSV } from '../services/diarioService';
import { parseCSV, readCSVFile, normalizeText } from '../utils/csv';

const findHeaderIndex = (headers, matchers) =>
  headers.findIndex((h) => {
    const norm = normalizeText(h);
    return matchers.some((m) => norm === m || norm.startsWith(m));
  });

const StudentsView = ({
  turma,
  uc,
  students,
  lessons,
  attendanceMap,
  occurrences = [],
  onSaveStudent,
  onRemoveStudent,
  onImportStudents,
  onOpenStudentOccurrences,
}) => {
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(null);

  const fileInputRef = useRef(null);
  const [importPreview, setImportPreview] = useState(null);
  const [importError, setImportError] = useState('');
  const [importNotice, setImportNotice] = useState('');
  const [importing, setImporting] = useState(false);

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

  const handleFileSelected = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setImportError('');
    setImportNotice('');

    try {
      const text = await readCSVFile(file);
      const { headers, rows } = parseCSV(text);

      if (headers.length === 0 || rows.length === 0) {
        setImportError('O arquivo CSV está vazio ou sem linhas de dados.');
        return;
      }

      const idxNome = findHeaderIndex(headers, ['NOME', 'ALUNO']);
      if (idxNome < 0) {
        setImportError(
          'Coluna "NOME" não encontrada no CSV. Exporte o modelo primeiro para manter o cabeçalho padrão.',
        );
        return;
      }

      const idxMat = findHeaderIndex(headers, ['MATRICULA', 'MAT']);
      const idxEmail = findHeaderIndex(headers, ['E-MAIL', 'EMAIL']);
      const idxNotebook = findHeaderIndex(headers, ['NOTEBOOK', 'NOTE']);
      const idxPatrimonio = findHeaderIndex(headers, ['PATRIMONIO', 'PATR']);

      const byMat = new Map();
      const byName = new Map();
      for (const s of students) {
        const matKey = String(s.matricula || '').trim().toLowerCase();
        if (matKey) byMat.set(matKey, s);
        byName.set(normalizeText(s.nome), s);
      }

      const parsedItems = [];
      const skipped = [];

      rows.forEach((cols, rowIndex) => {
        const nome = String(cols[idxNome] ?? '').trim();
        if (nome.length < 2) {
          skipped.push(`Linha ${rowIndex + 2}: nome vazio ou inválido`);
          return;
        }

        const payload = {
          matricula: idxMat >= 0 ? String(cols[idxMat] ?? '').trim() : '',
          nome,
          email: idxEmail >= 0 ? String(cols[idxEmail] ?? '').trim() : '',
          notebook: idxNotebook >= 0 ? String(cols[idxNotebook] ?? '').trim() : '',
          patrimonio: idxPatrimonio >= 0 ? String(cols[idxPatrimonio] ?? '').trim() : '',
        };

        const matKey = payload.matricula.toLowerCase();
        const match = (matKey && byMat.get(matKey)) || byName.get(normalizeText(payload.nome));

        parsedItems.push({
          payload,
          action: match ? 'update' : 'create',
        });
      });

      if (parsedItems.length === 0) {
        setImportError('Nenhum aluno válido encontrado no arquivo CSV.');
        return;
      }

      setImportPreview({
        filename: file.name,
        items: parsedItems,
        skipped,
        updateCount: parsedItems.filter((i) => i.action === 'update').length,
        createCount: parsedItems.filter((i) => i.action === 'create').length,
      });
    } catch (err) {
      setImportError(err.message || 'Erro ao ler o arquivo CSV.');
    }
  };

  const handleConfirmImport = async () => {
    if (!importPreview || !onImportStudents) return;
    setImporting(true);
    setImportError('');
    try {
      const summary = await onImportStudents(importPreview.items.map((i) => i.payload));
      setImportPreview(null);
      setImportNotice(
        `Importação concluída: ${summary?.updated ?? 0} aluno(s) atualizado(s) e ${summary?.created ?? 0} novo(s) cadastrado(s).`,
      );
    } catch (err) {
      setImportError(err.message || 'Erro ao importar alunos.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-4">
      {importNotice && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-200 font-semibold flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{importNotice}</span>
          </div>
          <button type="button" onClick={() => setImportNotice('')} className="p-1 hover:bg-black/5 rounded">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {importError && !importPreview && (
        <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-senai-red-dark dark:text-red-300 font-semibold flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{importError}</span>
          </div>
          <button type="button" onClick={() => setImportError('')} className="p-1 hover:bg-black/5 rounded">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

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
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={handleFileSelected}
            className="hidden"
          />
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
            onClick={() => fileInputRef.current?.click()}
            title="Importar alunos preenchidos a partir do CSV exportado"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white transition-colors"
          >
            <Upload className="w-3.5 h-3.5" />
            Importar CSV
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
                    <td className="px-4 py-3 font-mono text-slate-500">{student.matricula || '—'}</td>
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
                      {onOpenStudentOccurrences && (() => {
                        const count = occurrences.filter(
                          (o) => o.tipo === 'ALUNO' && o.aluno_id === student.id,
                        ).length;
                        return (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenStudentOccurrences({
                                mode: count > 0 ? 'filter-student' : 'new-student',
                                alunoId: student.id,
                              })
                            }
                            title={
                              count > 0
                                ? `Ver ${count} ocorrência(s) deste aluno`
                                : 'Registrar ocorrência individual para este aluno'
                            }
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold mr-1 transition-colors ${
                              count > 0
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 hover:bg-amber-200 dark:hover:bg-amber-900/60'
                                : 'text-slate-400 hover:text-sky-600 hover:bg-sky-50 dark:hover:bg-sky-950/40'
                            }`}
                          >
                            <FileWarning className="w-3.5 h-3.5" />
                            {count > 0 ? count : ''}
                          </button>
                        );
                      })()}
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

      {/* Modal de Pré-visualização de Importação CSV de Alunos */}
      {importPreview && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          onClick={() => !importing && setImportPreview(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl w-full max-w-4xl max-h-[88vh] flex flex-col overflow-hidden"
          >
            <div className="bg-emerald-600 px-5 py-4 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Upload className="w-5 h-5" />
                <div>
                  <h3 className="font-black uppercase tracking-wide text-sm">
                    Importar Alunos CSV · {turma.nome}
                  </h3>
                  <p className="text-xs text-emerald-100">{importPreview.filename}</p>
                </div>
              </div>
              <button
                type="button"
                disabled={importing}
                onClick={() => setImportPreview(null)}
                className="p-1.5 hover:bg-white/10 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-1 rounded-full bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-200 font-bold">
                  {importPreview.updateCount} aluno(s) existente(s) para atualizar
                </span>
                {importPreview.createCount > 0 && (
                  <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200 font-bold">
                    {importPreview.createCount} novo(s) aluno(s) para cadastrar
                  </span>
                )}
                {importPreview.skipped.length > 0 && (
                  <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200 font-bold">
                    {importPreview.skipped.length} linha(s) ignorada(s)
                  </span>
                )}
              </div>

              {importError && (
                <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 text-senai-red-dark dark:text-red-300 font-semibold">
                  {importError}
                </div>
              )}

              {importPreview.skipped.length > 0 && (
                <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-[11px] text-amber-800 dark:text-amber-200">
                  <strong>Linhas ignoradas:</strong> {importPreview.skipped.slice(0, 5).join(' · ')}
                  {importPreview.skipped.length > 5 ? ` (+${importPreview.skipped.length - 5})` : ''}
                </div>
              )}

              <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="overflow-x-auto max-h-80">
                  <table className="w-full text-xs text-left border-collapse">
                    <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 uppercase text-[10px] sticky top-0">
                      <tr>
                        <th className="px-3 py-2 font-bold">Ação</th>
                        <th className="px-3 py-2 font-bold">Matrícula</th>
                        <th className="px-3 py-2 font-bold">Nome</th>
                        <th className="px-3 py-2 font-bold">E-mail</th>
                        <th className="px-3 py-2 font-bold">Notebook / Patr.</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {importPreview.items.map(({ payload, action }, idx) => (
                        <tr key={`${payload.nome}-${idx}`}>
                          <td className="px-3 py-2 whitespace-nowrap">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                action === 'update'
                                  ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300'
                                  : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                              }`}
                            >
                              {action === 'update' ? 'Atualizar' : 'Novo'}
                            </span>
                          </td>
                          <td className="px-3 py-2 font-mono text-slate-500">
                            {payload.matricula || '—'}
                          </td>
                          <td className="px-3 py-2 font-bold text-slate-800 dark:text-slate-100">
                            {payload.nome}
                          </td>
                          <td className="px-3 py-2 text-slate-500 dark:text-slate-400">
                            {payload.email || '—'}
                          </td>
                          <td className="px-3 py-2 text-slate-500 dark:text-slate-400">
                            {payload.notebook || payload.patrimonio
                              ? `${payload.notebook ? `#${payload.notebook}` : ''}${payload.patrimonio ? ` (${payload.patrimonio})` : ''}`.trim()
                              : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex justify-end gap-2">
              <button
                type="button"
                disabled={importing}
                onClick={() => setImportPreview(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={importing}
                onClick={handleConfirmImport}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-extrabold uppercase tracking-wide bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white"
              >
                <Upload className="w-3.5 h-3.5" />
                {importing ? 'Importando...' : 'Confirmar Importação'}
              </button>
            </div>
          </div>
        </div>
      )}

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
