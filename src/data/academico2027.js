export const ACADEMIC_YEAR = 2027;
export const LESSON_DURATION_HOURS = 0.75; // 45 min por aula
export const TOTAL_WEEKS_PER_SEMESTER = 20;
export const MIN_ATTENDANCE_PCT = 75;
export const MIN_GRADE = 50;

export const PROFESSORES = ['WAGNER', 'IRINEU'];

export const LESSON_STATUSES = [
  'NÃO PLANEJADO',
  'PLANEJADO',
  'MATERIAL OK',
  'CONCLUÍDO',
  'CARGA REDUZIDA',
  'RESERVA',
  'FERIADO',
];

export const STATUS_COLORS = {
  'NÃO PLANEJADO': 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  'PLANEJADO': 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
  'MATERIAL OK': 'bg-cyan-100 text-cyan-800 dark:bg-cyan-900/40 dark:text-cyan-300',
  'CONCLUÍDO': 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
  'CARGA REDUZIDA': 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  'RESERVA': 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300',
  'FERIADO': 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/40 dark:text-yellow-300',
};

export const HOLIDAYS_2027 = {
  // Nacionais
  '2027-01-01': 'Confraternização Universal (Ano Novo)',
  '2027-02-08': 'Carnaval',
  '2027-02-09': 'Carnaval',
  '2027-02-10': 'Quarta-feira de Cinzas (ponto facultativo)',
  '2027-03-26': 'Sexta-feira Santa (Paixão de Cristo)',
  '2027-03-28': 'Páscoa',
  '2027-04-21': 'Tiradentes',
  '2027-05-01': 'Dia do Trabalho',
  '2027-05-27': 'Corpus Christi',
  '2027-09-07': 'Independência do Brasil',
  '2027-10-12': 'Nossa Senhora Aparecida',
  '2027-11-02': 'Finados',
  '2027-11-15': 'Proclamação da República',
  '2027-11-20': 'Consciência Negra',
  '2027-12-25': 'Natal',
  // Estaduais (SP)
  '2027-07-09': 'Revolução Constitucionalista',
  '2027-10-15': 'Dia do Professor',
  // Municipais (Osvaldo Cruz - SP)
  '2027-03-19': 'São José (Padroeiro de Osvaldo Cruz)',
  '2027-06-06': 'Aniversário de Osvaldo Cruz',
};

export const SEMESTERS_2027 = {
  1: {
    id: 1,
    name: '1º Semestre 2027',
    start: new Date(2027, 0, 26), // 26/Jan
    end: new Date(2027, 5, 25),   // 25/Jun
  },
  2: {
    id: 2,
    name: '2º Semestre 2027',
    start: new Date(2027, 6, 22),  // 22/Jul
    end: new Date(2027, 11, 17),   // 17/Dez
  },
};

