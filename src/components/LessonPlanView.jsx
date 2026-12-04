import React, { useState, useMemo, useRef } from 'react';
import {
  Download,
  Upload,
  Edit3,
  Plus,
  Search,
  X,
  Save,
  BookOpen,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import {
  LESSON_STATUSES,
  PROFESSORES,
  STATUS_COLORS,
  formatDateBR,
  getWeekdayShort,
} from '../data/academico2027';
import { downloadCSV } from '../services/diarioService';
import { parseCSV, readCSVFile, normalizeText, normalizeDateISO } from '../utils/csv';

const findHeaderIndex = (headers, matchers) =>
  headers.findIndex((h) => {
    const norm = normalizeText(h);
    return matchers.some((m) => norm === m || norm.startsWith(m));
  });

const LessonPlanView = ({ turma, uc, semestre, lessons, onSaveLesson, onImportLessons }) => {
  const [statusFilter, setStatusFilter] = useState('TODOS');
  const [profFilter, setProfFilter] = useState('TODOS');
  const [search, setSearch] = useState('');
  const [editingLesson, setEditingLesson] = useState(null);

  const fileInputRef = useRef(null);
  const [importPreview, setImportPreview] = useState(null);
  const [importError, setImportError] = useState('');
  const [importNotice, setImportNotice] = useState('');
  const [importing, setImporting] = useState(false);

  const filteredLessons = useMemo(() => {
    const q = search.trim().toLowerCase();
    return lessons.filter((l) => {
      if (statusFilter !== 'TODOS' && l.status !== statusFilter) return false;
      if (profFilter !== 'TODOS' && l.professor !== profFilter) return false;
      if (!q) return true;
      return (
        l.data.includes(q) ||
        formatDateBR(l.data).includes(q) ||
        (l.aula_teorica || '').toLowerCase().includes(q) ||
        (l.aula_pratica || '').toLowerCase().includes(q) ||
        (l.capacidades || '').toLowerCase().includes(q)
      );
    });
  }, [lessons, statusFilter, profFilter, search]);

  const handleOpenNew = () => {
    const today = new Date().toISOString().split('T')[0];
    setEditingLesson({
      id: `${turma.id}_${uc.codigo}_${semestre}_${today}_extra_${Date.now()}`,
      turma_id: turma.id,
      uc_codigo: uc.codigo,
      semestre,
      data: today,
      semana: null,
      qtd_aulas: Object.values(uc.aulasPorDia)[0] || 4,
      professor: uc.defaultProfessor,
      status: 'PLANEJADO',
      aula_teorica: '',
      aula_pratica: '',
      avaliacao: '',
      capacidades: '',
      recursos: 'Projetor; Notebooks; Quadro branco',
    });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!editingLesson) return;
    onSaveLesson({
      ...editingLesson,
      qtd_aulas: Number(editingLesson.qtd_aulas) || 0,
    });
    setEditingLesson(null);
  };

  const handleExportCSV = () => {
    const headers = [
      'DIA',
      'SEMANA',
      'SEMESTRE',
      'QTD AULAS',
      'PROFESSOR',
      'STATUS',
      'AULA TEÓRICA/CONHECIMENTOS RELACIONADOS',
      'AULA PRÁTICA/ESTRATÉGIAS DE ENSINO',
      'AVALIAÇÃO',
      'CAPACIDADES TÉCNICAS / SOCIOEMOCIONAIS',
      'RECURSOS',
    ];
    const rows = lessons.map((l) => [
      l.data,
      l.semana ?? '',
      l.semestre,
      l.qtd_aulas,
      l.professor,
      l.status,
      l.aula_teorica,
      l.aula_pratica,
      l.avaliacao,
      l.capacidades,
      l.recursos,
    ]);
    downloadCSV(`conteudos_${turma.nome}_${uc.codigo}_sem${semestre}_2027.csv`, headers, rows);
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

      const idxDia = findHeaderIndex(headers, ['DIA', 'DATA']);
      if (idxDia < 0) {
        setImportError(
          'Coluna "DIA" (ou "DATA") não encontrada no CSV. Exporte o modelo primeiro para manter o cabeçalho padrão.',
        );
        return;
      }

      const idxSemana = findHeaderIndex(headers, ['SEMANA']);
      const idxQtd = findHeaderIndex(headers, ['QTD AULAS', 'QTD', 'AULAS']);
      const idxProf = findHeaderIndex(headers, ['PROFESSOR']);
      const idxStatus = findHeaderIndex(headers, ['STATUS']);
      const idxTeorica = findHeaderIndex(headers, ['AULA TEORICA', 'TEORICA', 'CONHECIMENTOS']);
      const idxPratica = findHeaderIndex(headers, ['AULA PRATICA', 'PRATICA', 'ESTRATEGIAS']);
      const idxAvaliacao = findHeaderIndex(headers, ['AVALIACAO']);
      const idxCapacidades = findHeaderIndex(headers, ['CAPACIDADES']);
      const idxRecursos = findHeaderIndex(headers, ['RECURSOS']);

      const existingByDate = new Map(lessons.map((l) => [l.data, l]));
      const parsedItems = [];
      const skipped = [];

      rows.forEach((cols, rowIndex) => {
        const rawDate = cols[idxDia];
        const isoDate = normalizeDateISO(rawDate);
        if (!isoDate) {
          skipped.push(`Linha ${rowIndex + 2}: data inválida ("${rawDate || ''}")`);
          return;
        }

        const existing = existingByDate.get(isoDate);
        const item = { data: isoDate };

        if (idxSemana >= 0) {
          const val = String(cols[idxSemana] ?? '').trim();
          if (val !== '' && !Number.isNaN(Number(val))) item.semana = Number(val);
          else if (existing) item.semana = existing.semana;
        }
        if (idxQtd >= 0) {
          const val = String(cols[idxQtd] ?? '').trim();
          if (val !== '' && !Number.isNaN(Number(val))) item.qtd_aulas = Number(val);
        }
        if (idxProf >= 0) {
          const val = String(cols[idxProf] ?? '').trim();
          if (val) item.professor = val;
        }
        if (idxStatus >= 0) {
          const val = String(cols[idxStatus] ?? '').trim().toUpperCase();
          if (val) item.status = val;
        }
        if (idxTeorica >= 0) item.aula_teorica = String(cols[idxTeorica] ?? '').trim();
        if (idxPratica >= 0) item.aula_pratica = String(cols[idxPratica] ?? '').trim();
        if (idxAvaliacao >= 0) item.avaliacao = String(cols[idxAvaliacao] ?? '').trim();
        if (idxCapacidades >= 0) item.capacidades = String(cols[idxCapacidades] ?? '').trim();
        if (idxRecursos >= 0) item.recursos = String(cols[idxRecursos] ?? '').trim();

        const hasContent = Boolean((item.aula_teorica || '').trim() || (item.aula_pratica || '').trim());
        const effectiveStatus =
          (!item.status || item.status === 'NÃO PLANEJADO') && hasContent
            ? 'PLANEJADO'
            : item.status || existing?.status || 'NÃO PLANEJADO';

        parsedItems.push({
          payload: item,
          action: existing ? 'update' : 'create',
          effectiveStatus,
        });
      });

      if (parsedItems.length === 0) {
        setImportError('Nenhuma linha com data válida encontrada no arquivo CSV.');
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
    if (!importPreview || !onImportLessons) return;
    setImporting(true);
    setImportError('');
    try {
      const summary = await onImportLessons(importPreview.items.map((i) => i.payload));
      setImportPreview(null);
      setImportNotice(
        `Importação concluída: ${summary?.updated ?? 0} aula(s) atualizada(s) e ${summary?.created ?? 0} nova(s) adicionada(s).`,
      );
    } catch (err) {
      setImportError(err.message || 'Erro ao importar conteúdos.');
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

      {/* Filtros e ações */}
      <div className="bg-white dark:bg-senai-charcoal border border-neutral-200 dark:border-neutral-800 border-l-4 border-l-senai-red rounded-xl p-4 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar conteúdo, data ou capacidade..."
              className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-senai-dark focus:outline-none focus:ring-2 focus:ring-senai-red w-64"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="text-xs font-semibold rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-senai-dark px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-senai-red"
          >
            <option value="TODOS">Todos os Status</option>
            {LESSON_STATUSES.map((st) => (
              <option key={st} value={st}>{st}</option>
            ))}
          </select>

          <select
            value={profFilter}
            onChange={(e) => setProfFilter(e.target.value)}
            className="text-xs font-semibold rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-senai-dark px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-senai-red"
          >
            <option value="TODOS">Todos Professores</option>
            {PROFESSORES.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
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
            onClick={handleOpenNew}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-extrabold uppercase tracking-wide bg-senai-red hover:bg-senai-red-dark text-white transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            Nova Data / Reposição
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Importar conteúdos preenchidos a partir do CSV exportado"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white transition-colors"
          >
            <Upload className="w-3.5 h-3.5" />
            Importar CSV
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

      {/* Lista de dias / conteúdos */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 uppercase text-[10px]">
              <tr>
                <th className="px-3 py-3 font-bold">Dia</th>
                <th className="px-3 py-3 font-bold text-center">Sem.</th>
                <th className="px-3 py-3 font-bold text-center">Aulas</th>
                <th className="px-3 py-3 font-bold">Professor</th>
                <th className="px-3 py-3 font-bold">Status</th>
                <th className="px-3 py-3 font-bold min-w-[260px]">Aula Teórica / Conhecimentos</th>
                <th className="px-3 py-3 font-bold min-w-[240px]">Aula Prática / Estratégias</th>
                <th className="px-3 py-3 font-bold text-right">Editar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredLessons.map((lesson) => (
                <tr
                  key={lesson.id}
                  onClick={() => setEditingLesson({ ...lesson })}
                  className="hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer transition-colors"
                >
                  <td className="px-3 py-3 whitespace-nowrap font-bold text-slate-800 dark:text-slate-100">
                    <div>{formatDateBR(lesson.data)}</div>
                    <div className="text-[10px] font-normal text-slate-400">{getWeekdayShort(lesson.data)}</div>
                  </td>
                  <td className="px-3 py-3 text-center font-mono text-slate-500">
                    {lesson.semana ? `S${lesson.semana}` : '—'}
                  </td>
                  <td className="px-3 py-3 text-center font-mono font-bold">
                    {lesson.qtd_aulas}
                  </td>
                  <td className="px-3 py-3 font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    {lesson.professor || '—'}
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${STATUS_COLORS[lesson.status] || STATUS_COLORS['NÃO PLANEJADO']}`}>
                      {lesson.status}
                    </span>
                  </td>
                  <td className="px-3 py-3 text-slate-600 dark:text-slate-300 max-w-xs">
                    <p className="line-clamp-2 whitespace-pre-line">
                      {lesson.aula_teorica || <span className="italic text-slate-400">Clique para preencher...</span>}
                    </p>
                  </td>
                  <td className="px-3 py-3 text-slate-600 dark:text-slate-300 max-w-xs">
                    <p className="line-clamp-2 whitespace-pre-line">
                      {lesson.aula_pratica || <span className="italic text-slate-400">—</span>}
                    </p>
                  </td>
                  <td className="px-3 py-3 text-right">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingLesson({ ...lesson });
                      }}
                      className="p-1.5 rounded-lg text-senai-red hover:bg-red-50 dark:hover:bg-red-950/40"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
              {filteredLessons.length === 0 && (
                <tr>
                  <td colSpan="8" className="px-4 py-10 text-center text-slate-400">
                    Nenhum registro encontrado para os filtros selecionados.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal de Pré-visualização de Importação CSV */}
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
                    Importar Conteúdos CSV · {uc.codigo} ({turma.nome})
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
                  {importPreview.updateCount} data(s) existente(s) para atualizar
                </span>
                {importPreview.createCount > 0 && (
                  <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200 font-bold">
                    {importPreview.createCount} nova(s) data(s) para criar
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
                        <th className="px-3 py-2 font-bold">Dia</th>
                        <th className="px-3 py-2 font-bold">Ação</th>
                        <th className="px-3 py-2 font-bold">Status</th>
                        <th className="px-3 py-2 font-bold">Aula Teórica / Conhecimentos</th>
                        <th className="px-3 py-2 font-bold">Aula Prática / Estratégias</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {importPreview.items.map(({ payload, action, effectiveStatus }) => (
                        <tr key={payload.data}>
                          <td className="px-3 py-2 whitespace-nowrap font-bold">
                            {formatDateBR(payload.data)}
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                action === 'update'
                                  ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300'
                                  : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                              }`}
                            >
                              {action === 'update' ? 'Atualizar' : 'Nova'}
                            </span>
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${STATUS_COLORS[effectiveStatus] || STATUS_COLORS['NÃO PLANEJADO']}`}>
                              {effectiveStatus}
                            </span>
                          </td>
                          <td className="px-3 py-2 max-w-xs truncate text-slate-600 dark:text-slate-300">
                            {payload.aula_teorica || <span className="italic text-slate-400">—</span>}
                          </td>
                          <td className="px-3 py-2 max-w-xs truncate text-slate-600 dark:text-slate-300">
                            {payload.aula_pratica || <span className="italic text-slate-400">—</span>}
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

      {/* Modal de edição do Plano de Aula */}
      {editingLesson && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          onClick={() => setEditingLesson(null)}
        >
          <form
            onSubmit={handleSubmit}
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden"
          >
            <div className="bg-senai-red px-5 py-4 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <BookOpen className="w-5 h-5" />
                <div>
                  <h3 className="font-black uppercase tracking-wide text-sm">
                    Diário de Conteúdo · {uc.codigo} ({turma.nome})
                  </h3>
                  <p className="text-xs text-red-100">
                    {formatDateBR(editingLesson.data)} ({getWeekdayShort(editingLesson.data)})
                    {editingLesson.semana ? ` · Semana ${editingLesson.semana}/20` : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingLesson(null)}
                className="p-1.5 hover:bg-white/10 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-bold text-slate-500 mb-1">Data</label>
                  <input
                    type="date"
                    required
                    value={editingLesson.data}
                    onChange={(e) => setEditingLesson({ ...editingLesson, data: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-500 mb-1">Qtd Aulas</label>
                  <input
                    type="number"
                    min="0"
                    max="10"
                    value={editingLesson.qtd_aulas}
                    onChange={(e) => setEditingLesson({ ...editingLesson, qtd_aulas: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-500 mb-1">Professor</label>
                  <select
                    value={editingLesson.professor}
                    onChange={(e) => setEditingLesson({ ...editingLesson, professor: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                  >
                    {PROFESSORES.map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-500 mb-1">Status</label>
                  <select
                    value={editingLesson.status}
                    onChange={(e) => setEditingLesson({ ...editingLesson, status: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                  >
                    {LESSON_STATUSES.map((st) => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-500 mb-1">
                  Aula Teórica / Conhecimentos Relacionados
                </label>
                <textarea
                  rows={3}
                  value={editingLesson.aula_teorica}
                  onChange={(e) => setEditingLesson({ ...editingLesson, aula_teorica: e.target.value })}
                  placeholder="Ex.: Protocolo HTTP, métodos GET/POST/PUT/DELETE, códigos de status..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-500 mb-1">
                  Aula Prática / Estratégias de Ensino
                </label>
                <textarea
                  rows={3}
                  value={editingLesson.aula_pratica}
                  onChange={(e) => setEditingLesson({ ...editingLesson, aula_pratica: e.target.value })}
                  placeholder="Ex.: Laboratório prático, atividade em grupo, exercícios guiados..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-500 mb-1">Avaliação</label>
                  <textarea
                    rows={2}
                    value={editingLesson.avaliacao}
                    onChange={(e) => setEditingLesson({ ...editingLesson, avaliacao: e.target.value })}
                    placeholder="Ex.: Formativa: entrega do exercício..."
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-2.5"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-500 mb-1">
                    Capacidades Técnicas / Socioemocionais
                  </label>
                  <textarea
                    rows={2}
                    value={editingLesson.capacidades}
                    onChange={(e) => setEditingLesson({ ...editingLesson, capacidades: e.target.value })}
                    placeholder="Ex.: CT 4, 5 | CS 1, 2"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-2.5"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-500 mb-1">Recursos</label>
                <input
                  type="text"
                  value={editingLesson.recursos}
                  onChange={(e) => setEditingLesson({ ...editingLesson, recursos: e.target.value })}
                  placeholder="Ex.: Projetor; Notebooks; VS Code; Git/GitHub"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>
            </div>

            <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingLesson(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-extrabold uppercase tracking-wide bg-senai-red hover:bg-senai-red-dark text-white"
              >
                <Save className="w-3.5 h-3.5" />
                Salvar Conteúdo
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default LessonPlanView;
