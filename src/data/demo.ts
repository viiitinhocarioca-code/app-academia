// Dados demonstrativos isolados para a Fase 01 (Protótipos Visuais)
// Não dependem de chamadas reais de API nem misturam estados de produção.

export interface DemoExercise {
  id: string;
  slug: string;
  namePt: string;
  nameEn: string;
  muscleGroup: string;
  equipment: string;
  difficulty: "Iniciante" | "Intermediário" | "Avançado";
  mediaStatus: "READY" | "PENDING_AI" | "REVIEW";
  instructions: string;
  tips: string;
  primaryMuscles: string[];
  secondaryMuscles: string[];
}

export interface DemoWorkoutExercise {
  id: string;
  exerciseId: string;
  sets: number;
  repsRange: string;
  targetLoadKg: number;
  restSeconds: number;
  rpeTarget: number;
  notes?: string;
}

export interface DemoWorkoutDay {
  id: string;
  label: string;
  title: string;
  subtitle: string;
  estimatedMinutes: number;
  lastDoneLabel: string;
  muscles: string[];
  exercises: DemoWorkoutExercise[];
}

export interface DemoWorkoutSession {
  id: string;
  dayId: string;
  dayLabel: string;
  dayTitle: string;
  dateLabel: string;
  durationMinutes: number;
  totalVolumeKg: number;
  completedSets: number;
  rpe: number;
  mood: string;
  highlight: string;
  exercises: Array<{
    namePt: string;
    muscleGroup: string;
    sets: Array<{ setNumber: number; reps: number; loadKg: number }>;
  }>;
}

export interface DemoStudent {
  id: string;
  name: string;
  email: string;
  goal: string;
  status: "Ativo" | "Atenção" | "Pendente";
  activePlan: string;
  adherencePercent: number;
  lastWorkoutLabel: string;
  alertMessage?: string;
}

export const DEMO_STUDENT = {
  id: "demo-student-1",
  name: "Lucas Ferreira",
  firstName: "Lucas",
  email: "aluno1@academia.dev",
  goal: "Hipertrofia e progressão de força",
  heightCm: 178,
  weightKg: 79.4,
  weeklyGoal: 4,
  weeklyDone: 3,
  streakDays: 12,
  trainer: {
    name: "Rafael Mendes",
    cref: "CREF 014892-G/SP",
    brandName: "RM Performance",
  },
};

