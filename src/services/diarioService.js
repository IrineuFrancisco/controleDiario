import {
  SEED_STUDENTS,
  getTurmaUcs,
  generateUcLessons2027,
} from '../data/academico2027';

const API_BASE = import.meta.env.VITE_API_URL || '/api';

const LS_KEYS = {
  STUDENTS: 'diario_senai_2027_students_v1',
  LESSONS: 'diario_senai_2027_lessons_v1',
  ATTENDANCE: 'diario_senai_2027_attendance_v1',
  GRADES: 'diario_senai_2027_grades_v1',
};

const apiRequest = async (path, options = {}) => {
  const response = await fetch(`${API_BASE}${path}`, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  if (response.status === 401) {
    const errBody = await response.json().catch(() => ({}));
    const err = new Error(errBody.error || 'Autenticação necessária');
    err.code = 'AUTH_REQUIRED';
    err.status = 401;
    throw err;
  }
  if (!response.ok) {
    const errBody = await response.json().catch(() => ({}));
    const err = new Error(errBody.error || `HTTP ${response.status}`);
    err.status = response.status;
    throw err;
  }
  return response.json();
};

const rethrowIfAuth = (err) => {
  if (err?.code === 'AUTH_REQUIRED' || err?.status === 401 || err?.status === 403) {
    throw err;
  }
};

// =====================================================================
// AUTENTICAÇÃO DE INSTRUTORES
// =====================================================================
export const checkAuthSession = async () => {
  try {
    const res = await apiRequest('/auth/me');
    return { status: 'authenticated', user: res.user };
  } catch (err) {
    if (err?.code === 'AUTH_REQUIRED') {
      return { status: 'unauthenticated', user: null };
    }
    if (err?.status === 403) {
      return { status: 'forbidden', error: err.message };
    }
    return { status: 'offline', user: null };
  }
};

export const loginInstructor = async (username, password) => {
  const res = await apiRequest('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
  return res.user;
};

export const logoutInstructor = async () => {
  try {
    await apiRequest('/auth/logout', { method: 'POST' });
  } catch {
    // ignore
  }
};

export const changeInstructorPassword = async (currentPassword, newPassword) => {
  return apiRequest('/auth/change-password', {
    method: 'POST',
    body: JSON.stringify({ currentPassword, newPassword }),
  });
};

// =====================================================================
// FALLBACK LOCAL (APENAS QUANDO SERVIDOR ESTIVER OFFLINE)
// =====================================================================
const readLocal = (key, fallback) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};

const writeLocal = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore quota errors
  }
};

const ensureLocalLessons = (turmaId, ucCodigo, semestre) => {
  const all = readLocal(LS_KEYS.LESSONS, {});
  const bucketKey = `${turmaId}_${ucCodigo}_${semestre}`;
  if (!all[bucketKey]) {
    const uc = getTurmaUcs(turmaId, semestre).find((u) => u.codigo === ucCodigo);
    if (uc) {
      all[bucketKey] = generateUcLessons2027(turmaId, uc, semestre);
      writeLocal(LS_KEYS.LESSONS, all);
    }
  }
  return all[bucketKey] || [];
};

const ensureLocalStudents = (turmaId) => {
  const all = readLocal(LS_KEYS.STUDENTS, null);
  if (!all) {
    writeLocal(LS_KEYS.STUDENTS, SEED_STUDENTS);
    return SEED_STUDENTS[turmaId] || [];
  }
  return all[turmaId] || [];
};

// =====================================================================
// ALUNOS
// =====================================================================
export const loadStudents = async (turmaId) => {
  try {
    const res = await apiRequest(`/students?turmaId=${encodeURIComponent(turmaId)}`);
    return { data: res.data || [], source: 'server' };
  } catch (err) {
    rethrowIfAuth(err);
    return { data: ensureLocalStudents(turmaId), source: 'local' };
  }
};

export const saveStudent = async (student) => {
  try {
    const res = await apiRequest('/students', {
      method: 'PUT',
      body: JSON.stringify(student),
    });
    return res.data || [];
  } catch (err) {
    rethrowIfAuth(err);
    const all = readLocal(LS_KEYS.STUDENTS, SEED_STUDENTS);
    const list = all[student.turma_id] || [];
    const idx = list.findIndex((s) => s.id === student.id);
    const updatedList =
      idx >= 0
        ? list.map((s) => (s.id === student.id ? student : s))
        : [...list, student].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    all[student.turma_id] = updatedList;
    writeLocal(LS_KEYS.STUDENTS, all);
    return updatedList;
  }
};

export const removeStudent = async (turmaId, studentId) => {
  try {
    const res = await apiRequest(
      `/students/${encodeURIComponent(studentId)}?turmaId=${encodeURIComponent(turmaId)}`,
      { method: 'DELETE' },
    );
    return res.data || [];
  } catch (err) {
    rethrowIfAuth(err);
    const all = readLocal(LS_KEYS.STUDENTS, SEED_STUDENTS);
    const updatedList = (all[turmaId] || []).filter((s) => s.id !== studentId);
    all[turmaId] = updatedList;
    writeLocal(LS_KEYS.STUDENTS, all);
    return updatedList;
  }
};

