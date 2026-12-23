import "dotenv/config";
import assert from "node:assert/strict";
import { db } from "../src/lib/db";
import { formatLocalDate } from "../src/lib/timezone";
import {
  formatKmPtBr,
  formatPacePrime,
  formatPtDayMonth,
  formatPtFullDate,
  formatPtMonthYear,
  getMondayWeekDates,
  getMonthCalendarGrid,
  resolveDaySummary,
  validateManualRunInput,
} from "../src/modules/running/calendar-utils";
import type {
  RunningScheduledWorkoutDTO,
  RunningSessionDTO,
} from "../src/modules/running/contracts";
import { getStudentRunningCalendar } from "../src/modules/running/pro-service";

function makeWorkout(
  overrides: Partial<RunningScheduledWorkoutDTO> & { scheduledDate: string },
): RunningScheduledWorkoutDTO {
  return {
    id: overrides.id ?? "w-1",
    trainerId: "t-1",
    studentId: "s-1",
    groupId: null,
    prescriptionId: null,
    templateId: null,
    cycleName: null,
    title: overrides.title ?? "Treino teste",
    goal: null,
    scheduledDate: overrides.scheduledDate,
    releaseAt: null,
    lockedUntilDate: null,
    isLocked: overrides.isLocked ?? false,
    rescheduleAllowed: true,
    rescheduledFromDate: null,
    workoutType: overrides.workoutType ?? "INTERVAL",
    allowedEnvironment: "BOTH",
    targetDistanceKm: overrides.targetDistanceKm ?? 5,
    estimatedDurationSec: overrides.estimatedDurationSec ?? 1800,
    targetPaceSecPerKm: overrides.targetPaceSecPerKm ?? 330,
    paceMinSecPerKm: null,
    paceMaxSecPerKm: null,
    intensityLabel: null,
    targetRpe: null,
    stages: [],
    kmTargets: [],
    notes: null,
    status: overrides.status ?? "SCHEDULED",
    isRestDay: overrides.isRestDay ?? false,
    completedSessionId: null,
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
  };
}

function makeSession(
  overrides: Partial<RunningSessionDTO> & { localDate: string },
): RunningSessionDTO {
  return {
    id: overrides.id ?? "sess-1",
    localDate: overrides.localDate,
    environment: "STREET",
    workoutType: "CONTINUOUS",
    dataSource: "APP_GPS",
    status: overrides.status ?? "COMPLETED",
    distanceKm: overrides.distanceKm ?? 5.4,
    durationSeconds: overrides.durationSeconds ?? 1740,
    activeDurationSeconds: 1740,
    movingDurationSeconds: 1740,
    pausedDurationSeconds: 0,
    autoPausedSeconds: 0,
    startedAt: "2026-12-20T09:00:00.000Z",
    pausedAt: null,
    accumulatedPauseSec: 0,
    finishedAt: "2026-12-20T09:29:00.000Z",
    treadmillSpeedKmH: null,
    treadmillInclinePct: null,
    elevationGainM: null,
    routePoints: null,
    splits: [],
    routePrivate: true,
    hideStartEndOnShare: true,
    dataQualityFlag: "COMPLETE",
    dataReliabilityFlag: "VERIFIED",
    anomalyReason: null,
    rpe: 6,
    feedbackComment: null,
    linkedWorkoutDayId: null,
    scheduledWorkoutId: null,
    stageTimes: null,
    plannedVsActual: null,
    physiological: null,
    biomechanics: null,
    routeMeta: null,
    externalProvider: null,
    externalActivityId: null,
    externalDeviceName: null,
    importStatus: "LOCAL",
    isEstimatedMetrics: null,
    shareWithNutritionist: true,
    notes: null,
    telemetry: null,
    feedback: null,
  };
}

