import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  Award,
  Plus,
  Copy,
  Download,
  Upload,
  Search,
  Edit3,
  Trash2,
  X,
  Save,
  CheckCircle2,
  AlertCircle,
  Scale,
  Users,
  TrendingUp,
  AlertTriangle,
} from 'lucide-react';
import {
  TURMAS_2027,
  MIN_GRADE,
  MIN_ATTENDANCE_PCT,
  getTurmaUcs,
  calculateStudentAttendance,
  formatDateBR,
} from '../data/academico2027';
import { downloadCSV } from '../services/diarioService';
import { parseCSV, readCSVFile, normalizeText } from '../utils/csv';

const ASSESSMENT_TYPES = ['Prova', 'Projeto', 'Prática', 'Atividade', 'Seminário', 'Avaliação'];

const getCombinedStatus = (finalInfo, freqPct) => {
  const hasFreqRisk = freqPct < MIN_ATTENDANCE_PCT;
  if (!finalInfo) {
    return {
      label: hasFreqRisk ? 'Sem notas · Falta' : 'Sem notas',
      style: hasFreqRisk
        ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
        : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400',
    };
  }

  const belowGrade = finalInfo.final < MIN_GRADE;
  const complete = finalInfo.gradedCount >= finalInfo.totalCount;

  if (belowGrade && hasFreqRisk) {
    return {
      label: 'Risco Nota + Falta',
      style: 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300',
    };
  }
  if (belowGrade) {
    return {
      label: 'Abaixo da Média',
      style: 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300',
    };
  }
  if (hasFreqRisk) {
    return {
      label: 'Risco de Falta',
      style: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
    };
  }
  return {
    label: complete ? 'Aprovado' : 'No caminho',
    style: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
  };
};

const stripWeightSuffix = (header) =>
  String(header ?? '')
    .replace(/\s*\(peso[^)]*\)\s*$/i, '')
    .trim();

