export type AchievementTier = "BRONZE" | "SILVER" | "GOLD" | "LIME" | "SAPPHIRE";

export type AchievementCategory =
  | "WORKOUT"
  | "RUNNING"
  | "HYDRATION"
  | "ROUTINE"
  | "CONSISTENCY"
  | "ASSESSMENT";

export interface AchievementDefinition {
  code: string;
  title: string;
  description: string;
  category: AchievementCategory;
  tier: AchievementTier;
  xpReward: number;
  targetValue: number;
  unitLabel: string;
  shape: "shield" | "hexagon" | "circle";
}

export const ACHIEVEMENT_CATALOG: AchievementDefinition[] = [
  {
    code: "FIRST_WORKOUT",
    title: "Primeiro Passo",
    description: "Conclua seu primeiro treino de musculação.",
    category: "WORKOUT",
    tier: "BRONZE",
    xpReward: 100,
    targetValue: 1,
    unitLabel: "treino",
    shape: "shield",
  },
  {
    code: "WORKOUTS_5",
    title: "Ritmo Firme",
    description: "Conclua 5 treinos de musculação registrados.",
    category: "WORKOUT",
    tier: "SILVER",
    xpReward: 150,
    targetValue: 5,
    unitLabel: "treinos",
    shape: "shield",
  },
  {
    code: "WORKOUTS_10",
    title: "Dez na Conta",
    description: "Complete 10 sessões de musculação.",
    category: "WORKOUT",
    tier: "LIME",
    xpReward: 250,
    targetValue: 10,
    unitLabel: "treinos",
    shape: "hexagon",
  },
  {
    code: "WORKOUTS_50",
    title: "Veterano de Aço",
    description: "Alcance 50 treinos de musculação concluídos.",
    category: "WORKOUT",
    tier: "GOLD",
    xpReward: 600,
    targetValue: 50,
    unitLabel: "treinos",
    shape: "shield",
  },
  {
    code: "FIRST_RUN",
    title: "Na Pista",
    description: "Registre sua primeira corrida (rua ou esteira).",
    category: "RUNNING",
    tier: "BRONZE",
    xpReward: 100,
    targetValue: 1,
    unitLabel: "corrida",
    shape: "circle",
  },
  {
    code: "FIRST_5K",
    title: "Conquistador 5K",
    description: "Complete uma corrida contínua de pelo menos 5 km com dados completos.",
    category: "RUNNING",
    tier: "LIME",
    xpReward: 220,
    targetValue: 5,
    unitLabel: "km",
    shape: "hexagon",
  },
  {
    code: "WEEKLY_RUN_GOAL",
    title: "Meta Semanal de Corrida",
    description: "Cumpra a quilometragem semanal prescrita pelo treinador.",
    category: "RUNNING",
    tier: "GOLD",
    xpReward: 250,
    targetValue: 1,
    unitLabel: "semana",
    shape: "shield",
  },
  {
    code: "FIRST_PR",
    title: "Novo Recorde",
    description: "Evolua sua carga máxima ou pace em uma distância confiável.",
    category: "WORKOUT",
    tier: "GOLD",
    xpReward: 200,
    targetValue: 1,
    unitLabel: "recorde",
    shape: "hexagon",
  },
  {
    code: "HYDRATION_GOAL_FIRST",
    title: "Hidratação em Dia",
    description: "Atinja sua meta diária de água pela primeira vez.",
    category: "HYDRATION",
    tier: "SAPPHIRE",
    xpReward: 80,
    targetValue: 1,
    unitLabel: "dia",
    shape: "circle",
  },
  {
    code: "HYDRATION_STREAK_7",
    title: "Fluxo Azul 7D",
    description: "Bata sua meta diária de hidratação por 7 dias seguidos (sem excessos).",
    category: "HYDRATION",
    tier: "SAPPHIRE",
    xpReward: 280,
    targetValue: 7,
    unitLabel: "dias",
    shape: "circle",
  },
  {
    code: "ROUTINE_COMPLETE_DAY",
    title: "Dia Fechado",
    description: "Conclua 100% das atividades planejadas em um dia na Minha Rotina.",
    category: "ROUTINE",
    tier: "LIME",
    xpReward: 120,
    targetValue: 1,
    unitLabel: "dia",
    shape: "hexagon",
  },
  {
    code: "ACTIVE_STREAK_3",
    title: "Sequência de 3 Dias",
    description: "Mantenha 3 dias ativos consecutivos (dias de descanso prescritos são preservados).",
    category: "CONSISTENCY",
    tier: "BRONZE",
    xpReward: 100,
    targetValue: 3,
    unitLabel: "dias",
    shape: "shield",
  },
  {
    code: "ACTIVE_STREAK_7",
    title: "Semana Consistente",
    description: "Alcance 7 dias consecutivos respeitando sua rotina e descansos prescritos.",
    category: "CONSISTENCY",
    tier: "SILVER",
    xpReward: 220,
    targetValue: 7,
    unitLabel: "dias",
    shape: "shield",
  },
  {
    code: "ACTIVE_STREAK_30",
    title: "Constância de Ouro",
    description: "Alcance 30 dias ativos seguidos com respeito aos descansos.",
    category: "CONSISTENCY",
    tier: "GOLD",
    xpReward: 700,
    targetValue: 30,
    unitLabel: "dias",
    shape: "shield",
  },
  {
    code: "CHECKIN_STREAK_7",
    title: "Autoconhecimento 7D",
    description: "Registre seu check-in diário de sono e recuperação por 7 dias seguidos.",
    category: "ROUTINE",
    tier: "SILVER",
    xpReward: 160,
    targetValue: 7,
    unitLabel: "dias",
    shape: "circle",
  },
  {
    code: "FIRST_ASSESSMENT",
    title: "Ponto de Partida",
    description: "Tenha sua primeira avaliação física publicada pelo profissional.",
    category: "ASSESSMENT",
    tier: "SILVER",
    xpReward: 120,
    targetValue: 1,
    unitLabel: "avaliação",
    shape: "hexagon",
  },
];