async function run() {
  let passed = 0;

  // 1. Semana de segunda a domingo (2026-12-20 é domingo)
  const w1 = getMondayWeekDates("2026-12-20");
  assert.deepEqual(w1, [
    "2026-12-14",
    "2026-12-15",
    "2026-12-16",
    "2026-12-17",
    "2026-12-18",
    "2026-12-19",
    "2026-12-20",
  ]);
  passed += 1;
  console.log("PASS 1: getMondayWeekDates(2026-12-20) -> Seg 14 .. Dom 20");

  // 2. Fronteira de mês e ano (2026-12-31 é quinta)
  const w2 = getMondayWeekDates("2026-12-31");
  assert.deepEqual(w2, [
    "2026-12-28",
    "2026-12-29",
    "2026-12-30",
    "2026-12-31",
    "2027-01-01",
    "2027-01-02",
    "2027-01-03",
  ]);
  passed += 1;
  console.log("PASS 2: getMondayWeekDates atravessa dezembro/janeiro corretamente");

  // 3. Grade mensal de Dezembro 2026 começa na terça (1 null à esquerda) e dia 20 cai no domingo
  const grid = getMonthCalendarGrid(2026, 11);
  assert.equal(grid[0], null);
  assert.equal(grid[1], "2026-12-01");
  const idx20 = grid.indexOf("2026-12-20");
  assert.equal(idx20 % 7, 6);
  assert.equal(grid.filter(Boolean).length, 31);
  assert.equal(grid.length % 7, 0);
  passed += 1;
  console.log("PASS 3: getMonthCalendarGrid(2026, 11) alinha dias reais da semana");

  // 4. Formatação PT-BR
  assert.equal(formatPtFullDate("2026-12-20"), "Domingo, 20 de dezembro");
  assert.equal(formatPtDayMonth("2026-12-20"), "20 de dezembro");
  assert.equal(formatPtMonthYear(2026, 11), "Dezembro 2026");
  assert.equal(formatKmPtBr(16.6), "16,6");
  passed += 1;
  console.log("PASS 4: Formatações PT-BR exatas");

  // 5. Classificação de status dos dias (NÃO deduz descanso em dias vazios!)
  const emptyDay = resolveDaySummary("2026-12-16", {
    workouts: [],
    sessions: [],
    prescriptionRestDays: [],
    todayDate: "2026-12-20",
  });
  assert.equal(emptyDay.status, "EMPTY");

  const emptyWithRestDays = resolveDaySummary("2026-12-20", {
    workouts: [],
    sessions: [],
    prescriptionRestDays: [0], // Mesmo passado, dia vazio NÃO vira REST automaticamente
    todayDate: "2026-12-20",
  });
  assert.equal(emptyWithRestDays.status, "EMPTY");

  const explicitRestDay = resolveDaySummary("2026-12-21", {
    workouts: [makeWorkout({ scheduledDate: "2026-12-21", status: "REST", isRestDay: true })],
    sessions: [],
    todayDate: "2026-12-20",
  });
  assert.equal(explicitRestDay.status, "REST");

  const scheduledDay = resolveDaySummary("2026-12-21", {
    workouts: [makeWorkout({ scheduledDate: "2026-12-21", status: "SCHEDULED" })],
    sessions: [],
    prescriptionRestDays: [1],
    todayDate: "2026-12-20",
  });
  assert.equal(scheduledDay.status, "SCHEDULED");

  const completedDay = resolveDaySummary("2026-12-18", {
    workouts: [makeWorkout({ scheduledDate: "2026-12-18", status: "SCHEDULED" })],
    sessions: [makeSession({ localDate: "2026-12-18", distanceKm: 6.2 })],
    todayDate: "2026-12-20",
  });
  assert.equal(completedDay.status, "COMPLETED");
  assert.equal(completedDay.totalKmCompleted, 6.2);
  passed += 1;
  console.log("PASS 5: resolveDaySummary diferencia EMPTY, REST explícito, SCHEDULED e COMPLETED");

  // 5b. Validação manual e pace compacto
  assert.equal(formatPacePrime(317), `5'17"`);
  assert.equal(formatPacePrime(null), "—");
  assert.equal(validateManualRunInput("5,0", "30").valid, true);
  assert.equal(validateManualRunInput("0", "30").valid, false);
  assert.equal(validateManualRunInput("5", "-10").valid, false);
  assert.equal(validateManualRunInput("5", "0.23").valid, false); // 5 km em ~14s -> inválido
  assert.equal(validateManualRunInput("abc", "30").valid, false);
  passed += 1;
  console.log("PASS 5b: formatPacePrime e validateManualRunInput validam valores incoerentes");

  // 6. getStudentRunningCalendar preserva todayDate real ao consultar outro mês
  const lucas = await db.user.findUnique({
    where: { email: "aluno1@academia.dev" },
    include: { studentProfile: true },
  });
  assert.ok(lucas?.studentProfile, "Aluno demo deve existir");
  const tz = lucas.studentProfile.timezone || "America/Sao_Paulo";
  const realToday = formatLocalDate(new Date(), tz);
  const calOtherMonth = await getStudentRunningCalendar(lucas.studentProfile.id, {
    anchorDate: "2027-02-15",
  });
  assert.equal(calOtherMonth.todayDate, realToday);
  assert.equal(calOtherMonth.startDate, "2027-02-01");
  assert.equal(calOtherMonth.endDate, "2027-02-28");
  assert.ok(calOtherMonth.prescriptionSummary !== undefined);
  assert.equal(typeof calOtherMonth.periodCompletedKm, "number");
  passed += 1;
  console.log("PASS 6: getStudentRunningCalendar preserva todayDate real e inclui summary/periodCompletedKm");

  console.log(`ALL ${passed}/7 PASSED`);
}

run()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
