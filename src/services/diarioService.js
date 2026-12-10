const API_BASE = import.meta.env.VITE_API_URL || '/api';

let refreshPromise = null;

const tryRefreshSession = async () => {
  if (!refreshPromise) {
    refreshPromise = fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
    })
      .then((res) => res.ok)
      .catch(() => false)
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
};

const apiRequest = async (path, options = {}, { allowRefresh = true } = {}) => {
  const response = await fetch(`${API_BASE}${path}`, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });

  if (
    response.status === 401 &&
    allowRefresh &&
    !path.startsWith('/auth/login') &&
    !path.startsWith('/auth/refresh') &&
    !path.startsWith('/auth/logout')
  ) {
    const refreshed = await tryRefreshSession();
    if (refreshed) {
      return apiRequest(path, options, { allowRefresh: false });
    }
  }

  if (response.status === 401) {
    const errBody = await response.json().catch(() => ({}));
    const err = new Error(errBody.error || 'Autenticação necessária');
    err.code = errBody.code || 'AUTH_REQUIRED';
    err.status = 401;
    throw err;
  }

  if (!response.ok) {
    const errBody = await response.json().catch(() => ({}));
    const err = new Error(errBody.error || `HTTP ${response.status}`);
    err.code = errBody.code;
    err.status = response.status;
    throw err;
  }

  return response.json();
};

// =====================================================================
// AUTENTICAÇÃO DE INSTRUTORES (JWT + REFRESH TOKEN EM COOKIES HTTPONLY)
// =====================================================================
export const checkAuthSession = async () => {
  try {
    const res = await apiRequest('/auth/me');
    return { status: 'authenticated', user: res.user };
  } catch (err) {
    if (err?.code === 'AUTH_REQUIRED' || err?.status === 401) {
      return { status: 'unauthenticated', user: null };
    }
    if (err?.status === 403) {
      return { status: 'forbidden', error: err.message };
    }
    return { status: 'offline', user: null };
  }
};

export const loginInstructor = async (username, password) => {
  const res = await apiRequest(
    '/auth/login',
    {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    },
    { allowRefresh: false },
  );
  return res.user;
};