export const DEMO_EXERCISES: DemoExercise[] = [
  {
    id: "ex-supino-reto",
    slug: "supino-reto-barra",
    namePt: "Supino Reto com Barra",
    nameEn: "Barbell Bench Press",
    muscleGroup: "Peito",
    equipment: "Barra Livre",
    difficulty: "Intermediário",
    mediaStatus: "READY",
    instructions:
      "Apoie escápulas e glúteos no banco, desça a barra controlada até o meio do peito e empurre de forma explosiva.",
    tips: "Cotovelos em ângulo de 45° para proteger a articulação do ombro.",
    primaryMuscles: ["Peitoral Maior"],
    secondaryMuscles: ["Tríceps Braquial", "Deltóide Anterior"],
  },
  {
    id: "ex-supino-inclinado",
    slug: "supino-inclinado-halteres",
    namePt: "Supino Inclinado com Halteres",
    nameEn: "Incline Dumbbell Bench Press",
    muscleGroup: "Peito",
    equipment: "Halteres",
    difficulty: "Intermediário",
    mediaStatus: "READY",
    instructions:
      "Banco inclinado a 30°. Desça os halteres alinhados ao peitoral superior mantendo controle excêntrico de 2 segundos.",
    tips: "Mantenha os pés firmes no chão durante toda a série.",
    primaryMuscles: ["Peitoral Clavicular"],
    secondaryMuscles: ["Deltóide Anterior", "Tríceps"],
  },
  {
    id: "ex-crucifixo-polia",
    slug: "crucifixo-polia-cruzada",
    namePt: "Crucifixo na Polia Cruzada",
    nameEn: "Cable Crossover Fly",
    muscleGroup: "Peito",
    equipment: "Polia / Cabo",
    difficulty: "Iniciante",
    mediaStatus: "PENDING_AI",
    instructions:
      "Com leve inclinação à frente e cotovelos semiflexionados, aproxime os punhos na linha do centro do peito.",
    tips: "Evite balançar o tronco para gerar impulso.",
    primaryMuscles: ["Peitoral Maior"],
    secondaryMuscles: ["Deltóide Anterior"],
  },
  {
    id: "ex-triceps-corda",
    slug: "triceps-corda-polia",
    namePt: "Tríceps Corda na Polia",
    nameEn: "Cable Triceps Rope Pushdown",
    muscleGroup: "Tríceps",
    equipment: "Polia / Cabo",
    difficulty: "Iniciante",
    mediaStatus: "READY",
    instructions:
      "Cotovelos estabilizados ao lado das costelas. Estenda o cotovelo abrindo as pontas da corda no final do movimento.",
    tips: "Segure 1 segundo na contração máxima.",
    primaryMuscles: ["Tríceps Braquial"],
    secondaryMuscles: ["Antebraço"],
  },
  {
    id: "ex-puxada-aberta",
    slug: "puxada-frontal-aberta",
    namePt: "Puxada Frontal Aberta",
    nameEn: "Wide-Grip Lat Pulldown",
    muscleGroup: "Costas",
    equipment: "Polia / Cabo",
    difficulty: "Iniciante",
    mediaStatus: "READY",
    instructions:
      "Inicie deprimindo as escápulas e traga a barra em direção ao peitoral superior apontando os cotovelos para baixo.",
    tips: "Não puxe atrás da nuca.",
    primaryMuscles: ["Latíssimo do Dorso"],
    secondaryMuscles: ["Bíceps", "Romboides"],
  },
  {
    id: "ex-remada-curvada",
    slug: "remada-curvada-barra",
    namePt: "Remada Curvada com Barra",
    nameEn: "Bent-Over Barbell Row",
    muscleGroup: "Costas",
    equipment: "Barra Livre",
    difficulty: "Avançado",
    mediaStatus: "PENDING_AI",
    instructions:
      "Incline o tronco com coluna neutra e puxe a barra em direção à linha do umbigo fechando bem as escápulas.",
    tips: "Abdômen travado para proteger a lombar.",
    primaryMuscles: ["Dorsal", "Trapézio Médio"],
    secondaryMuscles: ["Bíceps", "Eretores da Espinha"],
  },
  {
    id: "ex-remada-baixa",
    slug: "remada-baixa-triangulo",
    namePt: "Remada Baixa com Triângulo",
    nameEn: "Seated Cable Row",
    muscleGroup: "Costas",
    equipment: "Polia / Cabo",
    difficulty: "Iniciante",
    mediaStatus: "PENDING_AI",
    instructions:
      "Sentado com peito aberto, puxe o triângulo até o abdômen sem arredondar os ombros para frente no retorno.",
    tips: "Pense em empurrar os cotovelos para trás.",
    primaryMuscles: ["Dorsal", "Romboides"],
    secondaryMuscles: ["Bíceps"],
  },
  {
    id: "ex-rosca-direta",
    slug: "rosca-direta-barra",
    namePt: "Rosca Direta com Barra",
    nameEn: "Barbell Bicep Curl",
    muscleGroup: "Bíceps",
    equipment: "Barra Livre",
    difficulty: "Iniciante",
    mediaStatus: "READY",
    instructions:
      "Cotovelos próximos ao tronco, eleve a barra controlando o retorno sem usar impulso lombar.",
    tips: "Mantenha os punhos firmes e alinhados.",
    primaryMuscles: ["Bíceps Braquial"],
    secondaryMuscles: ["Braquiorradial"],
  },
  {
    id: "ex-agachamento",
    slug: "agachamento-livre-barra",
    namePt: "Agachamento Livre com Barra",
    nameEn: "Barbell Back Squat",
    muscleGroup: "Quadríceps",
    equipment: "Barra Livre",
    difficulty: "Avançado",
    mediaStatus: "READY",
    instructions:
      "Apoie a barra no trapézio, mantenha o peito alto e desça controlando até que o quadril atinja a linha dos joelhos.",
    tips: "Pressione o chão com todo o pé ao subir.",
    primaryMuscles: ["Quadríceps", "Glúteo Máximo"],
    secondaryMuscles: ["Core", "Adutores"],
  },
  {
    id: "ex-leg-press",
    slug: "leg-press-45",
    namePt: "Leg Press 45°",
    nameEn: "45-Degree Leg Press",
    muscleGroup: "Quadríceps",
    equipment: "Máquina Articulada",
    difficulty: "Iniciante",
    mediaStatus: "PENDING_AI",
    instructions:
      "Desça a plataforma até 90° de flexão sem tirar o sacro do banco e empurre sem travar os joelhos no topo.",
    tips: "Joelhos sempre alinhados com a ponta dos pés.",
    primaryMuscles: ["Quadríceps"],
    secondaryMuscles: ["Glúteos"],
  },
  {
    id: "ex-mesa-flexora",
    slug: "mesa-flexora",
    namePt: "Mesa Flexora",
    nameEn: "Lying Leg Curl",
    muscleGroup: "Posteriores de Coxa",
    equipment: "Máquina Articulada",
    difficulty: "Iniciante",
    mediaStatus: "PENDING_AI",
    instructions:
      "Mantenha o quadril pressionado contra o banco enquanto flexiona os joelhos até próximo aos glúteos.",
    tips: "Retorne devagar para maximizar o estímulo.",
    primaryMuscles: ["Isquiotibiais"],
    secondaryMuscles: ["Panturrilha"],
  },
  {
    id: "ex-desenvolvimento",
    slug: "desenvolvimento-halteres",
    namePt: "Desenvolvimento com Halteres",
    nameEn: "Seated Dumbbell Shoulder Press",
    muscleGroup: "Ombros",
    equipment: "Halteres",
    difficulty: "Intermediário",
    mediaStatus: "READY",
    instructions:
      "Sentado com apoio lombar firme, empurre os halteres verticalmente acima da cabeça sem bater no topo.",
    tips: "Cotovelos ligeiramente à frente da linha do tronco.",
    primaryMuscles: ["Deltóide Anterior e Lateral"],
    secondaryMuscles: ["Tríceps", "Trapézio"],
  },
];

