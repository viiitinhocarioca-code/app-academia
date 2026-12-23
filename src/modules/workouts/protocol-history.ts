import { normalizeTimezone } from "@/lib/timezone";

/**
 * Serviço compartilhado de histórico persistente por protocolo, semana dinâmica
 * e evolução de cargas por exercício (reutilizado pelo aluno e pelo personal).
 *
 * Regras:
 * - Nunca força 12 semanas a protocolos com outra duração.
 * - Preserva snapshot de plano/versão/ficha nas sessões históricas.
 * - Agrupa exercícios estritamente por `exerciseId::equipment` (não compara incompatíveis).
 * - Diferencia carga 0 (peso corporal), ausência de histórico (`null`) e volume não comparável.
 */

export interface ProtocolPlanInput {
  id: string;
  name: string;
  goal?: string | null;
  version: number;
  status: string;
  isActive: boolean;
  startsAt?: Date | string | null;
  publishedAt?: Date | string | null;
  endsAt?: Date | string | null;
  days?: Array<{ id: string; label: string; name: string }>;
}

export interface ProtocolSetInput {
  id?: string;
  setNumber: number;
  reps: number;
  loadKg: number;
  notes?: string | null;
  stageLabel?: string | null;
  durationSeconds?: number | null;
  completed?: boolean;
  completedAt?: Date | string | null;
}

export interface ProtocolExerciseInput {
  id: string;
  exerciseId?: string | null;
  name: string;
  muscleGroup: string;
  equipment: string;
  status: string;
  prescribedSets: number;
  prescribedReps: string;
  prescribedTargetLoadKg?: number | null;
  skippedReason?: string | null;
  sets: ProtocolSetInput[];
}

export interface ProtocolSessionInput {
  id: string;
  dayId?: string | null;
  /** Fundo escolhido explicitamente pelo personal na divisão (opcional). */
  backgroundAssetId?: string | null;
  planId?: string | null;
  planName: string;
  planVersion: number;
  dayLabel: string;
  status: string;
  startedAt: Date | string;
  finishedAt?: Date | string | null;
  durationSeconds?: number | null;
  totalVolumeKg?: number | null;
  feedback?: {
    difficultyRating: string | null;
    mood: string;
    comment: string | null;
    painReported: boolean;
  } | null;
  exercises: ProtocolExerciseInput[];
}

export interface ProtocolHistoryFilters {
  planId?: string | null;
  dayLabel?: string | null;
  exerciseId?: string | null;
  exerciseKey?: string | null;
  sessionId?: string | null;
  week?: number | null;
  from?: string | null;
  to?: string | null;
}

export interface ProtocolDTO {
  id: string;
  name: string;
  goal: string | null;
  version: number;
  status: string;
  isActive: boolean;
  startsAt: string;
  endsAt: string | null;
  totalWeeks: number;
  currentWeek: number | null;
  dayLabels: string[];
  sessionsCount: number;
  weekNumbersWithSessions: number[];
}

export interface HistorySetDTO {
  id?: string;
  setNumber: number;
  reps: number;
  loadKg: number;
  notes: string | null;
  stageLabel: string | null;
  /** Presente em exercícios por tempo; null quando a série é por repetições. */
  durationSeconds: number | null;
  completedAt: string | null;
}

export interface HistoryExerciseDTO {
  id: string;
  exerciseId: string | null;
  exerciseKey: string;
  name: string;
  muscleGroup: string;
  equipment: string;
  status: string;
  prescribedSets: number;
  prescribedReps: string;
  prescribedTargetLoadKg: number | null;
  skippedReason: string | null;
  volumeComparable: boolean;
  sets: HistorySetDTO[];
}