export interface GamificationConfigDTO {
  xpPerWorkout: number;
  xpPerRun: number;
  xpPerHydrationGoal: number;
  xpPerRoutineComplete: number;
  xpPerCheckIn: number;
  xpPerAssessment: number;
  xpPerLevelBase: number;
  maxDailyWorkoutXpEvents: number;
}

export interface AchievementProgressDTO extends AchievementDefinition {
  unlocked: boolean;
  unlockedAt: string | null;
  currentValue: number;
  progressPercent: number;
}

export interface GamificationStreakDTO {
  workoutStreakDays: number;
  activeDaysStreak: number;
  hydrationStreakDays: number;
  routineStreakDays: number;
  checkInStreakDays: number;
  longestStreakDays: number;
  prescribedRestDaysNote: string;
}

export interface StudentChallengeDTO {
  id: string;
  scope: "INDIVIDUAL" | "COLLECTIVE_FUTURE";
  period: "WEEKLY" | "MONTHLY";
  code: string;
  title: string;
  description: string;
  metricType: "WORKOUTS" | "RUNNING_KM" | "HYDRATION_DAYS" | "ROUTINE_DAYS";
  targetValue: number;
  currentValue: number;
  progressPercent: number;
  startDate: string;
  endDate: string;
  status: "ACTIVE" | "COMPLETED" | "EXPIRED";
  xpReward: number;
  completedAt: string | null;
}

export interface XpTransactionDTO {
  id: string;
  sourceType: string;
  xpAmount: number;
  description: string;
  createdAt: string;
}

export interface StudentGamificationDashboardData {
  level: number;
  levelTitle: string;
  totalXp: number;
  currentLevelXp: number;
  nextLevelXp: number;
  levelProgressPercent: number;
  config: GamificationConfigDTO;
  streaks: GamificationStreakDTO;
  unlockedCount: number;
  totalCount: number;
  achievements: AchievementProgressDTO[];
  nextBadges: AchievementProgressDTO[];
  challenges: StudentChallengeDTO[];
  recentXp: XpTransactionDTO[];
  stats: {
    completedWorkouts: number;
    completedRuns: number;
    totalRunKm: number;
    hydrationDaysMet: number;
    publishedAssessments: number;
    checkInsTotal: number;
  };
  responsiblePlayNote: string;
}

/**
 * Curva progressiva suave de XP para níveis: nível N requer base * N XP no degrau.
 */
export function computeLevelFromXp(
  totalXp: number,
  xpPerLevelBase: number = 250,
): {
  level: number;
  levelTitle: string;
  currentLevelXp: number;
  nextLevelXp: number;
  levelProgressPercent: number;
} {
  const safeBase = Math.max(100, xpPerLevelBase || 250);
  const safeXp = Math.max(0, Math.floor(totalXp || 0));

  let level = 1;
  let remaining = safeXp;
  while (level < 100) {
    const needed = safeBase * level;
    if (remaining < needed) {
      return {
        level,
        levelTitle: getLevelTitle(level),
        currentLevelXp: remaining,
        nextLevelXp: needed,
        levelProgressPercent: Math.min(100, Math.round((remaining / needed) * 100)),
      };
    }
    remaining -= needed;
    level += 1;
  }

  return {
    level: 100,
    levelTitle: getLevelTitle(100),
    currentLevelXp: remaining,
    nextLevelXp: safeBase * 100,
    levelProgressPercent: 100,
  };
}

function getLevelTitle(level: number): string {
  if (level >= 25) return "Atleta Elite";
  if (level >= 15) return "Mestre da Consistência";
  if (level >= 10) return "Disciplinado";
  if (level >= 6) return "Evolução Constante";
  if (level >= 3) return "Em Ritmo";
  return "Iniciante Ativo";
}