export const DEMO_WORKOUT_DAYS: DemoWorkoutDay[] = [
  {
    id: "treino-a",
    label: "Treino A",
    title: "Peito, Ombro e Tríceps",
    subtitle: "Foco em força no supino + volume controlado de empurrar",
    estimatedMinutes: 50,
    lastDoneLabel: "Há 4 dias",
    muscles: ["Peito", "Tríceps", "Ombro Anterior"],
    exercises: [
      {
        id: "we-1",
        exerciseId: "ex-supino-reto",
        sets: 4,
        repsRange: "8-10",
        targetLoadKg: 72.5,
        restSeconds: 90,
        rpeTarget: 8,
        notes: "Pausa breve tocando o peito sem quicar a barra.",
      },
      {
        id: "we-2",
        exerciseId: "ex-supino-inclinado",
        sets: 3,
        repsRange: "10-12",
        targetLoadKg: 26,
        restSeconds: 75,
        rpeTarget: 8,
      },
      {
        id: "we-3",
        exerciseId: "ex-crucifixo-polia",
        sets: 3,
        repsRange: "12-15",
        targetLoadKg: 15,
        restSeconds: 60,
        rpeTarget: 8.5,
      },
      {
        id: "we-4",
        exerciseId: "ex-triceps-corda",
        sets: 3,
        repsRange: "12-15",
        targetLoadKg: 25,
        restSeconds: 60,
        rpeTarget: 9,
      },
    ],
  },
  {
    id: "treino-b",
    label: "Treino B",
    title: "Costas e Bíceps",
    subtitle: "Puxadas verticais, remadas pesadas e isolamento de bíceps",
    estimatedMinutes: 48,
    lastDoneLabel: "Há 2 dias",
    muscles: ["Costas", "Bíceps"],
    exercises: [
      {
        id: "we-5",
        exerciseId: "ex-puxada-aberta",
        sets: 4,
        repsRange: "8-12",
        targetLoadKg: 55,
        restSeconds: 90,
        rpeTarget: 8,
      },
      {
        id: "we-6",
        exerciseId: "ex-remada-curvada",
        sets: 4,
        repsRange: "8-10",
        targetLoadKg: 60,
        restSeconds: 90,
        rpeTarget: 8.5,
      },
      {
        id: "we-7",
        exerciseId: "ex-remada-baixa",
        sets: 3,
        repsRange: "10-12",
        targetLoadKg: 50,
        restSeconds: 75,
        rpeTarget: 8,
      },
      {
        id: "we-8",
        exerciseId: "ex-rosca-direta",
        sets: 3,
        repsRange: "10-12",
        targetLoadKg: 28,
        restSeconds: 60,
        rpeTarget: 9,
      },
    ],
  },
  {
    id: "treino-c",
    label: "Treino C",
    title: "Pernas e Ombros",
    subtitle: "Base de força em membros inferiores e desenvolvimento",
    estimatedMinutes: 55,
    lastDoneLabel: "Há 6 dias",
    muscles: ["Quadríceps", "Posteriores", "Ombros"],
    exercises: [
      {
        id: "we-9",
        exerciseId: "ex-agachamento",
        sets: 4,
        repsRange: "6-8",
        targetLoadKg: 92.5,
        restSeconds: 120,
        rpeTarget: 8.5,
      },
      {
        id: "we-10",
        exerciseId: "ex-leg-press",
        sets: 3,
        repsRange: "10-12",
        targetLoadKg: 180,
        restSeconds: 90,
        rpeTarget: 8,
      },
      {
        id: "we-11",
        exerciseId: "ex-mesa-flexora",
        sets: 3,
        repsRange: "10-12",
        targetLoadKg: 45,
        restSeconds: 75,
        rpeTarget: 8,
      },
      {
        id: "we-12",
        exerciseId: "ex-desenvolvimento",
        sets: 3,
        repsRange: "8-10",
        targetLoadKg: 22,
        restSeconds: 75,
        rpeTarget: 8.5,
      },
    ],
  },
];

