import React, { useState, useEffect, useCallback } from 'react';
import {
  BarChart3,
  ClipboardCheck,
  Award,
  BookOpen,
  FileWarning,
  Users,
  Server,
  Download,
  Sun,
  Moon,
  LogOut,
  KeyRound,
  X,
  ShieldAlert,
  RefreshCw,
} from 'lucide-react';
import { TURMAS_2027, ACADEMIC_YEAR, getTurmaUcs } from './data/academico2027';
import {
  checkAuthSession,
  logoutInstructor,
  changeInstructorPassword,
  loadStudents,
  saveStudent,
  removeStudent,
  importStudentsBatch,
  loadAllTurmaLessons,
  saveLesson,
  importLessonsBatch,
  loadAttendance,
  saveAttendanceBatch,
  loadGrades,
  createAssessment,
  updateAssessment,
  deleteAssessment,
  copyAssessments,
  saveAssessmentScore,
  importGradesBatch,
  loadOccurrences,
  createOccurrence,
  updateOccurrence,
  deleteOccurrence,
  getBackupDownloadUrl,
} from './services/diarioService';
import LoginView from './components/LoginView';
import DashboardView from './components/DashboardView';
import AttendanceView from './components/AttendanceView';
import GradesView from './components/GradesView';
import LessonPlanView from './components/LessonPlanView';
import OccurrencesView from './components/OccurrencesView';
import StudentsView from './components/StudentsView';

