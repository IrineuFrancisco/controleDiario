import React, { useState, useEffect, useCallback } from 'react';
import {
  BarChart3,
  ClipboardCheck,
  BookOpen,
  Users,
  Server,
  HardDrive,
  Download,
  Sun,
  Moon,
  LogOut,
  KeyRound,
  X,
  ShieldAlert,
} from 'lucide-react';
import { TURMAS_2027, ACADEMIC_YEAR, getTurmaUcs } from './data/academico2027';
import {
  checkAuthSession,
  logoutInstructor,
  changeInstructorPassword,
  loadStudents,
  saveStudent,
  removeStudent,
  loadAllTurmaLessons,
  saveLesson,
  loadAttendance,
  saveAttendanceBatch,
  loadGrades,
  saveGrade,
  getBackupDownloadUrl,
} from './services/diarioService';
import LoginView from './components/LoginView';
import DashboardView from './components/DashboardView';
import AttendanceView from './components/AttendanceView';
import LessonPlanView from './components/LessonPlanView';
import StudentsView from './components/StudentsView';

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
  const [gradesMap, setGradesMap] = useState({});
  const [dataSource, setDataSource] = useState('server');
  const [loading, setLoading] = useState(true);

  const turma = TURMAS_2027[turmaId];
  const turmaUcs = getTurmaUcs(turmaId, semestre);
  const currentUc = turmaUcs.find((u) => u.codigo === selectedUcCode) || turmaUcs[0];
  const currentLessons = allUcLessons[currentUc.codigo] || [];

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    localStorage.setItem('diario_theme', darkMode ? 'dark' : 'light');
  }, [darkMode]);

  // Verifica sessão ao abrir o portal
  useEffect(() => {
    let active = true;
    checkAuthSession().then((res) => {
      if (!active) return;
      setAuthStatus(res.status);
      setAuthUser(res.user || null);
      if (res.status === 'forbidden') {
        setForbiddenMsg(res.error || 'Acesso restrito aos computadores dos instrutores.');
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const handleAuthError = useCallback((err) => {
    if (err?.code === 'AUTH_REQUIRED' || err?.status === 401) {
      setAuthUser(null);
      setAuthStatus('unauthenticated');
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
    if (authStatus !== 'authenticated' && authStatus !== 'offline') return;
    setLoading(true);
    try {
      const [studentsRes, lessonsByUc, attMap, grMap] = await Promise.all([
        loadStudents(turmaId),
        loadAllTurmaLessons(turmaId, semestre),
        loadAttendance(turmaId, currentUc.codigo, semestre),
        loadGrades(turmaId, currentUc.codigo, semestre),
      ]);
      setStudents(studentsRes.data);
      setDataSource(studentsRes.source);
      setAllUcLessons(lessonsByUc);
      setAttendanceMap(attMap);
      setGradesMap(grMap);
    } catch (err) {
      handleAuthError(err);
    } finally {
      setLoading(false);
    }
  }, [authStatus, turmaId, semestre, currentUc.codigo, handleAuthError]);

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
      handleAuthError(err);
    }
  };

  const handleSaveGrade = async (alunoId, nota) => {
    try {
      const updatedMap = await saveGrade({
        turmaId,
        ucCodigo: currentUc.codigo,
        semestre,
        alunoId,
        nota,
      });
      setGradesMap(updatedMap);
    } catch (err) {
      handleAuthError(err);
    }
  };

  const handleSaveLesson = async (lesson) => {
    try {
      const updatedList = await saveLesson(lesson);
      setAllUcLessons((prev) => ({
        ...prev,
        [lesson.uc_codigo]: updatedList,
      }));
    } catch (err) {
      handleAuthError(err);
    }
  };

  const handleSaveStudent = async (student) => {
    try {
      const updated = await saveStudent(student);
      setStudents(updated);
    } catch (err) {
      handleAuthError(err);
    }
  };

  const handleRemoveStudent = async (studentId) => {
    try {
      const updated = await removeStudent(turmaId, studentId);
      setStudents(updated);
    } catch (err) {
      handleAuthError(err);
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
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPwdError('');
    setPwdSuccess('');
    if (pwdForm.next.length < 6) {
      setPwdError('A nova senha deve ter pelo menos 6 caracteres.');
      return;
    }
    if (pwdForm.next !== pwdForm.confirm) {
      setPwdError('A confirmação não confere com a nova senha.');
      return;
    }
    try {
      await changeInstructorPassword(pwdForm.current, pwdForm.next);
      setPwdSuccess('Senha alterada com sucesso!');
      setAuthUser((prev) => (prev ? { ...prev, mustChangePassword: false } : prev));
      setPwdForm({ current: '', next: '', confirm: '' });
      setTimeout(() => {
        setShowPwdModal(false);
        setPwdSuccess('');
      }, 1000);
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
        Verificando acesso ao servidor SENAI-SP...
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

  return (
    <div className="min-h-screen bg-senai-surface dark:bg-senai-dark flex flex-col transition-colors">
      {/* Faixa Institucional Superior SENAI-SP */}
      <div className="bg-senai-dark text-neutral-300 border-b-2 border-senai-red">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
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
              title={
                dataSource === 'server'
                  ? 'Conectado ao servidor local (SQLite em data/diario.db)'
                  : 'Servidor local offline — salvando temporariamente no navegador'
              }
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-bold ${
                dataSource === 'server'
                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                  : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
              }`}
            >
              {dataSource === 'server' ? <Server className="w-3 h-3" /> : <HardDrive className="w-3 h-3" />}
              {dataSource === 'server' ? 'Servidor Local' : 'Offline'}
            </span>

            {dataSource === 'server' && (
              <a
                href={getBackupDownloadUrl()}
                title="Baixar cópia de segurança do banco local (diario.db)"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-white/10 hover:bg-white/20 text-white transition-colors"
              >
                <Download className="w-3 h-3" />
                Backup DB
              </a>
            )}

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

      {/* Alerta para trocar senha padrão no primeiro acesso */}
      {authUser?.mustChangePassword && (
        <div className="bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-900">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200">
            <span>
              <strong>Segurança:</strong> você ainda está usando a senha inicial padrão. Recomendamos alterá-la agora.
            </span>
            <button
              type="button"
              onClick={() => setShowPwdModal(true)}
              className="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px]"
            >
              Alterar senha agora
            </button>
          </div>
        </div>
      )}

      {/* Cabeçalho Principal SENAI-SP */}
      <header className="bg-white dark:bg-senai-charcoal border-b border-neutral-200 dark:border-neutral-800 sticky top-0 z-30 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-4">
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
          <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col md:flex-row md:items-center justify-between gap-2">
            {/* Abas principais com filete vermelho SENAI */}
            <nav className="flex flex-wrap gap-1 -mb-px">
              {[
                { id: 'dashboard', label: 'Carga Horária', icon: BarChart3 },
                { id: 'attendance', label: 'Chamada', icon: ClipboardCheck },
                { id: 'lessons', label: 'Conteúdos', icon: BookOpen },
                { id: 'students', label: 'Alunos', icon: Users },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 px-4 py-3 text-xs font-extrabold uppercase tracking-wide border-b-[3px] transition-all ${
                      active
                        ? 'border-senai-red text-senai-red bg-white dark:bg-senai-charcoal'
                        : 'border-transparent text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100/70 dark:hover:bg-neutral-800/40'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {tab.label}
                  </button>
                );
              })}
            </nav>

            {/* Seletor rápido de UC */}
            <div className="flex flex-wrap items-center gap-1.5 py-2">
              <span className="text-[10px] font-extrabold text-neutral-400 uppercase tracking-wider mr-1">
                Unidade Curricular:
              </span>
              {turmaUcs.map((ucItem) => (
                <button
                  key={ucItem.codigo}
                  type="button"
                  onClick={() => setSelectedUcCode(ucItem.codigo)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-bold transition-all ${
                    currentUc.codigo === ucItem.codigo
                      ? 'bg-senai-dark dark:bg-senai-red text-white shadow-sm'
                      : 'bg-white dark:bg-senai-charcoal text-neutral-700 dark:text-neutral-300 border border-neutral-200 dark:border-neutral-700 hover:border-senai-red'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full ${ucItem.cor}`} />
                  {ucItem.codigo}
                </button>
              ))}
            </div>
          </div>
        </div>
      </header>

      {/* Conteúdo Principal */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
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
                gradesMap={gradesMap}
                onSaveAttendanceBatch={handleSaveAttendanceBatch}
                onSaveGrade={handleSaveGrade}
              />
            )}

            {activeTab === 'lessons' && (
              <LessonPlanView
                turma={turma}
                uc={currentUc}
                semestre={semestre}
                lessons={currentLessons}
                onSaveLesson={handleSaveLesson}
              />
            )}

            {activeTab === 'students' && (
              <StudentsView
                turma={turma}
                uc={currentUc}
                students={students}
                lessons={currentLessons}
                attendanceMap={attendanceMap}
                onSaveStudent={handleSaveStudent}
                onRemoveStudent={handleRemoveStudent}
              />
            )}
          </>
        )}
      </main>

      {/* Rodapé Institucional SENAI-SP */}
      <footer className="border-t border-neutral-200 dark:border-neutral-800 bg-white dark:bg-senai-charcoal mt-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral-500 dark:text-neutral-400">
          <div className="flex items-center gap-2">
            <span className="font-black text-senai-red">SENAI-SP</span>
            <span>·</span>
            <span>Unidade Osvaldo Cruz – SP · Diário de Classe {ACADEMIC_YEAR}</span>
          </div>
          <span>Armazenamento local em servidor interno (SQLite)</span>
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
              <button type="button" onClick={() => setShowPwdModal(false)} className="p-1 hover:bg-white/10 rounded">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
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
                <label className="block font-bold text-neutral-600 dark:text-neutral-300 mb-1">Senha Atual</label>
                <input
                  type="password"
                  required
                  value={pwdForm.current}
                  onChange={(e) => setPwdForm({ ...pwdForm, current: e.target.value })}
                  className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-senai-dark px-3 py-2 focus:outline-none focus:ring-2 focus:ring-senai-red"
                />
              </div>
              <div>
                <label className="block font-bold text-neutral-600 dark:text-neutral-300 mb-1">Nova Senha (mín. 6)</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={pwdForm.next}
                  onChange={(e) => setPwdForm({ ...pwdForm, next: e.target.value })}
                  className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-senai-dark px-3 py-2 focus:outline-none focus:ring-2 focus:ring-senai-red"
                />
              </div>
              <div>
                <label className="block font-bold text-neutral-600 dark:text-neutral-300 mb-1">Confirmar Nova Senha</label>
                <input
                  type="password"
                  required
                  minLength={6}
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