export const TURMAS_2027 = {
  DEV01: {
    id: 'DEV01',
    nome: 'DEV01',
    diasLabel: 'Quarta e Sexta',
    cor: 'emerald',
    ucsBySemestre: {
      1: [
        {
          codigo: 'LOPAL',
          nome: 'Lógica de Programação e Algoritmos',
          cargaHoraria: 75,
          totalAulas: 100,
          aulasPorDia: { 3: 5 }, // Quarta: 5 aulas
          defaultProfessor: 'WAGNER',
          cor: 'bg-emerald-500',
        },
        {
          codigo: 'ARI',
          nome: 'Arquitetura de Redes com IoT',
          cargaHoraria: 75,
          totalAulas: 100,
          aulasPorDia: { 3: 5 }, // Quarta: 5 aulas
          defaultProfessor: 'IRINEU',
          cor: 'bg-orange-500',
        },
        {
          codigo: 'LER',
          nome: 'Levantamento de Requisitos',
          cargaHoraria: 60,
          totalAulas: 80,
          aulasPorDia: { 5: 4 }, // Sexta: 4 aulas
          defaultProfessor: 'IRINEU',
          cor: 'bg-teal-500',
        },
        {
          codigo: 'SOP',
          nome: 'Sistemas Operacionais',
          cargaHoraria: 90,
          totalAulas: 120,
          aulasPorDia: { 5: 6 }, // Sexta: 6 aulas
          defaultProfessor: 'WAGNER',
          cor: 'bg-cyan-600',
        },
      ],
      2: [
        {
          codigo: 'LIMA',
          nome: 'Linguagem de Marcação',
          cargaHoraria: 75,
          totalAulas: 100,
          aulasPorDia: { 3: 5 }, // Quarta: 5 aulas
          defaultProfessor: 'IRINEU',
          cor: 'bg-amber-500',
        },
        {
          codigo: 'BCD',
          nome: 'Banco de Dados',
          cargaHoraria: 75,
          totalAulas: 100,
          aulasPorDia: { 3: 5 }, // Quarta: 5 aulas
          defaultProfessor: 'WAGNER',
          cor: 'bg-sky-600',
        },
        {
          codigo: 'PBE1',
          nome: 'Programação Back-End 1',
          cargaHoraria: 105,
          totalAulas: 140,
          aulasPorDia: { 5: 7 }, // Sexta: 7 aulas
          defaultProfessor: 'WAGNER',
          cor: 'bg-blue-600',
        },
        {
          codigo: 'PSOF1',
          nome: 'Projetos de Software 1',
          cargaHoraria: 45,
          totalAulas: 60,
          aulasPorDia: { 5: 3 }, // Sexta: 3 aulas
          defaultProfessor: 'IRINEU',
          cor: 'bg-indigo-500',
        },
      ],
    },
  },
  DEV02: {
    id: 'DEV02',
    nome: 'DEV02',
    diasLabel: 'Terça e Quinta',
    cor: 'red',
    ucsBySemestre: {
      1: [
        {
          codigo: 'PBE2',
          nome: 'Programação Back-End 2',
          cargaHoraria: 120,
          totalAulas: 160,
          aulasPorDia: { 2: 5, 4: 3 }, // Terça: 5 aulas, Quinta: 3 aulas
          defaultProfessor: 'WAGNER',
          cor: 'bg-blue-500',
        },
        {
          codigo: 'PEND',
          nome: 'Programação Front-End',
          cargaHoraria: 75,
          totalAulas: 100,
          aulasPorDia: { 2: 5 }, // Terça: 5 aulas
          defaultProfessor: 'IRINEU',
          cor: 'bg-purple-500',
        },
        {
          codigo: 'PPDM',
          nome: 'Programação para Dispositivos Móveis',
          cargaHoraria: 60,
          totalAulas: 80,
          aulasPorDia: { 4: 4 }, // Quinta: 4 aulas
          defaultProfessor: 'WAGNER',
          cor: 'bg-rose-500',
        },
        {
          codigo: 'PSOF2',
          nome: 'Projetos de Software 2',
          cargaHoraria: 45,
          totalAulas: 60,
          aulasPorDia: { 4: 3 }, // Quinta: 3 aulas
          defaultProfessor: 'WAGNER',
          cor: 'bg-indigo-500',
        },
      ],
      2: [
        {
          codigo: 'PEND',
          nome: 'Programação Front-End',
          cargaHoraria: 75,
          totalAulas: 100,
          aulasPorDia: { 2: 5 }, // Terça: 5 aulas
          defaultProfessor: 'IRINEU',
          cor: 'bg-purple-500',
        },
        {
          codigo: 'ITCOI',
          nome: 'Internet das Coisas (IoT)',
          cargaHoraria: 75,
          totalAulas: 100,
          aulasPorDia: { 2: 5 }, // Terça: 5 aulas
          defaultProfessor: 'IRINEU',
          cor: 'bg-orange-500',
        },
        {
          codigo: 'PPDM',
          nome: 'Programação para Dispositivos Móveis',
          cargaHoraria: 60,
          totalAulas: 80,
          aulasPorDia: { 4: 4 }, // Quinta: 4 aulas
          defaultProfessor: 'WAGNER',
          cor: 'bg-rose-500',
        },
        {
          codigo: 'TSOF',
          nome: 'Testes de Software',
          cargaHoraria: 45,
          totalAulas: 60,
          aulasPorDia: { 4: 3 }, // Quinta: 3 aulas
          defaultProfessor: 'WAGNER',
          cor: 'bg-teal-600',
        },
        {
          codigo: 'PSOF3',
          nome: 'Projetos de Software 3',
          cargaHoraria: 45,
          totalAulas: 60,
          aulasPorDia: { 4: 3 }, // Quinta: 3 aulas
          defaultProfessor: 'WAGNER',
          cor: 'bg-indigo-500',
        },
      ],
    },
  },
};