const validateStrongPassword = (pwd) => {
  if (pwd.length < 10) return 'A nova senha deve ter pelo menos 10 caracteres.';
  if (!/[a-z]/.test(pwd)) return 'A nova senha deve conter pelo menos uma letra minúscula.';
  if (!/[A-Z]/.test(pwd)) return 'A nova senha deve conter pelo menos uma letra maiúscula.';
  if (!/[0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?`~]/.test(pwd)) {
    return 'A nova senha deve conter pelo menos um número ou símbolo.';
  }
  return '';
};

const App = () => {
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('diario_theme') === 'dark');
  const [authStatus, setAuthStatus] = useState('checking'); // checking | authenticated | unauthenticated | forbidden | offline
  const [authUser, setAuthUser] = useState(null);
  const [forbiddenMsg, setForbiddenMsg] = useState('');

  const [showPwdModal, setShowPwdModal] = useState(false);
  const [pwdForm, setPwdForm] = useState({ current: '', next: '', confirm: '' });
  const [pwdError, setPwdError] = useState('');
  const [pwdSuccess, setPwdSuccess] = useState('');

  const [turmaId, setTurmaId] = useState('DEV01');
  const [semestre, setSemestre] = useState(1);
  const [selectedUcCode, setSelectedUcCode] = useState(() => getTurmaUcs('DEV01', 1)[0].codigo);
  const [activeTab, setActiveTab] = useState('dashboard');

  const [students, setStudents] = useState([]);
  const [allUcLessons, setAllUcLessons] = useState({});
  const [attendanceMap, setAttendanceMap] = useState({});
  const [gradesBundle, setGradesBundle] = useState({
    assessments: [],
    scores: {},
    finalGrades: {},
    data: {},
  });
  const [occurrences, setOccurrences] = useState([]);
  const [occurrenceIntent, setOccurrenceIntent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState('');

  const turma = TURMAS_2027[turmaId];
  const turmaUcs = getTurmaUcs(turmaId, semestre);
  const currentUc = turmaUcs.find((u) => u.codigo === selectedUcCode) || turmaUcs[0];
  const currentLessons = allUcLessons[currentUc.codigo] || [];

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    localStorage.setItem('diario_theme', darkMode ? 'dark' : 'light');
  }, [darkMode]);

  const verifySession = useCallback(async () => {
    setAuthStatus('checking');
    const res = await checkAuthSession();
    setAuthStatus(res.status);
    setAuthUser(res.user || null);
    if (res.status === 'forbidden') {
      setForbiddenMsg(res.error || 'Acesso restrito aos computadores autorizados.');
    }
  }, []);

  useEffect(() => {
    verifySession();
  }, [verifySession]);

  const handleAuthError = useCallback((err) => {
    if (err?.code === 'AUTH_REQUIRED' || err?.status === 401) {
      setAuthUser(null);
      setAuthStatus('unauthenticated');
      return true;
    }
    if (err?.code === 'PASSWORD_CHANGE_REQUIRED') {
      setAuthUser((prev) => (prev ? { ...prev, mustChangePassword: true } : prev));
      return true;
    }
    return false;
  }, []);

  const handleChangeTurma = (nextTurmaId) => {
    setTurmaId(nextTurmaId);
    setSelectedUcCode(getTurmaUcs(nextTurmaId, semestre)[0].codigo);
  };

  const handleChangeSemestre = (nextSemestre) => {
    setSemestre(nextSemestre);
    const nextUcs = getTurmaUcs(turmaId, nextSemestre);
    if (!nextUcs.some((u) => u.codigo === selectedUcCode)) {
      setSelectedUcCode(nextUcs[0].codigo);
    }
  };

  const refreshData = useCallback(async () => {
    if (authStatus !== 'authenticated' || authUser?.mustChangePassword) return;
    setLoading(true);
    setApiError('');
    try {
      const [studentsRes, lessonsByUc, attMap, grBundle, occList] = await Promise.all([
        loadStudents(turmaId),
        loadAllTurmaLessons(turmaId, semestre),
        loadAttendance(turmaId, currentUc.codigo, semestre),
        loadGrades(turmaId, currentUc.codigo, semestre),
        loadOccurrences(turmaId, semestre),
      ]);
      setStudents(studentsRes.data);
      setAllUcLessons(lessonsByUc);
      setAttendanceMap(attMap);
      setGradesBundle(grBundle);
      setOccurrences(occList);
    } catch (err) {
      if (!handleAuthError(err)) {
        setApiError(err.message || 'Erro ao carregar dados do servidor.');
      }
    } finally {
      setLoading(false);
    }
  }, [authStatus, authUser?.mustChangePassword, turmaId, semestre, currentUc.codigo, handleAuthError]);

  useEffect(() => {
    refreshData();
  }, [refreshData]);

  const handleSaveAttendanceBatch = async (entries) => {
    try {
      const updatedMap = await saveAttendanceBatch({
        turmaId,
        ucCodigo: currentUc.codigo,
        semestre,
        entries,
      });
      setAttendanceMap(updatedMap);
    } catch (err) {
      if (!handleAuthError(err)) {
        setApiError(err.message || 'Erro ao salvar chamada.');
      }
    }
  };

  const handleCreateAssessment = async (payload) => {
    try {
      const updated = await createAssessment({
        turmaId,
        ucCodigo: currentUc.codigo,
        semestre,
        ...payload,
      });
      setGradesBundle(updated);
    } catch (err) {
      handleAuthError(err);
      throw err;
    }
  };

  const handleUpdateAssessment = async (id, payload) => {
    try {
      const updated = await updateAssessment(id, {
        turmaId,
        ucCodigo: currentUc.codigo,
        semestre,
        ...payload,
      });
      setGradesBundle(updated);
    } catch (err) {
      handleAuthError(err);
      throw err;
    }
  };

  const handleDeleteAssessment = async (id) => {
    try {
      const updated = await deleteAssessment({
        id,
        turmaId,
        ucCodigo: currentUc.codigo,
        semestre,
      });
      setGradesBundle(updated);
    } catch (err) {
      handleAuthError(err);
      throw err;
    }
  };

  const handleCopyAssessments = async (source) => {
    try {
      const updated = await copyAssessments({
        turmaId,
        ucCodigo: currentUc.codigo,
        semestre,
        ...source,
      });
      setGradesBundle(updated);
      return updated;
    } catch (err) {
      handleAuthError(err);
      throw err;
    }
  };

  const handleSaveAssessmentScore = async (avaliacaoId, alunoId, nota) => {
    try {
      const updated = await saveAssessmentScore({
        turmaId,
        ucCodigo: currentUc.codigo,
        semestre,
        avaliacaoId,
        alunoId,
        nota,
      });
      setGradesBundle(updated);
    } catch (err) {
      handleAuthError(err);
      throw err;
    }
  };

  const handleImportGrades = async (entries) => {
    try {
      const updated = await importGradesBatch({
        turmaId,
        ucCodigo: currentUc.codigo,
        semestre,
        entries,
      });
      setGradesBundle(updated);
      return updated;
    } catch (err) {
      handleAuthError(err);
      throw err;
    }
  };

  const handleCreateOccurrence = async (payload) => {
    try {
      const updated = await createOccurrence({
        turmaId,
        semestre,
        ...payload,
      });
      setOccurrences(updated);
    } catch (err) {
      handleAuthError(err);
      throw err;
    }
  };

  const handleUpdateOccurrence = async (id, payload) => {
    try {
      const updated = await updateOccurrence(id, {
        turmaId,
        semestre,
        ...payload,
      });
      setOccurrences(updated);
    } catch (err) {
      handleAuthError(err);
      throw err;
    }
  };

  const handleDeleteOccurrence = async (id) => {
    try {
      const updated = await deleteOccurrence({
        id,
        turmaId,
        semestre,
      });
      setOccurrences(updated);
    } catch (err) {
      handleAuthError(err);
      throw err;
    }
  };

  const handleOpenOccurrenceShortcut = (intent) => {
    setOccurrenceIntent(intent);
    setActiveTab('occurrences');
  };

  const handleSaveLesson = async (lesson) => {
    try {
      const updatedList = await saveLesson(lesson);
      setAllUcLessons((prev) => ({
        ...prev,
        [lesson.uc_codigo]: updatedList,
      }));
    } catch (err) {
      if (!handleAuthError(err)) {
        setApiError(err.message || 'Erro ao salvar aula.');
      }
    }
  };

  const handleImportLessons = async (importedLessons) => {
    try {
      const res = await importLessonsBatch({
        turmaId,
        ucCodigo: currentUc.codigo,
        semestre,
        lessons: importedLessons,
      });
      setAllUcLessons((prev) => ({
        ...prev,
        [currentUc.codigo]: res.data || [],
      }));
      return res.summary;
    } catch (err) {
      if (!handleAuthError(err)) {
        setApiError(err.message || 'Erro ao importar conteúdos.');
      }
      throw err;
    }
  };

  const handleSaveStudent = async (student) => {
    try {
      const updated = await saveStudent(student);
      setStudents(updated);
    } catch (err) {
      if (!handleAuthError(err)) {
        setApiError(err.message || 'Erro ao salvar aluno.');
      }
    }
  };

  const handleImportStudents = async (importedStudents) => {
    try {
      const res = await importStudentsBatch({
        turmaId,
        students: importedStudents,
      });
      setStudents(res.data || []);
      return res.summary;
    } catch (err) {
      if (!handleAuthError(err)) {
        setApiError(err.message || 'Erro ao importar alunos.');
      }
      throw err;
    }
  };

  const handleRemoveStudent = async (studentId) => {
    try {
      const updated = await removeStudent(turmaId, studentId);
      setStudents(updated);
    } catch (err) {
      if (!handleAuthError(err)) {
        setApiError(err.message || 'Erro ao remover aluno.');
      }
    }
  };

  const handleSelectUcAndTab = (ucCode, tab) => {
    setSelectedUcCode(ucCode);
    setActiveTab(tab);
  };

  const handleLogout = async () => {
    await logoutInstructor();
    setAuthUser(null);
    setAuthStatus('unauthenticated');
    setShowPwdModal(false);
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPwdError('');
    setPwdSuccess('');

    const strengthError = validateStrongPassword(pwdForm.next);
    if (strengthError) {
      setPwdError(strengthError);
      return;
    }
    if (pwdForm.next !== pwdForm.confirm) {
      setPwdError('A confirmação não confere com a nova senha.');
      return;
    }

    try {
      const res = await changeInstructorPassword(pwdForm.current, pwdForm.next);
      setPwdSuccess('Senha alterada com sucesso!');
      setAuthUser((prev) => res.user || (prev ? { ...prev, mustChangePassword: false } : prev));
      setPwdForm({ current: '', next: '', confirm: '' });
      setTimeout(() => {
        setShowPwdModal(false);
        setPwdSuccess('');
      }, 800);
    } catch (err) {
      if (!handleAuthError(err)) {
        setPwdError(err.message || 'Erro ao alterar senha.');
      }
    }
  };

  // Estados de bloqueio / autenticação
  if (authStatus === 'checking') {
    return (
      <div className="min-h-screen bg-senai-dark flex items-center justify-center text-neutral-300 text-sm font-semibold">
        Verificando sessão no servidor...
      </div>
    );
  }

  if (authStatus === 'offline') {
    return (
      <div className="min-h-screen bg-senai-dark flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white dark:bg-senai-charcoal rounded-xl border-t-4 border-senai-red p-6 text-center shadow-2xl">
          <ShieldAlert className="w-10 h-10 text-senai-red mx-auto" />
          <h1 className="mt-3 text-lg font-black uppercase text-neutral-900 dark:text-white">
            Servidor Indisponível
          </h1>
          <p className="mt-2 text-xs text-neutral-600 dark:text-neutral-300">
            Não foi possível conectar ao servidor do Diário de Classe. Por segurança, o acesso sem
            autenticação está desativado.
          </p>
          <button
            type="button"
            onClick={verifySession}
            className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-extrabold uppercase tracking-wide bg-senai-red hover:bg-senai-red-dark text-white transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Tentar novamente
          </button>
        </div>
      </div>
    );
  }

  if (authStatus === 'forbidden') {
    return (
      <div className="min-h-screen bg-senai-dark flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white dark:bg-senai-charcoal rounded-xl border-t-4 border-senai-red p-6 text-center shadow-2xl">
          <ShieldAlert className="w-10 h-10 text-senai-red mx-auto" />
          <h1 className="mt-3 text-lg font-black uppercase text-neutral-900 dark:text-white">
            Acesso Restrito
          </h1>
          <p className="mt-2 text-xs text-neutral-600 dark:text-neutral-300">{forbiddenMsg}</p>
        </div>
      </div>
    );
  }

  if (authStatus === 'unauthenticated') {
    return (
      <LoginView
        onLoginSuccess={(user) => {
          setAuthUser(user);
          setAuthStatus('authenticated');
        }}
      />
    );
  }

  // Bloqueio obrigatório para troca da senha inicial antes de liberar qualquer dado
  if (authUser?.mustChangePassword) {
    return (
      <div className="min-h-screen bg-senai-dark flex items-center justify-center p-4">
        <form
          onSubmit={handleChangePassword}
          className="bg-white dark:bg-senai-charcoal border border-neutral-200 dark:border-neutral-700 rounded-xl shadow-2xl w-full max-w-md overflow-hidden"
        >
          <div className="bg-senai-red px-5 py-4 text-white flex items-center justify-between">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4" />
              <h1 className="font-black uppercase tracking-wide text-sm">
                Troca Obrigatória de Senha
              </h1>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-bold bg-white/15 hover:bg-white/25"
            >
              <LogOut className="w-3 h-3" />
              Sair
            </button>
          </div>
          <div className="p-5 space-y-3 text-xs">
            <p className="text-neutral-600 dark:text-neutral-300">
              Olá, <strong>{authUser.nome}</strong>. Para sua segurança, defina uma senha pessoal
              forte antes de acessar o Diário de Classe.
            </p>
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
              Requisitos: mínimo 10 caracteres, com letra maiúscula, minúscula e número ou símbolo.
            </p>
            {pwdError && (
              <div className="p-2.5 rounded bg-red-50 dark:bg-red-950/40 text-senai-red-dark dark:text-red-300 font-semibold">
                {pwdError}
              </div>
            )}
            {pwdSuccess && (
              <div className="p-2.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-semibold">
                {pwdSuccess}
              </div>
            )}
            <div>
              <label className="block font-bold text-neutral-600 dark:text-neutral-300 mb-1">
                Senha Atual
              </label>
              <input
                type="password"
                required
                autoComplete="current-password"
                value={pwdForm.current}
                onChange={(e) => setPwdForm({ ...pwdForm, current: e.target.value })}
                className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-senai-dark px-3 py-2 focus:outline-none focus:ring-2 focus:ring-senai-red"
              />
            </div>
            <div>
              <label className="block font-bold text-neutral-600 dark:text-neutral-300 mb-1">
                Nova Senha (mín. 10 caracteres)
              </label>
              <input
                type="password"
                required
                minLength={10}
                autoComplete="new-password"
                value={pwdForm.next}
                onChange={(e) => setPwdForm({ ...pwdForm, next: e.target.value })}
                className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-senai-dark px-3 py-2 focus:outline-none focus:ring-2 focus:ring-senai-red"
              />
            </div>
            <div>
              <label className="block font-bold text-neutral-600 dark:text-neutral-300 mb-1">
                Confirmar Nova Senha
              </label>
              <input
                type="password"
                required
                minLength={10}
                autoComplete="new-password"
                value={pwdForm.confirm}
                onChange={(e) => setPwdForm({ ...pwdForm, confirm: e.target.value })}
                className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-senai-dark px-3 py-2 focus:outline-none focus:ring-2 focus:ring-senai-red"
              />
            </div>
          </div>
          <div className="px-5 py-3 border-t border-neutral-100 dark:border-neutral-800 flex justify-end">
            <button
              type="submit"
              className="px-4 py-2 rounded-lg text-xs font-extrabold uppercase tracking-wide bg-senai-red hover:bg-senai-red-dark text-white"
            >
              Salvar Nova Senha
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-senai-surface dark:bg-senai-dark flex flex-col transition-colors">
      {/* Faixa Institucional Superior SENAI-SP */}
      <div className="bg-senai-dark text-neutral-300 border-b-2 border-senai-red">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-2 font-semibold tracking-wide uppercase">
            <span className="inline-block w-2 h-2 bg-senai-red rounded-[1px]" />
            <span className="text-white font-bold">SENAI-SP</span>
            <span className="text-neutral-500">|</span>
            <span className="hidden sm:inline text-neutral-300">
              Serviço Nacional de Aprendizagem Industrial · Osvaldo Cruz – SP
            </span>
            <span className="sm:hidden text-neutral-300">Osvaldo Cruz – SP</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {authUser && (
              <span className="text-neutral-200 font-bold">
                Instrutor: <span className="text-white">{authUser.nome}</span>
              </span>
            )}

            <span
              title="Conectado ao servidor Express + PostgreSQL com autenticação JWT"
              className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
            >
              <Server className="w-3 h-3" />
              PostgreSQL
            </span>

            <a
              href={getBackupDownloadUrl()}
              title="Baixar cópia de segurança em JSON"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-white/10 hover:bg-white/20 text-white transition-colors"
            >
              <Download className="w-3 h-3" />
              Backup
            </a>

            {authUser && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setPwdError('');
                    setPwdSuccess('');
                    setShowPwdModal(true);
                  }}
                  title="Alterar sua senha de acesso"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-white/10 hover:bg-white/20 text-white transition-colors"
                >
                  <KeyRound className="w-3 h-3" />
                  Senha
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  title="Encerrar sessão"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-senai-red/85 hover:bg-senai-red text-white transition-colors"
                >
                  <LogOut className="w-3 h-3" />
                  Sair
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setDarkMode((prev) => !prev)}
              aria-label="Alternar tema"
              title={darkMode ? 'Mudar para tema claro' : 'Mudar para tema escuro'}
              className="p-1 rounded bg-white/10 hover:bg-white/20 text-neutral-200 transition-colors"
            >
              {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Cabeçalho Principal SENAI-SP */}
      <header className="bg-white dark:bg-senai-charcoal border-b border-neutral-200 dark:border-neutral-800 sticky top-0 z-30 shadow-sm">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <img
              src="/senai_logo.png"
              alt="Logo SENAI-SP"
              className="h-9 sm:h-10 w-auto rounded-[2px] shadow-sm select-none"
            />
            <div className="h-8 w-px bg-neutral-200 dark:bg-neutral-700 hidden sm:block" />
            <div>
              <h1 className="text-base sm:text-lg font-black uppercase tracking-tight text-neutral-900 dark:text-white leading-none">
                Diário de Classe <span className="text-senai-red">· {ACADEMIC_YEAR}</span>
              </h1>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1 font-medium">
                Técnico em Desenvolvimento de Sistemas · Frequência e Conteúdos
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Seletor de Turma */}
            <div className="inline-flex rounded-lg bg-neutral-100 dark:bg-senai-dark p-1 border border-neutral-200 dark:border-neutral-800">
              {Object.values(TURMAS_2027).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => handleChangeTurma(t.id)}
                  className={`px-3.5 py-1.5 rounded-md text-xs font-extrabold uppercase tracking-wide transition-all ${
                    turmaId === t.id
                      ? 'bg-senai-red text-white shadow-sm'
                      : 'text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white'
                  }`}
                >
                  {t.nome}
                </button>
              ))}
            </div>

            {/* Seletor de Semestre */}
            <select
              value={semestre}
              onChange={(e) => handleChangeSemestre(Number(e.target.value))}
              className="text-xs font-bold rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-senai-dark text-neutral-800 dark:text-neutral-100 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-senai-red"
            >
              <option value={1}>1º Semestre 2027</option>
              <option value={2}>2º Semestre 2027</option>
            </select>
          </div>
        </div>

        {/* Barra de Navegação + Seletor de UC */}
        <div className="border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-senai-dark/70">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 flex flex-col lg:flex-row lg:items-center justify-between gap-2">
            {/* Abas principais com filete vermelho SENAI */}
            <nav className="flex flex-wrap lg:flex-nowrap gap-0.5 -mb-px">
              {[
                { id: 'dashboard', label: 'Carga Horária', icon: BarChart3 },
                { id: 'attendance', label: 'Chamada', icon: ClipboardCheck },
                { id: 'grades', label: 'Notas', icon: Award },
                { id: 'lessons', label: 'Conteúdos', icon: BookOpen },
                { id: 'occurrences', label: 'Ocorrências', icon: FileWarning },
                { id: 'students', label: 'Alunos', icon: Users },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex items-center gap-1 px-2.5 xl:px-3 py-3 text-[11px] xl:text-xs font-extrabold uppercase tracking-wide whitespace-nowrap border-b-[3px] transition-all ${
                      active
                        ? 'border-senai-red text-senai-red bg-white dark:bg-senai-charcoal'
                        : 'border-transparent text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100/70 dark:hover:bg-neutral-800/40'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    {tab.label}
                  </button>
                );
              })}
            </nav>

            {/* Seletor rápido de UC */}
            <div className="flex flex-wrap lg:flex-nowrap items-center gap-1 py-2 shrink-0">
              <span
                title="Unidade Curricular"
                className="text-[10px] font-extrabold text-neutral-400 uppercase tracking-wider mr-0.5 whitespace-nowrap"
              >
                <span className="hidden 2xl:inline">Unidade Curricular:</span>
                <span className="2xl:hidden">UC:</span>
              </span>
              {turmaUcs.map((ucItem) => (
                <button
                  key={ucItem.codigo}
                  type="button"
                  onClick={() => setSelectedUcCode(ucItem.codigo)}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-bold whitespace-nowrap transition-all ${
                    currentUc.codigo === ucItem.codigo
                      ? 'bg-senai-dark dark:bg-senai-red text-white shadow-sm'
                      : 'bg-white dark:bg-senai-charcoal text-neutral-700 dark:text-neutral-300 border border-neutral-200 dark:border-neutral-700 hover:border-senai-red'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full shrink-0 ${ucItem.cor}`} />
                  {ucItem.codigo}
                </button>
              ))}
            </div>
          </div>
        </div>
      </header>

      {/* Conteúdo Principal */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6">
        {apiError && (
          <div className="mb-4 p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-senai-red-dark dark:text-red-300 font-semibold flex items-center justify-between gap-2">
            <span>{apiError}</span>
            <button
              type="button"
              onClick={() => setApiError('')}
              className="p-1 hover:bg-black/5 rounded"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {loading ? (
          <div className="text-center py-20 text-sm font-medium text-neutral-500">
            Carregando diário da turma {turma.nome}...
          </div>
        ) : (
          <>
            {activeTab === 'dashboard' && (
              <DashboardView
                turma={turma}
                semestre={semestre}
                allUcLessons={allUcLessons}
                students={students}
                attendanceMap={attendanceMap}
                selectedUcCode={currentUc.codigo}
                onSelectUcAndTab={handleSelectUcAndTab}
              />
            )}

            {activeTab === 'attendance' && (
              <AttendanceView
                turma={turma}
                uc={currentUc}
                semestre={semestre}
                students={students}
                lessons={currentLessons}
                attendanceMap={attendanceMap}
                gradesMap={gradesBundle.data}
                occurrences={occurrences}
                onSaveAttendanceBatch={handleSaveAttendanceBatch}
                onOpenGradesTab={() => setActiveTab('grades')}
                onQuickOccurrence={handleOpenOccurrenceShortcut}
              />
            )}

            {activeTab === 'grades' && (
              <GradesView
                turma={turma}
                uc={currentUc}
                semestre={semestre}
                students={students}
                lessons={currentLessons}
                attendanceMap={attendanceMap}
                gradesBundle={gradesBundle}
                onCreateAssessment={handleCreateAssessment}
                onUpdateAssessment={handleUpdateAssessment}
                onDeleteAssessment={handleDeleteAssessment}
                onCopyAssessments={handleCopyAssessments}
                onSaveScore={handleSaveAssessmentScore}
                onImportGrades={handleImportGrades}
              />
            )}

            {activeTab === 'lessons' && (
              <LessonPlanView
                turma={turma}
                uc={currentUc}
                semestre={semestre}
                lessons={currentLessons}
                onSaveLesson={handleSaveLesson}
                onImportLessons={handleImportLessons}
              />
            )}

            {activeTab === 'occurrences' && (
              <OccurrencesView
                turma={turma}
                uc={currentUc}
                semestre={semestre}
                students={students}
                occurrences={occurrences}
                initialIntent={occurrenceIntent}
                onClearInitialIntent={() => setOccurrenceIntent(null)}
                onCreateOccurrence={handleCreateOccurrence}
                onUpdateOccurrence={handleUpdateOccurrence}
                onDeleteOccurrence={handleDeleteOccurrence}
              />
            )}

            {activeTab === 'students' && (
              <StudentsView
                turma={turma}
                uc={currentUc}
                students={students}
                lessons={currentLessons}
                attendanceMap={attendanceMap}
                occurrences={occurrences}
                onSaveStudent={handleSaveStudent}
                onRemoveStudent={handleRemoveStudent}
                onImportStudents={handleImportStudents}
                onOpenStudentOccurrences={handleOpenOccurrenceShortcut}
              />
            )}
          </>
        )}
      </main>

      {/* Rodapé Institucional SENAI-SP */}
      <footer className="border-t border-neutral-200 dark:border-neutral-800 bg-white dark:bg-senai-charcoal mt-8">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral-500 dark:text-neutral-400">
          <div className="flex items-center gap-2">
            <span className="font-black text-senai-red">SENAI-SP</span>
            <span>·</span>
            <span>Unidade Osvaldo Cruz – SP · Diário de Classe {ACADEMIC_YEAR}</span>
          </div>
          <span>Express + PostgreSQL · Sessão JWT protegida</span>
        </div>
      </footer>

      {/* Modal de Alteração de Senha */}
      {showPwdModal && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          onClick={() => setShowPwdModal(false)}
        >
          <form
            onSubmit={handleChangePassword}
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-senai-charcoal border border-neutral-200 dark:border-neutral-700 rounded-xl shadow-2xl w-full max-w-sm overflow-hidden"
          >
            <div className="bg-senai-red px-5 py-4 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4" />
                <h3 className="font-black uppercase tracking-wide text-sm">Alterar Senha</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowPwdModal(false)}
                className="p-1 hover:bg-white/10 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                Mínimo 10 caracteres, incluindo maiúscula, minúscula e número ou símbolo.
              </p>
              {pwdError && (
                <div className="p-2.5 rounded bg-red-50 dark:bg-red-950/40 text-senai-red-dark dark:text-red-300 font-semibold">
                  {pwdError}
                </div>
              )}
              {pwdSuccess && (
                <div className="p-2.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-semibold">
                  {pwdSuccess}
                </div>
              )}
              <div>
                <label className="block font-bold text-neutral-600 dark:text-neutral-300 mb-1">
                  Senha Atual
                </label>
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={pwdForm.current}
                  onChange={(e) => setPwdForm({ ...pwdForm, current: e.target.value })}
                  className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-senai-dark px-3 py-2 focus:outline-none focus:ring-2 focus:ring-senai-red"
                />
              </div>
              <div>
                <label className="block font-bold text-neutral-600 dark:text-neutral-300 mb-1">
                  Nova Senha (mín. 10)
                </label>
                <input
                  type="password"
                  required
                  minLength={10}
                  autoComplete="new-password"
                  value={pwdForm.next}
                  onChange={(e) => setPwdForm({ ...pwdForm, next: e.target.value })}
                  className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-senai-dark px-3 py-2 focus:outline-none focus:ring-2 focus:ring-senai-red"
                />
              </div>
              <div>
                <label className="block font-bold text-neutral-600 dark:text-neutral-300 mb-1">
                  Confirmar Nova Senha
                </label>
                <input
                  type="password"
                  required
                  minLength={10}
                  autoComplete="new-password"
                  value={pwdForm.confirm}
                  onChange={(e) => setPwdForm({ ...pwdForm, confirm: e.target.value })}
                  className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-senai-dark px-3 py-2 focus:outline-none focus:ring-2 focus:ring-senai-red"
                />
              </div>
            </div>
            <div className="px-5 py-3 border-t border-neutral-100 dark:border-neutral-800 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowPwdModal(false)}
                className="px-3.5 py-2 rounded-lg text-xs font-bold border border-neutral-200 dark:border-neutral-700"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg text-xs font-extrabold uppercase tracking-wide bg-senai-red hover:bg-senai-red-dark text-white"
              >
                Salvar Senha
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default App;