export const logoutInstructor = async () => {
  try {
    await apiRequest('/auth/logout', { method: 'POST' }, { allowRefresh: false });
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
// ALUNOS
// =====================================================================
export const loadStudents = async (turmaId) => {
  const res = await apiRequest(`/students?turmaId=${encodeURIComponent(turmaId)}`);
  return { data: res.data || [], source: 'server' };
};

export const saveStudent = async (student) => {
  const res = await apiRequest('/students', {
    method: 'PUT',
    body: JSON.stringify(student),
  });
  return res.data || [];
};

export const removeStudent = async (turmaId, studentId) => {
  const res = await apiRequest(
    `/students/${encodeURIComponent(studentId)}?turmaId=${encodeURIComponent(turmaId)}`,
    { method: 'DELETE' },
  );
  return res.data || [];
};

export const importStudentsBatch = async ({ turmaId, students }) => {
  return apiRequest('/students/import', {
    method: 'POST',
    body: JSON.stringify({ turmaId, students }),
  });
};

// =====================================================================
// AULAS / CONTEÚDOS
// =====================================================================
export const loadLessons = async (turmaId, ucCodigo, semestre) => {
  const params = new URLSearchParams({
    turmaId,
    ucCodigo,
    semestre: String(semestre),
  });
  const res = await apiRequest(`/lessons?${params.toString()}`);
  return { data: res.data || [], source: 'server' };
};

export const loadAllTurmaLessons = async (turmaId, semestre) => {
  const params = new URLSearchParams({
    turmaId,
    semestre: String(semestre),
  });
  const res = await apiRequest(`/lessons/turma?${params.toString()}`);
  return res.data || {};
};

export const saveLesson = async (lesson) => {
  const res = await apiRequest('/lessons', {
    method: 'PUT',
    body: JSON.stringify(lesson),
  });
  return res.data || [];
};

export const importLessonsBatch = async ({ turmaId, ucCodigo, semestre, lessons }) => {
  return apiRequest('/lessons/import', {
    method: 'POST',
    body: JSON.stringify({ turmaId, ucCodigo, semestre, lessons }),
  });
};

// =====================================================================
// CHAMADA / FREQUÊNCIA
// =====================================================================
export const loadAttendance = async (turmaId, ucCodigo, semestre) => {
  const params = new URLSearchParams({
    turmaId,
    ucCodigo,
    semestre: String(semestre),
  });
  const res = await apiRequest(`/attendance?${params.toString()}`);
  return res.data || {};
};

export const saveAttendanceBatch = async ({ turmaId, ucCodigo, semestre, entries }) => {
  const res = await apiRequest('/attendance/batch', {
    method: 'POST',
    body: JSON.stringify({ turmaId, ucCodigo, semestre, entries }),
  });
  return res.data || {};
};

// =====================================================================
// NOTAS E AVALIAÇÕES PONDERADAS
// =====================================================================
export const loadGrades = async (turmaId, ucCodigo, semestre) => {
  const params = new URLSearchParams({
    turmaId,
    ucCodigo,
    semestre: String(semestre),
  });
  const res = await apiRequest(`/grades?${params.toString()}`);
  return {
    assessments: res.assessments || [],
    scores: res.scores || {},
    finalGrades: res.finalGrades || {},
    data: res.data || {},
  };
};

export const createAssessment = async (payload) => {
  return apiRequest('/grades/assessments', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
};

export const updateAssessment = async (id, payload) => {
  return apiRequest(`/grades/assessments/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
};

export const deleteAssessment = async ({ id, turmaId, ucCodigo, semestre }) => {
  const params = new URLSearchParams({
    turmaId,
    ucCodigo,
    semestre: String(semestre),
  });
  return apiRequest(`/grades/assessments/${encodeURIComponent(id)}?${params.toString()}`, {
    method: 'DELETE',
  });
};

export const copyAssessments = async (payload) => {
  return apiRequest('/grades/assessments/copy', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
};

export const saveAssessmentScore = async ({ turmaId, ucCodigo, semestre, avaliacaoId, alunoId, nota }) => {
  return apiRequest('/grades/score', {
    method: 'PUT',
    body: JSON.stringify({ turmaId, ucCodigo, semestre, avaliacaoId, alunoId, nota }),
  });
};

export const importGradesBatch = async ({ turmaId, ucCodigo, semestre, entries }) => {
  return apiRequest('/grades/import', {
    method: 'POST',
    body: JSON.stringify({ turmaId, ucCodigo, semestre, entries }),
  });
};

// =====================================================================
// OCORRÊNCIAS (GERAIS DA TURMA E INDIVIDUAIS POR ALUNO)
// =====================================================================
export const loadOccurrences = async (turmaId, semestre) => {
  const params = new URLSearchParams({
    turmaId,
    semestre: String(semestre),
  });
  const res = await apiRequest(`/occurrences?${params.toString()}`);
  return res.data || [];
};

export const createOccurrence = async (payload) => {
  const res = await apiRequest('/occurrences', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.data || [];
};

export const updateOccurrence = async (id, payload) => {
  const res = await apiRequest(`/occurrences/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  return res.data || [];
};

export const deleteOccurrence = async ({ id, turmaId, semestre }) => {
  const params = new URLSearchParams({
    turmaId,
    semestre: String(semestre),
  });
  const res = await apiRequest(`/occurrences/${encodeURIComponent(id)}?${params.toString()}`, {
    method: 'DELETE',
  });
  return res.data || [];
};

// =====================================================================
// NOTIFICAÇÕES DE FALTAS POR E-MAIL
// =====================================================================
export const getNotificationStatus = async () => {
  return apiRequest('/notifications/status');
};

export const previewLessonNotifications = async ({ turmaId, ucCodigo, semestre, aulaId }) => {
  const params = new URLSearchParams({
    turmaId,
    ucCodigo,
    semestre: String(semestre),
    aulaId,
  });
  return apiRequest(`/notifications/preview?${params.toString()}`);
};

export const sendLessonNotifications = async ({ turmaId, ucCodigo, semestre, aulaId, studentIds }) => {
  return apiRequest('/notifications/send', {
    method: 'POST',
    body: JSON.stringify({ turmaId, ucCodigo, semestre, aulaId, studentIds }),
  });
};

export const loadNotificationHistory = async ({ turmaId, ucCodigo, semestre }) => {
  const params = new URLSearchParams({
    turmaId,
    ucCodigo,
    semestre: String(semestre),
  });
  const res = await apiRequest(`/notifications/history?${params.toString()}`);
  return res.data || [];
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