export const DEMO_SESSIONS: DemoWorkoutSession[] = [
  {
    id: "sess-1",
    dayId: "treino-b",
    dayLabel: "Treino B",
    dayTitle: "Costas e Bíceps",
    dateLabel: "13 Dez · 19:15",
    durationMinutes: 48,
    totalVolumeKg: 5120,
    completedSets: 14,
    rpe: 8,
    mood: "Forte",
    highlight: "+2,5 kg na Remada Curvada",
    exercises: [
      {
        namePt: "Puxada Frontal Aberta",
        muscleGroup: "Costas",
        sets: [
          { setNumber: 1, reps: 10, loadKg: 55 },
          { setNumber: 2, reps: 10, loadKg: 55 },
          { setNumber: 3, reps: 9, loadKg: 55 },
          { setNumber: 4, reps: 9, loadKg: 55 },
        ],
      },
      {
        namePt: "Remada Curvada com Barra",
        muscleGroup: "Costas",
        sets: [
          { setNumber: 1, reps: 8, loadKg: 60 },
          { setNumber: 2, reps: 8, loadKg: 60 },
          { setNumber: 3, reps: 8, loadKg: 60 },
        ],
      },
    ],
  },
  {
    id: "sess-2",
    dayId: "treino-a",
    dayLabel: "Treino A",
    dayTitle: "Peito, Ombro e Tríceps",
    dateLabel: "11 Dez · 18:40",
    durationMinutes: 52,
    totalVolumeKg: 4680,
    completedSets: 13,
    rpe: 8,
    mood: "Energizado",
    highlight: "Recorde pessoal no Supino Reto (72,5 kg)",
    exercises: [
      {
        namePt: "Supino Reto com Barra",
        muscleGroup: "Peito",
        sets: [
          { setNumber: 1, reps: 10, loadKg: 70 },
          { setNumber: 2, reps: 9, loadKg: 70 },
          { setNumber: 3, reps: 8, loadKg: 72.5 },
          { setNumber: 4, reps: 8, loadKg: 72.5 },
        ],
      },
    ],
  },
  {
    id: "sess-3",
    dayId: "treino-c",
    dayLabel: "Treino C",
    dayTitle: "Pernas e Ombros",
    dateLabel: "09 Dez · 19:05",
    durationMinutes: 56,
    totalVolumeKg: 8420,
    completedSets: 13,
    rpe: 9,
    mood: "Intenso",
    highlight: "Todas as séries de agachamento concluídas",
    exercises: [
      {
        namePt: "Agachamento Livre com Barra",
        muscleGroup: "Quadríceps",
        sets: [
          { setNumber: 1, reps: 8, loadKg: 90 },
          { setNumber: 2, reps: 7, loadKg: 90 },
          { setNumber: 3, reps: 6, loadKg: 92.5 },
          { setNumber: 4, reps: 6, loadKg: 92.5 },
        ],
      },
    ],
  },
];