export interface HistorySessionDTO {
  id: string;
  dayId: string | null;
  backgroundAssetId: string | null;
  /** Grupos musculares reais dos exercícios, na ordem da sessão, sem repetição. */
  muscleGroups: string[];
  /** false quando o protocolo de origem não existe mais e a semana não pode ser atribuída. */
  weekKnown: boolean;
  planId: string | null;
  planName: string;
  planVersion: number;
  dayLabel: string;
  status: string;
  startedAt: string;
  finishedAt: string | null;
  durationSeconds: number;
  totalVolumeKg: number;
  weekNumber: number;
  prescribedSetsTotal: number;
  completedSetsTotal: number;
  completedExercisesCount: number;
  partialExercisesCount: number;
  skippedExercisesCount: number;
  totalExercisesCount: number;
  feedback: ProtocolSessionInput["feedback"];
  exercises: HistoryExerciseDTO[];
}

export interface ExerciseProgressionSessionDTO {
  weekNumber: number;
  sessionId: string;
  date: string;
  startedAt: string;
  dayLabel: string;
  planId: string | null;
  planVersion: number;
  status: string;
  prescribedSets: number;
  prescribedReps: string;
  prescribedTargetLoadKg: number | null;
  maxLoadKg: number | null;
  volumeKg: number | null;
  sets: HistorySetDTO[];
}

export interface ExerciseProgressionDTO {
  exerciseKey: string;
  exerciseId: string | null;
  exerciseName: string;
  equipment: string;
  muscleGroup: string;
  volumeComparable: boolean;
  sessionsCount: number;
  latestLoadKg: number | null;
  latestSetContext: {
    setNumber: number;
    reps: number;
    date: string;
    weekNumber: number;
  } | null;
  firstComparableLoadKg: number | null;
  deltaLoadKg: number | null;
  sessions: ExerciseProgressionSessionDTO[];
}

export interface PrescriptionVsExecutionDTO {
  totalSessions: number;
  completedSessions: number;
  partialSessions: number;
  inProgressSessions: number;
  prescribedSetsTotal: number;
  completedSetsTotal: number;
  completedExercisesTotal: number;
  partialExercisesTotal: number;
  skippedExercisesTotal: number;
  comparableVolumeKg: number;
  weeklySummary: Array<{
    weekNumber: number;
    sessionsCount: number;
    completedSessions: number;
    partialSessions: number;
    completedSets: number;
    prescribedSets: number;
    comparableVolumeKg: number;
  }>;
}