// =====================================================================
// AULAS / CONTEÚDOS
// =====================================================================
export const loadLessons = async (turmaId, ucCodigo, semestre) => {
  try {
    const params = new URLSearchParams({
      turmaId,
      ucCodigo,
      semestre: String(semestre),
    });
    const res = await apiRequest(`/lessons?${params.toString()}`);
    return { data: res.data || [], source: 'server' };
  } catch (err) {
    rethrowIfAuth(err);
    return { data: ensureLocalLessons(turmaId, ucCodigo, semestre), source: 'local' };
  }
};

export const loadAllTurmaLessons = async (turmaId, semestre) => {
  try {
    const params = new URLSearchParams({
      turmaId,
      semestre: String(semestre),
    });
    const res = await apiRequest(`/lessons/turma?${params.toString()}`);
    return res.data || {};
  } catch (err) {
    rethrowIfAuth(err);
    const ucs = getTurmaUcs(turmaId, semestre);
    const result = {};
    for (const uc of ucs) {
      result[uc.codigo] = ensureLocalLessons(turmaId, uc.codigo, semestre);
    }
    return result;
  }
};

export const saveLesson = async (lesson) => {
  try {
    const res = await apiRequest('/lessons', {
      method: 'PUT',
      body: JSON.stringify(lesson),
    });
    return res.data || [];
  } catch (err) {
    rethrowIfAuth(err);
    const bucketKey = `${lesson.turma_id}_${lesson.uc_codigo}_${lesson.semestre}`;
    const all = readLocal(LS_KEYS.LESSONS, {});
    const list = all[bucketKey] || [];
    const exists = list.some((l) => l.id === lesson.id);
    const updated = exists
      ? list.map((l) => (l.id === lesson.id ? lesson : l))
      : [...list, lesson].sort((a, b) => a.data.localeCompare(b.data));
    all[bucketKey] = updated;
    writeLocal(LS_KEYS.LESSONS, all);
    return updated;
  }
};

// =====================================================================
// CHAMADA / FREQUÊNCIA
// =====================================================================
export const loadAttendance = async (turmaId, ucCodigo, semestre) => {
  try {
    const params = new URLSearchParams({
      turmaId,
      ucCodigo,
      semestre: String(semestre),
    });
    const res = await apiRequest(`/attendance?${params.toString()}`);
    return res.data || {};
  } catch (err) {
    rethrowIfAuth(err);
    const all = readLocal(LS_KEYS.ATTENDANCE, {});
    const bucketKey = `${turmaId}_${ucCodigo}_${semestre}`;
    return all[bucketKey] || {};
  }
};

export const saveAttendanceBatch = async ({ turmaId, ucCodigo, semestre, entries }) => {
  try {
    const res = await apiRequest('/attendance/batch', {
      method: 'POST',
      body: JSON.stringify({ turmaId, ucCodigo, semestre, entries }),
    });
    return res.data || {};
  } catch (err) {
    rethrowIfAuth(err);
    const bucketKey = `${turmaId}_${ucCodigo}_${semestre}`;
    const all = readLocal(LS_KEYS.ATTENDANCE, {});
    const map = { ...(all[bucketKey] || {}) };
    entries.forEach(({ aulaId, alunoId, codigo }) => {
      const id = `${aulaId}__${alunoId}`;
      const clean = String(codigo ?? '').trim().toUpperCase();
      if (!clean) {
        delete map[id];
      } else {
        map[id] = clean;
      }
    });
    all[bucketKey] = map;
    writeLocal(LS_KEYS.ATTENDANCE, all);
    return map;
  }
};

// =====================================================================
// NOTAS
// =====================================================================
export const loadGrades = async (turmaId, ucCodigo, semestre) => {
  try {
    const params = new URLSearchParams({
      turmaId,
      ucCodigo,
      semestre: String(semestre),
    });
    const res = await apiRequest(`/grades?${params.toString()}`);
    return res.data || {};
  } catch (err) {
    rethrowIfAuth(err);
    const all = readLocal(LS_KEYS.GRADES, {});
    const bucketKey = `${turmaId}_${ucCodigo}_${semestre}`;
    return all[bucketKey] || {};
  }
};

export const saveGrade = async ({ turmaId, ucCodigo, semestre, alunoId, nota }) => {
  try {
    const res = await apiRequest('/grades', {
      method: 'PUT',
      body: JSON.stringify({ turmaId, ucCodigo, semestre, alunoId, nota }),
    });
    return res.data || {};
  } catch (err) {
    rethrowIfAuth(err);
    const bucketKey = `${turmaId}_${ucCodigo}_${semestre}`;
    const all = readLocal(LS_KEYS.GRADES, {});
    const map = { ...(all[bucketKey] || {}) };
    const clean = String(nota ?? '').trim();
    if (clean === '') {
      delete map[alunoId];
    } else {
      map[alunoId] = clean;
    }
    all[bucketKey] = map;
    writeLocal(LS_KEYS.GRADES, all);
    return map;
  }
};

export const getBackupDownloadUrl = () => `${API_BASE}/backup`;

// =====================================================================
// EXPORTAÇÃO CSV (COMPATÍVEL COM EXCEL)
// =====================================================================
export const downloadCSV = (filename, headers, rows) => {
  const escape = (val) => {
    const str = String(val ?? '');
    if (str.includes(';') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvContent =
    '\uFEFF' +
    [headers.map(escape).join(';'), ...rows.map((r) => r.map(escape).join(';'))].join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
};