export const DEMO_PROGRESS_SERIES: Record<
  string,
  { label: string; unit: string; points: Array<{ week: string; value: number }> }
> = {
  "supino-reto": {
    label: "Supino Reto com Barra",
    unit: "kg",
    points: [
      { week: "S1", value: 60 },
      { week: "S2", value: 62.5 },
      { week: "S3", value: 65 },
      { week: "S4", value: 67.5 },
      { week: "S5", value: 70 },
      { week: "S6", value: 72.5 },
    ],
  },
  agachamento: {
    label: "Agachamento Livre com Barra",
    unit: "kg",
    points: [
      { week: "S1", value: 75 },
      { week: "S2", value: 80 },
      { week: "S3", value: 82.5 },
      { week: "S4", value: 87.5 },
      { week: "S5", value: 90 },
      { week: "S6", value: 92.5 },
    ],
  },
  "remada-curvada": {
    label: "Remada Curvada com Barra",
    unit: "kg",
    points: [
      { week: "S1", value: 50 },
      { week: "S2", value: 52.5 },
      { week: "S3", value: 55 },
      { week: "S4", value: 55 },
      { week: "S5", value: 57.5 },
      { week: "S6", value: 60 },
    ],
  },
};

export const DEMO_TRAINER_STUDENTS: DemoStudent[] = [
  {
    id: "st-1",
    name: "Lucas Ferreira",
    email: "aluno1@academia.dev",
    goal: "Hipertrofia e progressão de força",
    status: "Ativo",
    activePlan: "Protocolo Hipertrofia ABC · v1",
    adherencePercent: 92,
    lastWorkoutLabel: "Treino B · Há 2 dias",
  },
  {
    id: "st-2",
    name: "Mariana Costa",
    email: "aluno2@academia.dev",
    goal: "Força em membros inferiores",
    status: "Atenção",
    activePlan: "Upper / Lower · v2",
    adherencePercent: 78,
    lastWorkoutLabel: "Treino Inferior · Ontem",
    alertMessage: "Relatou leve desconforto patelar no Leg Press (RPE 9).",
  },
  {
    id: "st-3",
    name: "Gabriel Nogueira",
    email: "gabriel.nogueira@email.com",
    goal: "Condicionamento geral",
    status: "Ativo",
    activePlan: "Full Body 3x · v1",
    adherencePercent: 85,
    lastWorkoutLabel: "Full Body A · Há 3 dias",
  },
  {
    id: "st-4",
    name: "Juliana Prado",
    email: "juliana.prado@email.com",
    goal: "Recomposição corporal",
    status: "Pendente",
    activePlan: "Convite enviado — aguardando ativação",
    adherencePercent: 0,
    lastWorkoutLabel: "Sem sessões ainda",
  },
];

export function getExerciseById(exerciseId: string): DemoExercise | undefined {
  return DEMO_EXERCISES.find((ex) => ex.id === exerciseId);
}

export function getWorkoutDayById(dayId: string): DemoWorkoutDay | undefined {
  return DEMO_WORKOUT_DAYS.find((d) => d.id === dayId);
}