export interface ProtocolHistoryReport {
  /** Fuso do aluno usado para agrupar datas. */
  timeZone: string;
  activeProtocolId: string | null;
  protocols: ProtocolDTO[];
  sessions: HistorySessionDTO[];
  exerciseProgressions: ExerciseProgressionDTO[];
  prescriptionVsExecution: PrescriptionVsExecutionDTO;
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

function toDate(value?: Date | string | null): Date | null {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

function toIso(value?: Date | string | null): string | null {
  const d = toDate(value);
  return d ? d.toISOString() : null;
}

function isBodyweightOnlyEquipment(equipment: string): boolean {
  const norm = equipment
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  return (
    norm.includes("peso corporal") ||
    norm.includes("bodyweight") ||
    norm.includes("elastico") ||
    norm.includes("aparelho assistido") ||
    norm.includes("assistid")
  );
}

function formatPtBrNumber(value: number): string {
  return value.toLocaleString("pt-BR", {
    maximumFractionDigits: 2,
  });
}

function escapeCsvCell(value: string | number | null | undefined): string {
  let str = value === null || value === undefined ? "" : String(value);
  // Neutraliza injeção de fórmula em planilhas (=, +, -, @, tab, CR no início),
  // preservando números legítimos (ex.: "-2,5").
  if (
    typeof value === "string" &&
    /^[=+\-@\t\r]/.test(str) &&
    !/^-?\d+([.,]\d+)?$/.test(str)
  ) {
    str = `'${str}`;
  }
  if (/[;"\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildProtocolHistoryReport(params: {
  plans: ProtocolPlanInput[];
  sessions: ProtocolSessionInput[];
  filters?: ProtocolHistoryFilters;
  now?: Date;
  timeZone?: string | null;
}): ProtocolHistoryReport {
  const now = params.now ?? new Date();
  const filters = params.filters ?? {};

  // Mapeia sessões por planId (ou chave sintética quando planId é nulo)
  const sessionsByPlanKey = new Map<string, ProtocolSessionInput[]>();
  for (const sess of params.sessions) {
    const key = sess.planId ?? `snapshot::${sess.planName}::v${sess.planVersion}`;
    const list = sessionsByPlanKey.get(key) ?? [];
    list.push(sess);
    sessionsByPlanKey.set(key, list);
  }

  // Constrói metadados dinâmicos de protocolo (sem jamais hardcode 12 semanas)
  const protocolMetaMap = new Map<
    string,
    {
      startDate: Date;
      endsAt: Date | null;
      totalWeeks: number;
      currentWeek: number | null;
      plan: ProtocolPlanInput | null;
    }
  >();

  const protocols: ProtocolDTO[] = [];
  const seenPlanKeys = new Set<string>();

  for (const plan of params.plans) {
    seenPlanKeys.add(plan.id);
    const planSessions = sessionsByPlanKey.get(plan.id) ?? [];
    const earliestSession = planSessions
      .map((s) => toDate(s.startedAt))
      .filter((d): d is Date => Boolean(d))
      .sort((a, b) => a.getTime() - b.getTime())[0];

    const startDate =
      toDate(plan.startsAt) ??
      toDate(plan.publishedAt) ??
      earliestSession ??
      now;
    const endsAt = toDate(plan.endsAt);

    let maxSessionWeek = 0;
    const weekSet = new Set<number>();
    for (const s of planSessions) {
      const sd = toDate(s.startedAt) ?? startDate;
      const w = Math.max(
        1,
        Math.floor((sd.getTime() - startDate.getTime()) / WEEK_MS) + 1,
      );
      weekSet.add(w);
      if (w > maxSessionWeek) maxSessionWeek = w;
    }

    const durationWeeks =
      endsAt && endsAt.getTime() > startDate.getTime()
        ? Math.max(1, Math.ceil((endsAt.getTime() - startDate.getTime()) / WEEK_MS))
        : Math.max(1, maxSessionWeek || 1);

    const totalWeeks = Math.max(durationWeeks, maxSessionWeek || 1);
    const rawCurrentWeek =
      Math.floor((now.getTime() - startDate.getTime()) / WEEK_MS) + 1;
    const currentWeek = plan.isActive
      ? Math.min(totalWeeks, Math.max(1, rawCurrentWeek))
      : null;

    const dayLabelSet = new Set<string>();
    for (const d of plan.days ?? []) {
      dayLabelSet.add(`${d.label} — ${d.name}`);
    }
    for (const s of planSessions) {
      if (s.dayLabel) dayLabelSet.add(s.dayLabel);
    }

    protocolMetaMap.set(plan.id, {
      startDate,
      endsAt,
      totalWeeks,
      currentWeek,
      plan,
    });

    protocols.push({
      id: plan.id,
      name: plan.name,
      goal: plan.goal ?? null,
      version: plan.version,
      status: plan.status,
      isActive: plan.isActive,
      startsAt: startDate.toISOString(),
      endsAt: endsAt ? endsAt.toISOString() : null,
      totalWeeks,
      currentWeek,
      dayLabels: Array.from(dayLabelSet),
      sessionsCount: planSessions.length,
      weekNumbersWithSessions: Array.from(weekSet).sort((a, b) => a - b),
    });
  }

  // Preserva sessões cujo WorkoutPlan foi removido/substituído (snapshots antigos)
  for (const [key, list] of sessionsByPlanKey.entries()) {
    if (seenPlanKeys.has(key)) continue;
    const first = list[0];
    const sortedDates = list
      .map((s) => toDate(s.startedAt))
      .filter((d): d is Date => Boolean(d))
      .sort((a, b) => a.getTime() - b.getTime());
    const startDate = sortedDates[0] ?? now;
    const weekSet = new Set<number>();
    let maxWeek = 1;
    for (const s of list) {
      const sd = toDate(s.startedAt) ?? startDate;
      const w = Math.max(
        1,
        Math.floor((sd.getTime() - startDate.getTime()) / WEEK_MS) + 1,
      );
      weekSet.add(w);
      if (w > maxWeek) maxWeek = w;
    }
    protocolMetaMap.set(key, {
      startDate,
      endsAt: null,
      totalWeeks: maxWeek,
      currentWeek: null,
      plan: null,
    });
    protocols.push({
      id: key,
      name: first.planName,
      goal: null,
      version: first.planVersion,
      status: "ARCHIVED",
      isActive: false,
      startsAt: startDate.toISOString(),
      endsAt: null,
      totalWeeks: maxWeek,
      currentWeek: null,
      dayLabels: Array.from(new Set(list.map((s) => s.dayLabel).filter(Boolean))),
      sessionsCount: list.length,
      weekNumbersWithSessions: Array.from(weekSet).sort((a, b) => a - b),
    });
  }

  const activeProtocolId =
    protocols.find((p) => p.isActive)?.id ?? protocols[0]?.id ?? null;

  // Enriquecimento de sessões + filtros
  const fromDate = filters.from ? toDate(`${filters.from}T00:00:00.000Z`) : null;
  const toDateLimit = filters.to ? toDate(`${filters.to}T23:59:59.999Z`) : null;
  const dayLabelFilterNorm = filters.dayLabel?.trim().toLowerCase() || null;

  const enrichedSessions: HistorySessionDTO[] = [];

  for (const sess of params.sessions) {
    const planKey =
      sess.planId ?? `snapshot::${sess.planName}::v${sess.planVersion}`;
    if (filters.sessionId && sess.id !== filters.sessionId) continue;
    if (filters.planId && planKey !== filters.planId && sess.planId !== filters.planId) {
      continue;
    }

    const startDateObj = toDate(sess.startedAt) ?? now;
    if (fromDate && startDateObj.getTime() < fromDate.getTime()) continue;
    if (toDateLimit && startDateObj.getTime() > toDateLimit.getTime()) continue;

    if (
      dayLabelFilterNorm &&
      !sess.dayLabel.toLowerCase().includes(dayLabelFilterNorm)
    ) {
      continue;
    }

    const protoStart = protocolMetaMap.get(planKey)?.startDate ?? startDateObj;
    const weekNumber = Math.max(
      1,
      Math.floor((startDateObj.getTime() - protoStart.getTime()) / WEEK_MS) + 1,
    );

    if (
      typeof filters.week === "number" &&
      Number.isFinite(filters.week) &&
      filters.week > 0 &&
      weekNumber !== filters.week
    ) {
      continue;
    }

    const exercises: HistoryExerciseDTO[] = sess.exercises.map((ex) => {
      const validSets = ex.sets
        .filter((s) => s.completed !== false)
        .sort((a, b) => a.setNumber - b.setNumber)
        .map((st) => ({
          id: st.id,
          setNumber: st.setNumber,
          reps: st.reps,
          loadKg: st.loadKg,
          notes: st.notes ?? null,
          stageLabel: st.stageLabel ?? null,
          durationSeconds: st.durationSeconds ?? null,
          completedAt: toIso(st.completedAt),
        }));
      const allZeroLoad = validSets.length > 0 && validSets.every((s) => s.loadKg === 0);
      const volumeComparable = !(
        isBodyweightOnlyEquipment(ex.equipment) &&
        (validSets.length === 0 || allZeroLoad)
      );
      return {
        id: ex.id,
        exerciseId: ex.exerciseId ?? null,
        exerciseKey: `${ex.exerciseId ?? ex.name}::${ex.equipment}`,
        name: ex.name,
        muscleGroup: ex.muscleGroup,
        equipment: ex.equipment,
        status: ex.status,
        prescribedSets: ex.prescribedSets,
        prescribedReps: ex.prescribedReps,
        prescribedTargetLoadKg: ex.prescribedTargetLoadKg ?? null,
        skippedReason: ex.skippedReason ?? null,
        volumeComparable,
        sets: validSets,
      };
    });

    if (filters.exerciseId) {
      const hasMatch = exercises.some(
        (ex) => ex.exerciseId === filters.exerciseId,
      );
      if (!hasMatch) continue;
    }
    if (filters.exerciseKey) {
      const hasMatch = exercises.some(
        (ex) => ex.exerciseKey === filters.exerciseKey,
      );
      if (!hasMatch) continue;
    }

    const prescribedSetsTotal = exercises.reduce(
      (sum, ex) => sum + Math.max(0, ex.prescribedSets),
      0,
    );
    const completedSetsTotal = exercises.reduce(
      (sum, ex) => sum + ex.sets.length,
      0,
    );
    const completedExercisesCount = exercises.filter(
      (ex) => ex.status === "COMPLETED",
    ).length;
    const partialExercisesCount = exercises.filter(
      (ex) => ex.status === "PARTIAL" || ex.status === "IN_PROGRESS",
    ).length;
    const skippedExercisesCount = exercises.filter(
      (ex) => ex.status === "SKIPPED",
    ).length;

    const computedVolume = Number(
      exercises
        .filter((ex) => ex.volumeComparable)
        .reduce(
          (sum, ex) =>
            sum + ex.sets.reduce((sSum, st) => sSum + st.loadKg * st.reps, 0),
          0,
        )
        .toFixed(2),
    );

    const muscleGroups: string[] = [];
    for (const ex of exercises) {
      if (ex.muscleGroup && !muscleGroups.includes(ex.muscleGroup)) {
        muscleGroups.push(ex.muscleGroup);
      }
    }

    enrichedSessions.push({
      id: sess.id,
      dayId: sess.dayId ?? null,
      backgroundAssetId: sess.backgroundAssetId ?? null,
      muscleGroups,
      weekKnown: Boolean(sess.planId && protocolMetaMap.get(sess.planId)),
      planId: sess.planId ?? null,
      planName: sess.planName,
      planVersion: sess.planVersion,
      dayLabel: sess.dayLabel,
      status: sess.status,
      startedAt: startDateObj.toISOString(),
      finishedAt: toIso(sess.finishedAt),
      durationSeconds: sess.durationSeconds ?? 0,
      totalVolumeKg:
        typeof sess.totalVolumeKg === "number"
          ? sess.totalVolumeKg
          : computedVolume,
      weekNumber,
      prescribedSetsTotal,
      completedSetsTotal,
      completedExercisesCount,
      partialExercisesCount,
      skippedExercisesCount,
      totalExercisesCount: exercises.length,
      feedback: sess.feedback ?? null,
      exercises,
    });
  }

  enrichedSessions.sort(
    (a, b) =>
      new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime() ||
      b.id.localeCompare(a.id),
  );

  // Evolução por exercício (ordem cronológica dentro de cada exercício, nunca mistura equipamentos)
  const progMap = new Map<
    string,
    {
      exerciseKey: string;
      exerciseId: string | null;
      exerciseName: string;
      equipment: string;
      muscleGroup: string;
      volumeComparable: boolean;
      sessions: ExerciseProgressionSessionDTO[];
    }
  >();

  const weeklyMap = new Map<
    number,
    {
      weekNumber: number;
      sessionsCount: number;
      completedSessions: number;
      partialSessions: number;
      completedSets: number;
      prescribedSets: number;
      comparableVolumeKg: number;
    }
  >();

  let completedSessions = 0;
  let partialSessions = 0;
  let inProgressSessions = 0;
  let prescribedSetsTotal = 0;
  let completedSetsTotal = 0;
  let completedExercisesTotal = 0;
  let partialExercisesTotal = 0;
  let skippedExercisesTotal = 0;
  let comparableVolumeKg = 0;

  const chronological = [...enrichedSessions].sort(
    (a, b) => new Date(a.startedAt).getTime() - new Date(b.startedAt).getTime(),
  );

  for (const sess of chronological) {
    if (sess.status === "COMPLETED") completedSessions += 1;
    else if (sess.status === "PARTIALLY_COMPLETED") partialSessions += 1;
    else inProgressSessions += 1;

    prescribedSetsTotal += sess.prescribedSetsTotal;
    completedSetsTotal += sess.completedSetsTotal;
    completedExercisesTotal += sess.completedExercisesCount;
    partialExercisesTotal += sess.partialExercisesCount;
    skippedExercisesTotal += sess.skippedExercisesCount;

    const sessionComparableVol = sess.exercises
      .filter((ex) => ex.volumeComparable)
      .reduce(
        (sum, ex) =>
          sum + ex.sets.reduce((sSum, st) => sSum + st.loadKg * st.reps, 0),
        0,
      );
    comparableVolumeKg += sessionComparableVol;

    const wEntry = weeklyMap.get(sess.weekNumber) ?? {
      weekNumber: sess.weekNumber,
      sessionsCount: 0,
      completedSessions: 0,
      partialSessions: 0,
      completedSets: 0,
      prescribedSets: 0,
      comparableVolumeKg: 0,
    };
    wEntry.sessionsCount += 1;
    if (sess.status === "COMPLETED") wEntry.completedSessions += 1;
    if (sess.status === "PARTIALLY_COMPLETED") wEntry.partialSessions += 1;
    wEntry.completedSets += sess.completedSetsTotal;
    wEntry.prescribedSets += sess.prescribedSetsTotal;
    wEntry.comparableVolumeKg = Number(
      (wEntry.comparableVolumeKg + sessionComparableVol).toFixed(2),
    );
    weeklyMap.set(sess.weekNumber, wEntry);

    for (const ex of sess.exercises) {
      if (filters.exerciseId && ex.exerciseId !== filters.exerciseId) continue;
      if (filters.exerciseKey && ex.exerciseKey !== filters.exerciseKey) continue;
      if (ex.status === "SKIPPED" && ex.sets.length === 0) continue;

      const entry = progMap.get(ex.exerciseKey) ?? {
        exerciseKey: ex.exerciseKey,
        exerciseId: ex.exerciseId,
        exerciseName: ex.name,
        equipment: ex.equipment,
        muscleGroup: ex.muscleGroup,
        volumeComparable: ex.volumeComparable,
        sessions: [],
      };
      if (!ex.volumeComparable) {
        entry.volumeComparable = false;
      }

      const maxLoadKg =
        ex.sets.length > 0 ? Math.max(...ex.sets.map((s) => s.loadKg)) : null;
      const vol =
        ex.sets.length > 0 && ex.volumeComparable
          ? Number(
              ex.sets.reduce((sum, s) => sum + s.loadKg * s.reps, 0).toFixed(2),
            )
          : null;

      entry.sessions.push({
        weekNumber: sess.weekNumber,
        sessionId: sess.id,
        date: sess.startedAt.slice(0, 10),
        startedAt: sess.startedAt,
        dayLabel: sess.dayLabel,
        planId: sess.planId,
        planVersion: sess.planVersion,
        status: ex.status,
        prescribedSets: ex.prescribedSets,
        prescribedReps: ex.prescribedReps,
        prescribedTargetLoadKg: ex.prescribedTargetLoadKg,
        maxLoadKg,
        volumeKg: vol,
        sets: ex.sets,
      });
      progMap.set(ex.exerciseKey, entry);
    }
  }

  const exerciseProgressions: ExerciseProgressionDTO[] = Array.from(
    progMap.values(),
  )
    .map((entry) => {
      const sessionsWithSets = entry.sessions.filter((s) => s.sets.length > 0);
      const lastSess = sessionsWithSets[sessionsWithSets.length - 1] ?? null;
      const lastSet = lastSess?.sets[lastSess.sets.length - 1] ?? null;
      const firstSessWithLoad = sessionsWithSets.find(
        (s) => s.maxLoadKg !== null,
      );
      const lastSessWithLoad = [...sessionsWithSets]
        .reverse()
        .find((s) => s.maxLoadKg !== null);

      const firstComparableLoadKg =
        entry.volumeComparable && firstSessWithLoad?.maxLoadKg !== undefined
          ? firstSessWithLoad.maxLoadKg
          : null;
      const latestMaxLoadKg =
        lastSessWithLoad?.maxLoadKg !== undefined
          ? lastSessWithLoad.maxLoadKg
          : null;
      const deltaLoadKg =
        entry.volumeComparable &&
        sessionsWithSets.length >= 2 &&
        firstComparableLoadKg !== null &&
        latestMaxLoadKg !== null
          ? Number((latestMaxLoadKg - firstComparableLoadKg).toFixed(2))
          : null;

      return {
        ...entry,
        sessionsCount: sessionsWithSets.length,
        latestLoadKg: lastSet ? lastSet.loadKg : null,
        latestSetContext:
          lastSess && lastSet
            ? {
                setNumber: lastSet.setNumber,
                reps: lastSet.reps,
                date: lastSess.date,
                weekNumber: lastSess.weekNumber,
              }
            : null,
        firstComparableLoadKg,
        deltaLoadKg,
      };
    })
    .sort((a, b) => b.sessionsCount - a.sessionsCount || a.exerciseName.localeCompare(b.exerciseName));

  return {
    timeZone: normalizeTimezone(params.timeZone),
    activeProtocolId,
    protocols,
    sessions: enrichedSessions,
    exerciseProgressions,
    prescriptionVsExecution: {
      totalSessions: enrichedSessions.length,
      completedSessions,
      partialSessions,
      inProgressSessions,
      prescribedSetsTotal,
      completedSetsTotal,
      completedExercisesTotal,
      partialExercisesTotal,
      skippedExercisesTotal,
      comparableVolumeKg: Number(comparableVolumeKg.toFixed(2)),
      weeklySummary: Array.from(weeklyMap.values()).sort(
        (a, b) => a.weekNumber - b.weekNumber,
      ),
    },
  };
}

/**
 * Gera CSV real (UTF-8 com BOM, separador ";") para exportação de relatório.
 */
export function buildProtocolHistoryCsv(report: ProtocolHistoryReport): string {
  const headers = [
    "Semana",
    "Data",
    "Protocolo",
    "Versao",
    "Ficha",
    "StatusSessao",
    "Exercicio",
    "Equipamento",
    "StatusExercicio",
    "Serie",
    "CargaKg",
    "Repeticoes",
    "PrescritoSeries",
    "PrescritoReps",
    "MetaCargaKg",
    "Observacao",
  ];

  const rows: string[] = [headers.join(";")];

  for (const sess of report.sessions) {
    const datePt = new Date(sess.startedAt).toLocaleDateString("pt-BR");
    for (const ex of sess.exercises) {
      if (ex.sets.length === 0) {
        rows.push(
          [
            sess.weekNumber,
            datePt,
            sess.planName,
            sess.planVersion,
            sess.dayLabel,
            sess.status,
            ex.name,
            ex.equipment,
            ex.status,
            "",
            "",
            "",
            ex.prescribedSets,
            ex.prescribedReps,
            ex.prescribedTargetLoadKg !== null
              ? formatPtBrNumber(ex.prescribedTargetLoadKg)
              : "",
            ex.skippedReason ?? "",
          ]
            .map(escapeCsvCell)
            .join(";"),
        );
        continue;
      }
      for (const st of ex.sets) {
        rows.push(
          [
            sess.weekNumber,
            datePt,
            sess.planName,
            sess.planVersion,
            sess.dayLabel,
            sess.status,
            ex.name,
            ex.equipment,
            ex.status,
            st.setNumber,
            formatPtBrNumber(st.loadKg),
            st.reps,
            ex.prescribedSets,
            ex.prescribedReps,
            ex.prescribedTargetLoadKg !== null
              ? formatPtBrNumber(ex.prescribedTargetLoadKg)
              : "",
            st.notes ?? "",
          ]
            .map(escapeCsvCell)
            .join(";"),
        );
      }
    }
  }

  return `\uFEFF${rows.join("\r\n")}`;
}