const GradesView = ({
  turma,
  uc,
  semestre,
  students,
  lessons,
  attendanceMap,
  gradesBundle,
  onCreateAssessment,
  onUpdateAssessment,
  onDeleteAssessment,
  onCopyAssessments,
  onSaveScore,
  onImportGrades,
}) => {
  const { assessments = [], scores = {}, finalGrades = {} } = gradesBundle || {};

  const [search, setSearch] = useState('');
  const [drafts, setDrafts] = useState({});
  const [savingCell, setSavingCell] = useState('');
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Modal criar/editar avaliação
  const [editingAssessment, setEditingAssessment] = useState(null);
  const [submittingAssessment, setSubmittingAssessment] = useState(false);

  // Modal copiar de outra UC
  const [showCopyModal, setShowCopyModal] = useState(false);
  const [copySource, setCopySource] = useState(() => ({
    turmaId: turma.id,
    semestre,
    ucCodigo: getTurmaUcs(turma.id, semestre)[0]?.codigo || '',
  }));
  const [copying, setCopying] = useState(false);

  // Modal importação CSV
  const fileInputRef = useRef(null);
  const [importPreview, setImportPreview] = useState(null);
  const [importing, setImporting] = useState(false);

  // Limpa rascunhos ao trocar de turma/UC/semestre
  useEffect(() => {
    setDrafts({});
    setNotice('');
    setErrorMsg('');
  }, [turma.id, uc.codigo, semestre]);

  const totalWeight = useMemo(
    () => assessments.reduce((acc, a) => acc + (Number(a.peso) || 0), 0),
    [assessments],
  );

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        s.nome.toLowerCase().includes(q) ||
        String(s.matricula || '').toLowerCase().includes(q),
    );
  }, [students, search]);

  const statsSummary = useMemo(() => {
    const gradedFinals = students
      .map((s) => finalGrades[s.id]?.final)
      .filter((v) => v !== undefined && v !== null);

    const avg =
      gradedFinals.length > 0
        ? Math.round(gradedFinals.reduce((acc, v) => acc + v, 0) / gradedFinals.length)
        : null;

    const aboveMin = gradedFinals.filter((v) => v >= MIN_GRADE).length;
    const belowMin = gradedFinals.filter((v) => v < MIN_GRADE).length;

    return {
      avg,
      gradedStudents: gradedFinals.length,
      aboveMin,
      belowMin,
    };
  }, [students, finalGrades]);

  const openNewAssessment = () => {
    setErrorMsg('');
    setEditingAssessment({
      id: null,
      nome: '',
      tipo: 'Prova',
      peso: assessments.length === 0 ? '30' : '10',
      data: '',
      descricao: '',
    });
  };

  const openEditAssessment = (a) => {
    setErrorMsg('');
    setEditingAssessment({
      id: a.id,
      nome: a.nome,
      tipo: a.tipo || 'Avaliação',
      peso: String(a.peso),
      data: a.data || '',
      descricao: a.descricao || '',
    });
  };

  const handleSubmitAssessment = async (e) => {
    e.preventDefault();
    if (!editingAssessment) return;
    setSubmittingAssessment(true);
    setErrorMsg('');
    try {
      const payload = {
        nome: editingAssessment.nome.trim(),
        tipo: editingAssessment.tipo || 'Avaliação',
        peso: Number(String(editingAssessment.peso).replace(',', '.')),
        data: editingAssessment.data || '',
        descricao: editingAssessment.descricao.trim(),
      };
      if (editingAssessment.id) {
        await onUpdateAssessment(editingAssessment.id, payload);
        setNotice(`Avaliação "${payload.nome}" atualizada.`);
      } else {
        await onCreateAssessment(payload);
        setNotice(`Avaliação "${payload.nome}" adicionada à UC ${uc.codigo}.`);
      }
      setEditingAssessment(null);
    } catch (err) {
      setErrorMsg(err.message || 'Erro ao salvar avaliação.');
    } finally {
      setSubmittingAssessment(false);
    }
  };

  const handleDeleteAssessment = async (a) => {
    if (
      !window.confirm(
        `Excluir a avaliação "${a.nome}" (peso ${a.peso})? Todas as notas lançadas nesta avaliação também serão removidas.`,
      )
    ) {
      return;
    }
    setErrorMsg('');
    try {
      await onDeleteAssessment(a.id);
      setNotice(`Avaliação "${a.nome}" removida.`);
    } catch (err) {
      setErrorMsg(err.message || 'Erro ao excluir avaliação.');
    }
  };

  const handleConfirmCopy = async (e) => {
    e.preventDefault();
    setCopying(true);
    setErrorMsg('');
    try {
      const res = await onCopyAssessments({
        sourceTurmaId: copySource.turmaId,
        sourceUcCodigo: copySource.ucCodigo,
        sourceSemestre: Number(copySource.semestre),
      });
      setShowCopyModal(false);
      setNotice(
        `${res?.copied ?? 0} avaliação(ões) copiada(s) de ${copySource.turmaId} · ${copySource.ucCodigo} (${copySource.semestre}º Sem).`,
      );
    } catch (err) {
      setErrorMsg(err.message || 'Erro ao copiar avaliações.');
    } finally {
      setCopying(false);
    }
  };

  const getCellValue = (avaliacaoId, alunoId) => {
    const key = `${avaliacaoId}__${alunoId}`;
    if (Object.prototype.hasOwnProperty.call(drafts, key)) {
      return drafts[key];
    }
    return scores[key] ?? '';
  };

  const commitCellScore = async (avaliacaoId, alunoId) => {
    const key = `${avaliacaoId}__${alunoId}`;
    if (!Object.prototype.hasOwnProperty.call(drafts, key)) return;

    const raw = String(drafts[key] ?? '').trim();
    const current = String(scores[key] ?? '').trim();

    if (raw === current) {
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      return;
    }

    if (raw !== '') {
      const num = Number(raw.replace(',', '.'));
      if (Number.isNaN(num) || num < 0 || num > 100) {
        setErrorMsg('A nota deve ser um número entre 0 e 100.');
        return;
      }
    }

    setSavingCell(key);
    setErrorMsg('');
    try {
      await onSaveScore(avaliacaoId, alunoId, raw);
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    } catch (err) {
      setErrorMsg(err.message || 'Erro ao salvar nota.');
    } finally {
      setSavingCell('');
    }
  };

  const handleExportCSV = () => {
    const headers = [
      'MATRÍCULA',
      'NOME',
      ...assessments.map((a) => `${a.nome} (peso ${a.peso})`),
      'NOTA FINAL',
      '% PRESENÇA',
      'SITUAÇÃO',
    ];

    const rows = students.map((student) => {
      const att = calculateStudentAttendance(student.id, lessons, attendanceMap, uc.totalAulas);
      const finalInfo = finalGrades[student.id];
      const status = getCombinedStatus(finalInfo, att.pctPrevisto);
      return [
        student.matricula || '',
        student.nome,
        ...assessments.map((a) => scores[`${a.id}__${student.id}`] ?? ''),
        finalInfo ? finalInfo.final : '',
        `${att.pctPrevisto.toFixed(0)}%`,
        status.label,
      ];
    });

    downloadCSV(`notas_${turma.nome}_${uc.codigo}_sem${semestre}_2027.csv`, headers, rows);
  };

  const handleFileSelected = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorMsg('');
    setNotice('');

    if (assessments.length === 0) {
      setErrorMsg('Cadastre pelo menos uma avaliação antes de importar notas via CSV.');
      return;
    }

    try {
      const text = await readCSVFile(file);
      const { headers, rows } = parseCSV(text);

      if (headers.length === 0 || rows.length === 0) {
        setErrorMsg('O arquivo CSV está vazio ou sem linhas de dados.');
        return;
      }

      const idxMat = headers.findIndex((h) => {
        const n = normalizeText(h);
        return n === 'MATRICULA' || n === 'MAT' || n === 'MAT.';
      });
      const idxNome = headers.findIndex((h) => {
        const n = normalizeText(h);
        return n === 'NOME' || n === 'ALUNO';
      });

      if (idxMat < 0 && idxNome < 0) {
        setErrorMsg(
          'Coluna "NOME" ou "MATRÍCULA" não encontrada no CSV. Exporte o boletim CSV primeiro para manter o cabeçalho padrão.',
        );
        return;
      }

      // Mapeia colunas do CSV para avaliações cadastradas na UC
      const assessmentByNorm = new Map(assessments.map((a) => [normalizeText(a.nome), a]));
      const matchedColumns = [];
      headers.forEach((h, colIdx) => {
        if (colIdx === idxMat || colIdx === idxNome) return;
        const cleanNorm = normalizeText(stripWeightSuffix(h));
        const match = assessmentByNorm.get(cleanNorm);
        if (match) {
          matchedColumns.push({ colIdx, assessment: match });
        }
      });

      if (matchedColumns.length === 0) {
        setErrorMsg(
          'Nenhuma coluna de avaliação do CSV corresponde às avaliações cadastradas nesta UC. Exporte o CSV atual ou confira os nomes das avaliações.',
        );
        return;
      }

      const studentByMat = new Map();
      const studentByName = new Map();
      for (const s of students) {
        const matKey = String(s.matricula || '').trim().toLowerCase();
        if (matKey) studentByMat.set(matKey, s);
        studentByName.set(normalizeText(s.nome), s);
      }

      const entries = [];
      const previewRows = [];
      const skipped = [];

      rows.forEach((cols, rowIdx) => {
        const rawMat = idxMat >= 0 ? String(cols[idxMat] ?? '').trim() : '';
        const rawNome = idxNome >= 0 ? String(cols[idxNome] ?? '').trim() : '';
        const student =
          (rawMat && studentByMat.get(rawMat.toLowerCase())) ||
          (rawNome && studentByName.get(normalizeText(rawNome)));

        if (!student) {
          skipped.push(`Linha ${rowIdx + 2}: aluno não encontrado ("${rawNome || rawMat}")`);
          return;
        }

        const rowScores = {};
        let rowHasAny = false;
        for (const { colIdx, assessment } of matchedColumns) {
          const rawVal = String(cols[colIdx] ?? '').trim();
          if (rawVal === '') {
            rowScores[assessment.id] = '';
            continue;
          }
          const num = Number(rawVal.replace(',', '.'));
          if (Number.isNaN(num) || num < 0 || num > 100) {
            skipped.push(
              `Linha ${rowIdx + 2} (${student.nome} · ${assessment.nome}): nota inválida "${rawVal}"`,
            );
            continue;
          }
          entries.push({
            avaliacaoId: assessment.id,
            alunoId: student.id,
            nota: num,
          });
          rowScores[assessment.id] = String(num);
          rowHasAny = true;
        }

        if (rowHasAny) {
          previewRows.push({ student, rowScores });
        }
      });

      if (entries.length === 0) {
        setErrorMsg('Nenhuma nota válida encontrada no arquivo CSV.');
        return;
      }

      setImportPreview({
        filename: file.name,
        matchedColumns,
        entries,
        previewRows,
        skipped,
      });
    } catch (err) {
      setErrorMsg(err.message || 'Erro ao ler o arquivo CSV.');
    }
  };

  const handleConfirmImport = async () => {
    if (!importPreview || !onImportGrades) return;
    setImporting(true);
    setErrorMsg('');
    try {
      const res = await onImportGrades(importPreview.entries);
      setImportPreview(null);
      setNotice(`Importação concluída: ${res?.summary?.saved ?? importPreview.entries.length} nota(s) gravada(s).`);
    } catch (err) {
      setErrorMsg(err.message || 'Erro ao importar notas.');
    } finally {
      setImporting(false);
    }
  };

  const sourceUcs = getTurmaUcs(copySource.turmaId, Number(copySource.semestre));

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

      {errorMsg && !editingAssessment && !showCopyModal && !importPreview && (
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

      {/* Cards de resumo da UC */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-senai-charcoal border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 shadow-sm">
          <div className="flex items-center justify-between text-neutral-500 dark:text-neutral-400 text-[11px] font-bold uppercase">
            <span>Média da Turma</span>
            <TrendingUp className="w-4 h-4 text-senai-red" />
          </div>
          <div className="mt-2 text-2xl font-black text-neutral-900 dark:text-white font-mono">
            {statsSummary.avg !== null ? statsSummary.avg : '—'}
          </div>
          <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
            {statsSummary.gradedStudents}/{students.length} aluno(s) com nota
          </p>
        </div>

        <div className="bg-white dark:bg-senai-charcoal border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 shadow-sm">
          <div className="flex items-center justify-between text-neutral-500 dark:text-neutral-400 text-[11px] font-bold uppercase">
            <span>Na Média (≥ {MIN_GRADE})</span>
            <Users className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="mt-2 text-2xl font-black text-emerald-600 dark:text-emerald-400 font-mono">
            {statsSummary.aboveMin}
          </div>
          <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
            Escala 0–100 · arredondamento inteiro
          </p>
        </div>

        <div className="bg-white dark:bg-senai-charcoal border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 shadow-sm">
          <div className="flex items-center justify-between text-neutral-500 dark:text-neutral-400 text-[11px] font-bold uppercase">
            <span>Abaixo da Média</span>
            <AlertTriangle className="w-4 h-4 text-rose-500" />
          </div>
          <div className="mt-2 text-2xl font-black text-rose-600 dark:text-rose-400 font-mono">
            {statsSummary.belowMin}
          </div>
          <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
            Nota final parcial &lt; {MIN_GRADE}
          </p>
        </div>

        <div className="bg-white dark:bg-senai-charcoal border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 shadow-sm">
          <div className="flex items-center justify-between text-neutral-500 dark:text-neutral-400 text-[11px] font-bold uppercase">
            <span>Avaliações · Pesos</span>
            <Scale className="w-4 h-4 text-sky-500" />
          </div>
          <div className="mt-2 text-2xl font-black text-neutral-900 dark:text-white font-mono">
            {assessments.length}
          </div>
          <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
            Soma dos pesos: <strong>{totalWeight}</strong>
          </p>
        </div>
      </div>

      {/* Barra de controles */}
      <div className="bg-white dark:bg-senai-charcoal border border-neutral-200 dark:border-neutral-800 border-l-4 border-l-senai-red rounded-xl p-4 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar aluno ou matrícula..."
              className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-senai-dark focus:outline-none focus:ring-2 focus:ring-senai-red w-60"
            />
          </div>
          <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
            Média ponderada parcial: <span className="font-mono">round(∑(nota × peso) / ∑pesos)</span>
          </span>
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
            onClick={openNewAssessment}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-extrabold uppercase tracking-wide bg-senai-red hover:bg-senai-red-dark text-white transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            Nova Avaliação
          </button>
          <button
            type="button"
            onClick={() => {
              setErrorMsg('');
              setCopySource({
                turmaId: turma.id,
                semestre,
                ucCodigo: getTurmaUcs(turma.id, semestre)[0]?.codigo || '',
              });
              setShowCopyModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-neutral-800 dark:text-neutral-100 transition-colors"
          >
            <Copy className="w-3.5 h-3.5" />
            Copiar de outra UC
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={assessments.length === 0}
            title="Importar notas preenchidas a partir do CSV exportado"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white transition-colors"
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

      {/* Estado vazio quando nenhuma avaliação foi configurada */}
      {assessments.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center shadow-sm">
          <Award className="w-10 h-10 text-senai-red mx-auto" />
          <h3 className="mt-3 text-base font-black text-neutral-900 dark:text-white">
            Nenhuma avaliação cadastrada para {uc.codigo} ({turma.nome})
          </h3>
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400 max-w-md mx-auto">
            Cadastre as avaliações desta Unidade Curricular (ex.: Prova Teórica peso 30, Projeto peso
            40, Atividades peso 30) ou copie a estrutura de outra UC para começar a lançar as notas.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={openNewAssessment}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-extrabold uppercase tracking-wide bg-senai-red hover:bg-senai-red-dark text-white"
            >
              <Plus className="w-4 h-4" />
              Criar Primeira Avaliação
            </button>
            <button
              type="button"
              onClick={() => setShowCopyModal(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold border border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-50 dark:hover:bg-neutral-800"
            >
              <Copy className="w-4 h-4" />
              Copiar de outra UC
            </button>
          </div>
        </div>
      ) : (
        /* Planilha de Notas */
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 uppercase text-[10px]">
                <tr>
                  <th className="px-4 py-3 font-bold sticky left-0 bg-slate-100 dark:bg-slate-800 z-10 min-w-[220px]">
                    Aluno
                  </th>
                  {assessments.map((a) => (
                    <th
                      key={a.id}
                      className="px-3 py-2.5 font-bold text-center border-l border-slate-200 dark:border-slate-700 min-w-[130px]"
                    >
                      <div className="flex flex-col items-center gap-1">
                        <div className="flex items-center gap-1">
                          <span className="text-[11px] font-extrabold text-slate-800 dark:text-white normal-case">
                            {a.nome}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 text-[9px] font-bold">
                          <span className="px-1.5 py-0.5 rounded bg-senai-red/10 text-senai-red dark:bg-senai-red/20 dark:text-red-300">
                            Peso {a.peso}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                            {a.tipo}
                          </span>
                        </div>
                        {a.data && (
                          <span className="text-[9px] font-normal text-slate-400">
                            {formatDateBR(a.data)}
                          </span>
                        )}
                        <div className="flex items-center gap-1 mt-0.5">
                          <button
                            type="button"
                            onClick={() => openEditAssessment(a)}
                            title={a.descricao ? `${a.descricao} — Editar avaliação` : 'Editar avaliação'}
                            className="p-1 rounded text-slate-500 hover:text-senai-red hover:bg-slate-200/70 dark:hover:bg-slate-700"
                          >
                            <Edit3 className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteAssessment(a)}
                            title="Excluir avaliação"
                            className="p-1 rounded text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-900/30"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </th>
                  ))}
                  <th className="px-3 py-3 font-bold text-center border-l border-slate-200 dark:border-slate-700">
                    Lançadas
                  </th>
                  <th className="px-3 py-3 font-bold text-center">Nota Final</th>
                  <th className="px-3 py-3 font-bold text-center">Freq.</th>
                  <th className="px-3 py-3 font-bold text-center">Situação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredStudents.map((student, rowIndex) => {
                  const att = calculateStudentAttendance(student.id, lessons, attendanceMap, uc.totalAulas);
                  const finalInfo = finalGrades[student.id];
                  const status = getCombinedStatus(finalInfo, att.pctPrevisto);

                  return (
                    <tr key={student.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-2.5 sticky left-0 bg-white dark:bg-slate-900 z-10 border-r border-slate-100 dark:border-slate-800">
                        <div className="font-bold text-slate-800 dark:text-slate-100">{student.nome}</div>
                        {student.matricula && (
                          <div className="text-[10px] font-mono text-slate-400">{student.matricula}</div>
                        )}
                      </td>
                      {assessments.map((a) => {
                        const key = `${a.id}__${student.id}`;
                        const val = getCellValue(a.id, student.id);
                        const isSaving = savingCell === key;
                        return (
                          <td
                            key={a.id}
                            className="px-2 py-2 text-center border-l border-slate-100 dark:border-slate-800"
                          >
                            <input
                              type="text"
                              inputMode="decimal"
                              data-grade-col={a.id}
                              data-grade-row={rowIndex}
                              value={val}
                              onChange={(e) =>
                                setDrafts((prev) => ({ ...prev, [key]: e.target.value }))
                              }
                              onBlur={() => commitCellScore(a.id, student.id)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  commitCellScore(a.id, student.id);
                                  const nextInput = document.querySelector(
                                    `input[data-grade-col="${a.id}"][data-grade-row="${rowIndex + 1}"]`,
                                  );
                                  if (nextInput) nextInput.focus();
                                }
                              }}
                              placeholder="—"
                              className={`w-16 text-center text-xs font-mono font-bold rounded-lg border px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-senai-red transition-colors ${
                                isSaving
                                  ? 'border-amber-400 bg-amber-50 dark:bg-amber-950/30'
                                  : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white'
                              }`}
                            />
                          </td>
                        );
                      })}
                      <td className="px-3 py-2 text-center font-mono text-slate-500 border-l border-slate-100 dark:border-slate-800">
                        {finalInfo ? `${finalInfo.gradedCount}/${finalInfo.totalCount}` : `0/${assessments.length}`}
                      </td>
                      <td className="px-3 py-2 text-center">
                        <span
                          className={`inline-flex items-center justify-center min-w-[2.75rem] px-2.5 py-1 rounded-lg font-mono text-sm font-black ${
                            !finalInfo
                              ? 'bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500'
                              : finalInfo.final >= MIN_GRADE
                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                                : 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300'
                          }`}
                        >
                          {finalInfo ? finalInfo.final : '—'}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-center font-mono font-bold">
                        <span
                          className={
                            att.pctPrevisto < MIN_ATTENDANCE_PCT
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-slate-700 dark:text-slate-300'
                          }
                        >
                          {att.pctPrevisto.toFixed(0)}%
                        </span>
                      </td>
                      <td className="px-3 py-2 text-center whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${status.style}`}>
                          {status.label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
                {filteredStudents.length === 0 && (
                  <tr>
                    <td colSpan={assessments.length + 5} className="px-4 py-10 text-center text-slate-400">
                      Nenhum aluno encontrado para a busca informada.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Criar / Editar Avaliação */}
      {editingAssessment && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          onClick={() => !submittingAssessment && setEditingAssessment(null)}
        >
          <form
            onSubmit={handleSubmitAssessment}
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden"
          >
            <div className="bg-senai-red px-5 py-4 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Award className="w-4 h-4" />
                <h3 className="font-black uppercase tracking-wide text-sm">
                  {editingAssessment.id ? 'Editar Avaliação' : 'Nova Avaliação'} · {uc.codigo}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingAssessment(null)}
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
              <div>
                <label className="block font-bold text-slate-500 mb-1">Nome da Avaliação *</label>
                <input
                  type="text"
                  required
                  value={editingAssessment.nome}
                  onChange={(e) => setEditingAssessment({ ...editingAssessment, nome: e.target.value })}
                  placeholder="Ex.: Prova 1, Projeto Integrador, Lista Prática..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-500 mb-1">Tipo</label>
                  <select
                    value={editingAssessment.tipo}
                    onChange={(e) => setEditingAssessment({ ...editingAssessment, tipo: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-2"
                  >
                    {ASSESSMENT_TYPES.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-500 mb-1">Peso *</label>
                  <input
                    type="number"
                    required
                    min="0.1"
                    max="1000"
                    step="any"
                    value={editingAssessment.peso}
                    onChange={(e) => setEditingAssessment({ ...editingAssessment, peso: e.target.value })}
                    placeholder="Ex.: 30"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-500 mb-1">Data (opc.)</label>
                  <input
                    type="date"
                    value={editingAssessment.data}
                    onChange={(e) => setEditingAssessment({ ...editingAssessment, data: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-2"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-500 mb-1">Descrição / Critérios (opcional)</label>
                <textarea
                  rows={2}
                  value={editingAssessment.descricao}
                  onChange={(e) => setEditingAssessment({ ...editingAssessment, descricao: e.target.value })}
                  placeholder="Ex.: Avaliação prática individual no laboratório..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-2.5"
                />
              </div>
            </div>

            <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-2">
              <button
                type="button"
                disabled={submittingAssessment}
                onClick={() => setEditingAssessment(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submittingAssessment}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-extrabold uppercase tracking-wide bg-senai-red hover:bg-senai-red-dark disabled:opacity-60 text-white"
              >
                <Save className="w-3.5 h-3.5" />
                {submittingAssessment ? 'Salvando...' : 'Salvar Avaliação'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Copiar Avaliações de outra UC */}
      {showCopyModal && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          onClick={() => !copying && setShowCopyModal(false)}
        >
          <form
            onSubmit={handleConfirmCopy}
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden"
          >
            <div className="bg-senai-dark px-5 py-4 text-white flex items-center justify-between border-b-2 border-senai-red">
              <div className="flex items-center gap-2">
                <Copy className="w-4 h-4" />
                <h3 className="font-black uppercase tracking-wide text-sm">
                  Copiar Avaliações para {uc.codigo}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCopyModal(false)}
                className="p-1 hover:bg-white/10 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs">
              <p className="text-slate-600 dark:text-slate-300">
                Selecione a turma, semestre e UC de origem para copiar os nomes, tipos e pesos das
                avaliações (apenas a estrutura, sem notas dos alunos).
              </p>

              {errorMsg && (
                <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 text-senai-red-dark dark:text-red-300 font-semibold">
                  {errorMsg}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-500 mb-1">Turma Origem</label>
                  <select
                    value={copySource.turmaId}
                    onChange={(e) => {
                      const nextTurma = e.target.value;
                      const nextUcs = getTurmaUcs(nextTurma, Number(copySource.semestre));
                      setCopySource({
                        ...copySource,
                        turmaId: nextTurma,
                        ucCodigo: nextUcs[0]?.codigo || '',
                      });
                    }}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                  >
                    {Object.values(TURMAS_2027).map((t) => (
                      <option key={t.id} value={t.id}>{t.nome}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-500 mb-1">Semestre</label>
                  <select
                    value={copySource.semestre}
                    onChange={(e) => {
                      const nextSem = Number(e.target.value);
                      const nextUcs = getTurmaUcs(copySource.turmaId, nextSem);
                      setCopySource({
                        ...copySource,
                        semestre: nextSem,
                        ucCodigo: nextUcs[0]?.codigo || '',
                      });
                    }}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                  >
                    <option value={1}>1º Semestre 2027</option>
                    <option value={2}>2º Semestre 2027</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-500 mb-1">Unidade Curricular Origem</label>
                <select
                  value={copySource.ucCodigo}
                  onChange={(e) => setCopySource({ ...copySource, ucCodigo: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                >
                  {sourceUcs.map((u) => (
                    <option key={u.codigo} value={u.codigo}>
                      {u.codigo} — {u.nome}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-2">
              <button
                type="button"
                disabled={copying}
                onClick={() => setShowCopyModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={copying}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-extrabold uppercase tracking-wide bg-senai-red hover:bg-senai-red-dark disabled:opacity-60 text-white"
              >
                <Copy className="w-3.5 h-3.5" />
                {copying ? 'Copiando...' : 'Copiar Avaliações'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Pré-visualização de Importação CSV de Notas */}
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
                    Importar Notas CSV · {uc.codigo} ({turma.nome})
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
                <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200 font-bold">
                  {importPreview.entries.length} nota(s) prontas para importar
                </span>
                <span className="px-2.5 py-1 rounded-full bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-200 font-bold">
                  {importPreview.matchedColumns.length} avaliação(ões) reconhecida(s)
                </span>
                {importPreview.skipped.length > 0 && (
                  <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200 font-bold">
                    {importPreview.skipped.length} aviso(s)
                  </span>
                )}
              </div>

              {errorMsg && (
                <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 text-senai-red-dark dark:text-red-300 font-semibold">
                  {errorMsg}
                </div>
              )}

              {importPreview.skipped.length > 0 && (
                <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-[11px] text-amber-800 dark:text-amber-200">
                  <strong>Avisos:</strong> {importPreview.skipped.slice(0, 5).join(' · ')}
                  {importPreview.skipped.length > 5 ? ` (+${importPreview.skipped.length - 5})` : ''}
                </div>
              )}

              <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="overflow-x-auto max-h-80">
                  <table className="w-full text-xs text-left border-collapse">
                    <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 uppercase text-[10px] sticky top-0">
                      <tr>
                        <th className="px-3 py-2 font-bold">Aluno</th>
                        {importPreview.matchedColumns.map(({ assessment }) => (
                          <th key={assessment.id} className="px-3 py-2 font-bold text-center">
                            {assessment.nome} (p.{assessment.peso})
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {importPreview.previewRows.map(({ student, rowScores }) => (
                        <tr key={student.id}>
                          <td className="px-3 py-2 font-bold text-slate-800 dark:text-slate-100">
                            {student.nome}
                          </td>
                          {importPreview.matchedColumns.map(({ assessment }) => (
                            <td key={assessment.id} className="px-3 py-2 text-center font-mono">
                              {rowScores[assessment.id] || <span className="text-slate-400">—</span>}
                            </td>
                          ))}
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
    </div>
  );
};

export default GradesView;
