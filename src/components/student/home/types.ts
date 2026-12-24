export type MascotVariant = "male" | "female" | "gamer";

export interface StudentHomePayload {
  student: { id: string; name: string; email: string; goal?: string | null };
  trainerName: string;
  activePlan: {
    id: string;
    name: string;
    goal: string | null;
    version: number;
    publishedAt: string | null;
    days: Array<{
      id: string;
      label: string;
      name: string;
      exerciseCount: number;
      prescribedSets: number;
    }>;
  } | null;
  suggestedDay: {
    id: string;
    label: string;
    name: string;
    exerciseCount: number;
    planName: string;
  } | null;
  inProgressSession: {
    id: string;
    dayLabel: string;
    planName: string;
    status: string;
    startedAt: string;
    completedSets: number;
    prescribedSets: number;
  } | null;
  recentSessions: Array<{
    id: string;
    dayLabel: string;
    status: string;
    startedAt: string;
    durationSeconds: number;
    totalVolumeKg: number;
    completedSets: number;
  }>;
  /** Fuso do aluno (datas da linha do tempo). */
  timeZone?: string;
  /** Treino que ficou aberto e foi encerrado após 23:59:59, aguardando a resposta do aluno. */
  pendingAutoCloseReview?: {
    sessionId: string;
    dayLabel: string;
    localDate: string;
    completedSets: number;
    status: "PARTIALLY_COMPLETED" | "ABANDONED";
  } | null;
  /** Os 4 itens mais recentes: treinos concluídos (histórico real) e atividades livres. */
  recentCompleted?: Array<{
    kind?: "WORKOUT" | "ACTIVITY";
    href?: string;
    /** Atividade livre: distância e calorias já formatadas. */
    detail?: string | null;
    id: string;
    dayLabel: string;
    startedAt: string;
    durationSeconds: number;
    completedSets: number;
    muscleGroups: string[];
  }>;
  /** Série real e comparável do módulo de evolução; null = dados insuficientes. */
  evolutionPreview?: {
    exerciseKey: string;
    exerciseName: string;
    equipment: string;
    points: Array<{ date: string; maxLoadKg: number }>;
  } | null;
  unreadNotificationsCount?: number;
  routineSummary?: {
    dateKey: string;
    completedCount: number;
    totalCount: number;
    percent: number;
    checkInDoneToday: boolean;
  };
  hydrationSummary?: {
    dateKey: string;
    todayTotalMl: number;
    dailyTargetMl: number;
    percent: number;
    streakDays: number;
  };
  nutritionSummary?: {
    hasActivePlan: boolean;
    planName: string | null;
    completedCount: number;
    totalCount: number;
    remainingCount: number;
    percent: number;
  } | null;
  runningSummary?: {
    hasGoal: boolean;
    dailyTargetKm: number;
    todayDistanceKm: number;
    progressPercent: number;
    dayType: string;
  };
  gamificationSummary?: {
    level: number;
    levelTitle: string;
    totalXp: number;
    levelProgressPercent: number;
    activeDaysStreak: number;
    unlockedCount: number;
    totalCount: number;
    latestAchievement: {
      code: string;
      title: string;
      tier: string;
      unlockedAt: string | null;
    } | null;
  } | null;
  bodyProgressSummary?: {
    showHomeCard: boolean;
    hasRecords: boolean;
    totalRecords: number;
    pendingConfirmCount: number;
    initialWeightKg: number | null;
    currentWeightKg: number | null;
    weightDeltaKg: number | null;
    lastWeighingDate: string | null;
    lastSourceLabel: string | null;
    nextWeighingDate: string | null;
    extraMetrics: Array<{
      code: string;
      namePt: string;
      value: number;
      unit: string;
    }>;
    sparklinePoints: Array<{ date: string; weightKg: number }>;
  } | null;
}

export function formatFullDisplayName(name?: string | null): string {
  const parts = (name ?? "Aluno").trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]} ${parts[parts.length - 1]}`;
  }
  return parts[0] ?? "Aluno";
}

export function formatDuration(seconds: number): string {
  const mins = Math.max(1, Math.round(seconds / 60));
  return `${mins} min`;
}

export function formatShortDatePt(iso: string): string {
  const formatted = new Date(iso).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "short",
  });
  return formatted.replace(/\./g, "").replace(/\s+de\s+/g, " ").trim();
}

export function formatMlPt(ml: number): string {
  return Math.round(ml).toLocaleString("pt-BR");
}

const EQUIPMENT_POOL = [
  { src: "/home-assets/equip-bench.png", alt: "Banco de musculação" },
  { src: "/home-assets/equip-cable.png", alt: "Equipamento de polia" },
  { src: "/home-assets/equip-legpress.png", alt: "Leg press" },
] as const;

export function resolveEquipmentAsset(
  dayLabel: string,
  dayName: string,
  index: number
): { src: string; alt: string } {
  const haystack = `${dayLabel} ${dayName}`.toLowerCase();
  if (/peito|peitoral|supino|empurrar|tr[ií]ceps|ombro\s+anterior/.test(haystack)) {
    return EQUIPMENT_POOL[0];
  }
  if (/costas|puxar|dorsal|b[ií]ceps|remada|posterior/.test(haystack) && !/perna|coxa|posterior\s+de/.test(haystack)) {
    return EQUIPMENT_POOL[1];
  }
  if (/perna|inferior|quadr[ií]ceps|gl[uú]teo|panturrilha|agachamento|leg|coxa/.test(haystack)) {
    return EQUIPMENT_POOL[2];
  }
  return EQUIPMENT_POOL[index % EQUIPMENT_POOL.length];
}