export const getTurmaUcs = (turmaId, semestre = 1) =>
  TURMAS_2027[turmaId]?.ucsBySemestre?.[semestre] ||
  TURMAS_2027[turmaId]?.ucsBySemestre?.[1] ||
  [];

export const formatDateKey = (year, month, day) =>
  `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

export const formatDateBR = (dateStr) => {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-');
  return `${d}/${m}/${y}`;
};

export const formatShortDateBR = (dateStr) => {
  if (!dateStr) return '';
  const [, m, d] = dateStr.split('-');
  return `${d}/${m}`;
};

export const getWeekdayShort = (dateStr) => {
  const [y, m, d] = dateStr.split('-').map(Number);
  const names = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  return names[new Date(y, m - 1, d).getDay()];
};

/**
 * Gera automaticamente os dias letivos (até 20 semanas) para uma UC e semestre em 2027,
 * incluindo marcação automática dos feriados de Osvaldo Cruz - SP.
 */
export const generateUcLessons2027 = (turmaId, uc, semesterId = 1) => {
  const semester = SEMESTERS_2027[semesterId] || SEMESTERS_2027[1];
  const daysPerWeek = Object.keys(uc.aulasPorDia).length;
  const maxClassDays = TOTAL_WEEKS_PER_SEMESTER * daysPerWeek;

  const lessons = [];
  let classDayCount = 0;
  const current = new Date(semester.start);

  while (current <= semester.end) {
    const dow = current.getDay();
    const plannedCount = uc.aulasPorDia[dow];

    if (plannedCount) {
      const dateStr = formatDateKey(current.getFullYear(), current.getMonth(), current.getDate());
      const holidayName = HOLIDAYS_2027[dateStr];

      if (holidayName) {
        lessons.push({
          id: `${turmaId}_${uc.codigo}_${semesterId}_${dateStr}`,
          turma_id: turmaId,
          uc_codigo: uc.codigo,
          semestre: semesterId,
          data: dateStr,
          semana: null,
          qtd_aulas: 0,
          professor: uc.defaultProfessor,
          status: 'FERIADO',
          aula_teorica: `FERIADO — ${holidayName}`,
          aula_pratica: '',
          avaliacao: '',
          capacidades: '',
          recursos: '',
        });
      } else if (classDayCount < maxClassDays) {
        classDayCount++;
        const semana = Math.ceil(classDayCount / daysPerWeek);
        lessons.push({
          id: `${turmaId}_${uc.codigo}_${semesterId}_${dateStr}`,
          turma_id: turmaId,
          uc_codigo: uc.codigo,
          semestre: semesterId,
          data: dateStr,
          semana,
          qtd_aulas: plannedCount,
          professor: uc.defaultProfessor,
          status: 'NÃO PLANEJADO',
          aula_teorica: '',
          aula_pratica: '',
          avaliacao: '',
          capacidades: '',
          recursos: 'Projetor; Notebooks; Quadro branco',
        });
      }
    }

    current.setDate(current.getDate() + 1);
  }

  return lessons;
};

/**
 * Calcula estatísticas de frequência de um aluno conforme a regra das planilhas SENAI:
 * - 'P': presença integral (qtd_aulas presenças, 0 faltas)
 * - 'F': falta integral (0 presenças, qtd_aulas faltas)
 * - 'A': atestado (conta em atestados e não gera falta)
 * - 'R': reposição (presença integral)
 * - número '1'..'9': falta parcial (N faltas, qtd_aulas - N presenças)
 */
export const calculateStudentAttendance = (studentId, lessons, attendanceMap, totalObjectiveAulas) => {
  let qtdPresencas = 0;
  let qtdFaltas = 0;
  let qtdAtestados = 0;
  let aulasLancadas = 0;

  lessons.forEach((lesson) => {
    if (!lesson.qtd_aulas || lesson.status === 'FERIADO') return;
    const key = `${lesson.id}__${studentId}`;
    const code = attendanceMap[key];
    if (!code) return;

    const aulasDia = Number(lesson.qtd_aulas) || 0;
    const upper = String(code).trim().toUpperCase();

    if (upper === 'P' || upper === 'R') {
      aulasLancadas += aulasDia;
      qtdPresencas += aulasDia;
    } else if (upper === 'F') {
      aulasLancadas += aulasDia;
      qtdFaltas += aulasDia;
    } else if (upper === 'A') {
      aulasLancadas += aulasDia;
      qtdPresencas += aulasDia;
      qtdAtestados += 1;
    } else if (/^\d+$/.test(upper)) {
      const faltasParciais = Math.min(aulasDia, Number(upper));
      aulasLancadas += aulasDia;
      qtdFaltas += faltasParciais;
      qtdPresencas += Math.max(0, aulasDia - faltasParciais);
    }
  });

  const objetivo = totalObjectiveAulas || 100;
  const pctPrevisto = Math.max(0, ((objetivo - qtdFaltas) / objetivo) * 100);
  const pctRealizado = aulasLancadas > 0 ? (qtdPresencas / aulasLancadas) * 100 : 100;
  const maxFaltasPermitidas = Math.floor(objetivo * 0.25);

  let situacao = 'REGULAR';
  if (qtdFaltas > maxFaltasPermitidas) {
    situacao = 'REPROVADO FALTA';
  } else if (pctPrevisto < 80 || (aulasLancadas > 0 && pctRealizado < MIN_ATTENDANCE_PCT)) {
    situacao = 'ALERTA FALTA';
  } else if (aulasLancadas > 0) {
    situacao = 'APROVADO';
  }

  return {
    qtdPresencas,
    qtdFaltas,
    qtdAtestados,
    aulasLancadas,
    pctPrevisto,
    pctRealizado,
    maxFaltasPermitidas,
    situacao,
  };
};

// Lista inicial de alunos 2027:
// - DEV01: nova turma ingressante 2027 (32 alunos)
// - DEV02: alunos promovidos da antiga DEV01 (30 alunos)
export const SEED_STUDENTS = {
  DEV01: [
    { id: 'dev01_2701', turma_id: 'DEV01', matricula: '', nome: 'Ana Clara Ferreira de Matos', email: '', notebook: '', patrimonio: '' },
    { id: 'dev01_2702', turma_id: 'DEV01', matricula: '', nome: 'Ana Julia Lopes', email: '', notebook: '', patrimonio: '' },
    { id: 'dev01_2703', turma_id: 'DEV01', matricula: '', nome: 'Ana Julia Pamplona Cardoso da Silva', email: '', notebook: '', patrimonio: '' },
    { id: 'dev01_2704', turma_id: 'DEV01', matricula: '', nome: 'Ana Laura Alves da Silva', email: '', notebook: '', patrimonio: '' },
    { id: 'dev01_2705', turma_id: 'DEV01', matricula: '', nome: 'Arthur Nunes da Silva', email: '', notebook: '', patrimonio: '' },
    { id: 'dev01_2706', turma_id: 'DEV01', matricula: '', nome: 'David Lucas Sales Lima da Silva', email: '', notebook: '', patrimonio: '' },
    { id: 'dev01_2707', turma_id: 'DEV01', matricula: '', nome: 'Emanuelli da Silva Rosendo', email: '', notebook: '', patrimonio: '' },
    { id: 'dev01_2708', turma_id: 'DEV01', matricula: '', nome: 'Enzzo Yuta Santos Koshiba', email: '', notebook: '', patrimonio: '' },
    { id: 'dev01_2709', turma_id: 'DEV01', matricula: '', nome: 'Felipe Ferreira Nunes', email: '', notebook: '', patrimonio: '' },
    { id: 'dev01_2710', turma_id: 'DEV01', matricula: '', nome: 'Frederico Olavo Santos e Silva', email: '', notebook: '', patrimonio: '' },
    { id: 'dev01_2711', turma_id: 'DEV01', matricula: '', nome: 'Gabriel de Araujo Correa', email: '', notebook: '', patrimonio: '' },
    { id: 'dev01_2712', turma_id: 'DEV01', matricula: '', nome: 'Gabriel Queiros Maciel', email: '', notebook: '', patrimonio: '' },
    { id: 'dev01_2713', turma_id: 'DEV01', matricula: '', nome: 'Gabriela Mendes Amaro', email: '', notebook: '', patrimonio: '' },
    { id: 'dev01_2714', turma_id: 'DEV01', matricula: '', nome: 'Heloisa Tavares da Silva', email: '', notebook: '', patrimonio: '' },
    { id: 'dev01_2715', turma_id: 'DEV01', matricula: '', nome: 'Kaua da Silva Melo', email: '', notebook: '', patrimonio: '' },
    { id: 'dev01_2716', turma_id: 'DEV01', matricula: '', nome: 'Lara Caires Feliciano', email: '', notebook: '', patrimonio: '' },
    { id: 'dev01_2717', turma_id: 'DEV01', matricula: '', nome: 'Manuela Nero da Silva', email: '', notebook: '', patrimonio: '' },
    { id: 'dev01_2718', turma_id: 'DEV01', matricula: '', nome: 'Mateus Guerino Costa Silva', email: '', notebook: '', patrimonio: '' },
    { id: 'dev01_2719', turma_id: 'DEV01', matricula: '', nome: 'Matheus Henrique Machado Rocha', email: '', notebook: '', patrimonio: '' },
    { id: 'dev01_2720', turma_id: 'DEV01', matricula: '', nome: 'Miguel dos Santos Cardoso', email: '', notebook: '', patrimonio: '' },
    { id: 'dev01_2721', turma_id: 'DEV01', matricula: '', nome: 'Miguel Guerra Silva', email: '', notebook: '', patrimonio: '' },
    { id: 'dev01_2722', turma_id: 'DEV01', matricula: '', nome: 'Nicolas de Araujo Corrêa', email: '', notebook: '', patrimonio: '' },
    { id: 'dev01_2723', turma_id: 'DEV01', matricula: '', nome: 'Otavio Antonio Lavorato', email: '', notebook: '', patrimonio: '' },
    { id: 'dev01_2724', turma_id: 'DEV01', matricula: '', nome: 'Pedro Henrique de Oliveira Souza', email: '', notebook: '', patrimonio: '' },
    { id: 'dev01_2725', turma_id: 'DEV01', matricula: '', nome: 'Pedro Miguel Bussoni', email: '', notebook: '', patrimonio: '' },
    { id: 'dev01_2726', turma_id: 'DEV01', matricula: '', nome: 'Rafaela Bonilha Godoy', email: '', notebook: '', patrimonio: '' },
    { id: 'dev01_2727', turma_id: 'DEV01', matricula: '', nome: 'Samira Estevam Pedroso', email: '', notebook: '', patrimonio: '' },
    { id: 'dev01_2728', turma_id: 'DEV01', matricula: '', nome: 'Sofia Teixeira Nunes', email: '', notebook: '', patrimonio: '' },
    { id: 'dev01_2729', turma_id: 'DEV01', matricula: '', nome: 'Sthefany Marchan Mendes', email: '', notebook: '', patrimonio: '' },
    { id: 'dev01_2730', turma_id: 'DEV01', matricula: '', nome: 'Taciane dos Santos Oliveira', email: '', notebook: '', patrimonio: '' },
    { id: 'dev01_2731', turma_id: 'DEV01', matricula: '', nome: 'Tairine Oliveira Pedroso', email: '', notebook: '', patrimonio: '' },
    { id: 'dev01_2732', turma_id: 'DEV01', matricula: '', nome: 'Victor Hugo Brunharo Araujo', email: '', notebook: '', patrimonio: '' },
  ],
  DEV02: [
    { id: 'dev02_26170605', turma_id: 'DEV02', matricula: '26170605', nome: 'Ana Beatriz Zancanaro Fumes', email: 'ana.fumes@edu.senai.br', notebook: '1', patrimonio: '1493634' },
    { id: 'dev02_26170789', turma_id: 'DEV02', matricula: '26170789', nome: 'Ana Julia de Lima Paiva', email: 'ana.j.paiva@edu.senai.br', notebook: '2', patrimonio: '1493635' },
    { id: 'dev02_26170643', turma_id: 'DEV02', matricula: '26170643', nome: 'Ana Júlia Ledier Del Passo', email: 'ana.passo@edu.senai.br', notebook: '3', patrimonio: '1493636' },
    { id: 'dev02_26170941', turma_id: 'DEV02', matricula: '26170941', nome: 'Ana Laura Aparecida Miranda Cardoso', email: 'ana.l.cardoso@edu.senai.br', notebook: '4', patrimonio: '1493637' },
    { id: 'dev02_26170537', turma_id: 'DEV02', matricula: '26170537', nome: 'Ana Vitoria Napoli Sigole', email: 'ana.sigole@edu.senai.br', notebook: '5', patrimonio: '1493638' },
    { id: 'dev02_26170803', turma_id: 'DEV02', matricula: '26170803', nome: 'Cauã Gabriel Oliveira da Silva', email: 'caua.g.silva@edu.senai.br', notebook: '6', patrimonio: '1493639' },
    { id: 'dev02_26171345', turma_id: 'DEV02', matricula: '26171345', nome: 'Danielly Monize Sanches de Souza', email: 'danielly.m.souza@edu.senai.br', notebook: '7', patrimonio: '1493640' },
    { id: 'dev02_26171020', turma_id: 'DEV02', matricula: '26171020', nome: 'Emanuelli Victoria Mazaro de Souza', email: 'emanuelli.souza@edu.senai.br', notebook: '8', patrimonio: '1493641' },
    { id: 'dev02_26170512', turma_id: 'DEV02', matricula: '26170512', nome: 'Gabriel Nunes Lopes', email: 'gabriel.n.lopes@edu.senai.br', notebook: '9', patrimonio: '1493642' },
    { id: 'dev02_26170659', turma_id: 'DEV02', matricula: '26170659', nome: 'Guilherme de Souza Barbosa', email: 'guilherme.s.barbosa6@edu.senai.br', notebook: '10', patrimonio: '1493643' },
    { id: 'dev02_26170718', turma_id: 'DEV02', matricula: '26170718', nome: 'Guilherme Tomaz Camara', email: 'guilherme.camara@edu.senai.br', notebook: '11', patrimonio: '1493644' },
    { id: 'dev02_26170704', turma_id: 'DEV02', matricula: '26170704', nome: 'Heloisa Gigliott Soroca', email: 'heloisa.soroca@edu.senai.br', notebook: '12', patrimonio: '1493645' },
    { id: 'dev02_26170955', turma_id: 'DEV02', matricula: '26170955', nome: 'Igor Del Passo Oliveira', email: 'igor.d.oliveira@edu.senai.br', notebook: '13', patrimonio: '1493646' },
    { id: 'dev02_26170720', turma_id: 'DEV02', matricula: '26170720', nome: 'Isabela Ferreira da Silva', email: 'isabela.f.silva@edu.senai.br', notebook: '14', patrimonio: '1493647' },
    { id: 'dev02_26172054', turma_id: 'DEV02', matricula: '26172054', nome: 'Isadora Costa Campanari', email: 'isadora.campanari@edu.senai.br', notebook: '17', patrimonio: '1493650' },
    { id: 'dev02_26170691', turma_id: 'DEV02', matricula: '26170691', nome: 'João Lucas de Abreu', email: 'j.abreu@edu.senai.br', notebook: '15', patrimonio: '1493648' },
    { id: 'dev02_26170978', turma_id: 'DEV02', matricula: '26170978', nome: 'Lara Caroliny Cardoso Piva', email: 'lara.piva@edu.senai.br', notebook: '16', patrimonio: '1493649' },
    { id: 'dev02_26170689', turma_id: 'DEV02', matricula: '26170689', nome: 'Laura Nunes Semensato', email: 'laura.semensato@edu.senai.br', notebook: '18', patrimonio: '1493651' },
    { id: 'dev02_26170984', turma_id: 'DEV02', matricula: '26170984', nome: 'Leonardo Correia Damasceno', email: 'leonardo.c.damasceno@edu.senai.br', notebook: '19', patrimonio: '1493652' },
    { id: 'dev02_26170846', turma_id: 'DEV02', matricula: '26170846', nome: 'Luis Miguel Pereira da Silva', email: 'luis.m.silva8@edu.senai.br', notebook: '21', patrimonio: '1493654' },
    { id: 'dev02_26170850', turma_id: 'DEV02', matricula: '26170850', nome: 'Maria Eduarda da Silva Mendes', email: 'maria.e.mendes7@edu.senai.br', notebook: '23', patrimonio: '1493656' },
    { id: 'dev02_26171062', turma_id: 'DEV02', matricula: '26171062', nome: 'Maria Eduarda Pereira dos Santos', email: 'maria.e.santos54@edu.senai.br', notebook: '24', patrimonio: '1493657' },
    { id: 'dev02_26170818', turma_id: 'DEV02', matricula: '26170818', nome: 'Rafael Luiz Soares Ruiz', email: 'rafael.ruiz@edu.senai.br', notebook: '27', patrimonio: '1493660' },
    { id: 'dev02_26171477', turma_id: 'DEV02', matricula: '26171477', nome: 'Rafaelly Fernanda Henrique Lopes', email: 'rafaelly.lopes@edu.senai.br', notebook: '28', patrimonio: '1493661' },
    { id: 'dev02_26171012', turma_id: 'DEV02', matricula: '26171012', nome: 'Sophia Basaglia Carneiro', email: 'sophia.carneiro@edu.senai.br', notebook: '29', patrimonio: '1493662' },
    { id: 'dev02_26171123', turma_id: 'DEV02', matricula: '26171123', nome: 'Victor dos Santos Gonçalves da Silva', email: 'victor.d.silva@edu.senai.br', notebook: '30', patrimonio: '1493663' },
    { id: 'dev02_26171014', turma_id: 'DEV02', matricula: '26171014', nome: 'Victor Hugo Gonçalves Vichi', email: 'victor.vichi@edu.senai.br', notebook: '31', patrimonio: '1493664' },
    { id: 'dev02_26170814', turma_id: 'DEV02', matricula: '26170814', nome: 'Vítor Hugo dos Santos Campos', email: 'vitor.h.campos6@edu.senai.br', notebook: '33', patrimonio: '1493666' },
    { id: 'dev02_26170782', turma_id: 'DEV02', matricula: '26170782', nome: 'Yago Henrique Sanches Rodrigues', email: 'yago.r@edu.senai.br', notebook: '34', patrimonio: '1493667' },
    { id: 'dev02_26170826', turma_id: 'DEV02', matricula: '26170826', nome: 'Yohane Crepaldi Moreno', email: 'yohane.moreno@edu.senai.br', notebook: '35', patrimonio: '1493668' },
  ],
};
