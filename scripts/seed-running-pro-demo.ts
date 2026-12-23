import "dotenv/config";
import type { Prisma } from "../src/generated/prisma/client";
import { db } from "../src/lib/db";
import { addDaysToLocalDate, formatLocalDate } from "../src/lib/timezone";
import type {
  RunningDifficultyLevel,
  RunningEnvironment,
  RunningExecutedStageInput,
  RunningKmTargetSpec,
  RunningScheduledStatus,
  RunningStageSpec,
  RunningWorkoutType,
} from "../src/modules/running/contracts";
import type { FilteredRoutePoint, KmSplitDTO } from "../src/modules/running/gps-engine";
import {
  calculatePrescriptionSummary,
  comparePlannedVsActual,
  expandStages,
} from "../src/modules/running/pro-engine";

const TAG = "demo-runpro-v1";

function utcFromLocal(localDate: string, hh: number, mm: number): Date {
  const [y, m, d] = localDate.split("-").map(Number);
  // America/Sao_Paulo = UTC-3
  return new Date(Date.UTC(y, m - 1, d, hh + 3, mm, 0, 0));
}

function buildIbirapueraRoute(
  distanceKm: number,
  durationSeconds: number,
  startedAtMs: number,
): FilteredRoutePoint[] {
  const totalPoints = Math.max(12, Math.min(40, Math.round(distanceKm * 4)));
  const centerLat = -23.5874;
  const centerLng = -46.6576;
  // Loop aproximado de 2.2 km no Parque Ibirapuera
  const latRadius = 0.0028;
  const lngRadius = 0.0042;
  const totalMeters = Math.round(distanceKm * 1000);
  const points: FilteredRoutePoint[] = [];

  for (let i = 0; i <= totalPoints; i++) {
    const ratio = i / totalPoints;
    const angle = ratio * Math.PI * 2 * Math.max(1, distanceKm / 2.6);
    const wave = Math.sin(angle * 3) * 0.00022;
    points.push({
      latitude: Number((centerLat + Math.sin(angle) * latRadius + wave).toFixed(6)),
      longitude: Number((centerLng + Math.cos(angle) * lngRadius).toFixed(6)),
      accuracyMeters: 6 + (i % 4),
      timestampMs: startedAtMs + Math.round(ratio * durationSeconds * 1000),
      altitudeMeters: Number((760 + Math.sin(angle * 2) * 8).toFixed(1)),
      cumulativeMeters: Math.round(ratio * totalMeters),
    });
  }
  return points;
}

function buildSplits(
  distanceKm: number,
  durationSeconds: number,
  kmTargets?: RunningKmTargetSpec[],
): KmSplitDTO[] {
  const fullKms = Math.floor(distanceKm);
  if (fullKms <= 0) return [];
  const avgPace = durationSeconds / distanceKm;
  const splits: KmSplitDTO[] = [];
  let cumulative = 0;

  for (let km = 1; km <= fullKms; km++) {
    const target = kmTargets?.find((t) => t.kmNumber === km)?.targetPaceSecPerKm;
    const rawPace = target ? target + (km % 2 === 0 ? -3 : 4) : avgPace + (km % 3 === 0 ? -4 : 3);
    const splitSeconds = Math.max(210, Math.round(rawPace));
    cumulative += splitSeconds;
    splits.push({
      kmNumber: km,
      splitSeconds,
      cumulativeActiveSeconds: cumulative,
      paceSecPerKm: splitSeconds,
    });
  }
  return splits;
}

function stageBreakdownFromExpanded(
  stages: RunningStageSpec[],
  ratio = 1,
): Record<string, number> {
  const summary = calculatePrescriptionSummary({ stages });
  return {
    warmupSec: Math.round(summary.byModality.warmupSec * ratio),
    walkSec: Math.round(summary.byModality.walkSec * ratio),
    runSec: Math.round(summary.byModality.runSec * ratio),
    sprintSec: Math.round(summary.byModality.sprintSec * ratio),
    recoverySec: Math.round(summary.byModality.recoverySec * ratio),
    restSec: Math.round(summary.byModality.restSec * ratio),
    cooldownSec: Math.round(summary.byModality.cooldownSec * ratio),
  };
}

function buildExecutedStages(
  stages: RunningStageSpec[],
  paceOffsetSec: number,
  partialRatio?: number,
): RunningExecutedStageInput[] {
  const expanded = expandStages(stages);
  const cutoff = partialRatio
    ? Math.max(1, Math.floor(expanded.length * partialRatio))
    : expanded.length;

  return expanded.map((st, idx) => {
    if (idx >= cutoff) {
      return {
        stageIndex: st.stageIndex,
        stageId: st.stageId,
        label: st.label,
        type: st.type,
        repetitionNumber: st.repetitionNumber,
        actualDurationSeconds: null,
        actualDistanceKm: null,
        status: "SKIPPED",
        notes: "Não executada — encerramento antecipado.",
      };
    }

    const plannedDur = st.durationSeconds ?? 180;
    const plannedDist = st.distanceKm;
    const targetPace = st.targetPaceSecPerKm ?? (plannedDist ? plannedDur / plannedDist : 330);
    const actualPace = Math.max(210, targetPace + (idx % 2 === 0 ? paceOffsetSec : -1));
    const isLastPartial = partialRatio !== undefined && idx === cutoff - 1;

    if (plannedDist && plannedDist > 0) {
      const dist = isLastPartial ? Number((plannedDist * 0.6).toFixed(2)) : plannedDist;
      const dur = Math.round(dist * actualPace);
      return {
        stageIndex: st.stageIndex,
        stageId: st.stageId,
        label: st.label,
        type: st.type,
        repetitionNumber: st.repetitionNumber,
        actualDurationSeconds: dur,
        actualDistanceKm: dist,
        status: isLastPartial ? "PARTIAL" : "COMPLETED",
      };
    }

    const dur = isLastPartial ? Math.round(plannedDur * 0.6) : plannedDur;
    const dist = st.targetPaceSecPerKm ? Number((dur / actualPace).toFixed(2)) : null;
    return {
      stageIndex: st.stageIndex,
      stageId: st.stageId,
      label: st.label,
      type: st.type,
      repetitionNumber: st.repetitionNumber,
      actualDurationSeconds: dur,
      actualDistanceKm: dist,
      status: isLastPartial ? "PARTIAL" : "COMPLETED",
    };
  });
}

// ─── Definições de Stages ─────────────────────────────────────────

const INTERVAL_4X1000_STAGES: RunningStageSpec[] = [
  {
    id: "st-wu-1",
    type: "WARMUP",
    label: "Aquecimento leve + educativos",
    durationSeconds: 600,
    targetPaceSecPerKm: 365,
    paceMinSecPerKm: 350,
    paceMaxSecPerKm: 385,
    intensityLabel: "Z2 leve",
    rpe: 4,
    notes: "Comece soltando os braços e faça 2 acelerações leves nos últimos 2 minutos.",
  },
  {
    id: "st-sp-1",
    type: "SPRINT",
    label: "Tiro forte 1000 m",
    distanceMeters: 1000,
    distanceKm: 1.0,
    targetPaceSecPerKm: 285,
    paceMinSecPerKm: 278,
    paceMaxSecPerKm: 295,
    intensityLabel: "Z4 forte",
    rpe: 8,
    groupId: "grp-4x1000",
    groupLabel: "Bloco principal 4×",
    repeatGroupCount: 4,
    notes: "Mantenha postura alta e cadência firme, sem forçar além do ritmo de 10 km.",
  },
  {
    id: "st-ar-1",
    type: "ACTIVE_RECOVERY",
    label: "Recuperação ativa (trote leve)",
    durationSeconds: 120,
    targetPaceSecPerKm: 400,
    paceMinSecPerKm: 385,
    paceMaxSecPerKm: 430,
    intensityLabel: "Z1/Z2",
    rpe: 3,
    groupId: "grp-4x1000",
    groupLabel: "Bloco principal 4×",
    repeatGroupCount: 4,
    notes: "Controle a respiração antes do próximo tiro.",
  },
  {
    id: "st-cd-1",
    type: "COOLDOWN",
    label: "Desaquecimento suave",
    durationSeconds: 300,
    targetPaceSecPerKm: 390,
    paceMinSecPerKm: 375,
    paceMaxSecPerKm: 420,
    intensityLabel: "Z1 soltura",
    rpe: 3,
    notes: "Termine caminhando 2 min e faça alongamento leve de panturrilha.",
  },
];

const INTERVAL_4X1000_KM_TARGETS: RunningKmTargetSpec[] = [
  { kmNumber: 1, targetPaceSecPerKm: 365, paceMinSecPerKm: 350, paceMaxSecPerKm: 385, notes: "Aquecimento controlado" },
  { kmNumber: 2, targetPaceSecPerKm: 290, paceMinSecPerKm: 280, paceMaxSecPerKm: 300, notes: "Tiro 1 — entrar no ritmo" },
  { kmNumber: 3, targetPaceSecPerKm: 288, paceMinSecPerKm: 278, paceMaxSecPerKm: 296, notes: "Tiro 2 — manter estabilidade" },
  { kmNumber: 4, targetPaceSecPerKm: 285, paceMinSecPerKm: 276, paceMaxSecPerKm: 294, notes: "Tiro 3 — foco na postura" },
  { kmNumber: 5, targetPaceSecPerKm: 282, paceMinSecPerKm: 274, paceMaxSecPerKm: 290, notes: "Tiro 4 — fechar forte sem quebrar" },
  { kmNumber: 6, targetPaceSecPerKm: 385, paceMinSecPerKm: 370, paceMaxSecPerKm: 410, notes: "Soltura final" },
];

const EASY_5K_STAGES: RunningStageSpec[] = [
  {
    id: "easy-1",
    type: "WARMUP",
    label: "Trote inicial",
    durationSeconds: 300,
    targetPaceSecPerKm: 370,
    intensityLabel: "Z1",
    rpe: 3,
  },
  {
    id: "easy-2",
    type: "RUN",
    label: "Corrida aeróbia contínua",
    distanceKm: 4.2,
    targetPaceSecPerKm: 345,
    paceMinSecPerKm: 335,
    paceMaxSecPerKm: 360,
    intensityLabel: "Z2 confortável",
    rpe: 5,
    notes: "Ritmo conversacional o tempo todo.",
  },
];

const INTERVAL_4X800_STAGES: RunningStageSpec[] = [
  { id: "i8-wu", type: "WARMUP", label: "Aquecimento", durationSeconds: 600, targetPaceSecPerKm: 365, rpe: 4 },
  {
    id: "i8-sp",
    type: "INTERVAL",
    label: "Tiro 800 m",
    distanceMeters: 800,
    distanceKm: 0.8,
    targetPaceSecPerKm: 280,
    paceMinSecPerKm: 272,
    paceMaxSecPerKm: 290,
    groupId: "g-i8",
    repeatGroupCount: 4,
    rpe: 8,
  },
  {
    id: "i8-rec",
    type: "ACTIVE_RECOVERY",
    label: "Recuperação trotando",
    durationSeconds: 120,
    targetPaceSecPerKm: 410,
    groupId: "g-i8",
    repeatGroupCount: 4,
    rpe: 3,
  },
  { id: "i8-cd", type: "COOLDOWN", label: "Desaquecimento", durationSeconds: 300, targetPaceSecPerKm: 385, rpe: 3 },
];

const TEMPO_6K_STAGES: RunningStageSpec[] = [
  { id: "t6-wu", type: "WARMUP", label: "Aquecimento", distanceKm: 1.0, targetPaceSecPerKm: 360, rpe: 4 },
  {
    id: "t6-main",
    type: "RUN",
    label: "Bloco ritmo constante (Tempo)",
    distanceKm: 4.0,
    targetPaceSecPerKm: 302,
    paceMinSecPerKm: 295,
    paceMaxSecPerKm: 310,
    intensityLabel: "Z3 limiar",
    rpe: 7,
  },
  { id: "t6-cd", type: "COOLDOWN", label: "Soltura final", distanceKm: 1.0, targetPaceSecPerKm: 375, rpe: 3 },
];

const TEMPO_6K_TARGETS: RunningKmTargetSpec[] = [
  { kmNumber: 1, targetPaceSecPerKm: 360, paceMinSecPerKm: 350, paceMaxSecPerKm: 375, notes: "Aquecimento" },
  { kmNumber: 2, targetPaceSecPerKm: 305, paceMinSecPerKm: 296, paceMaxSecPerKm: 314, notes: "Encaixar ritmo" },
  { kmNumber: 3, targetPaceSecPerKm: 302, paceMinSecPerKm: 294, paceMaxSecPerKm: 310, notes: "Sustentar" },
  { kmNumber: 4, targetPaceSecPerKm: 300, paceMinSecPerKm: 292, paceMaxSecPerKm: 308, notes: "Sustentar" },
  { kmNumber: 5, targetPaceSecPerKm: 298, paceMinSecPerKm: 290, paceMaxSecPerKm: 306, notes: "Manter firme" },
  { kmNumber: 6, targetPaceSecPerKm: 375, paceMinSecPerKm: 360, paceMaxSecPerKm: 395, notes: "Soltura" },
];

const TREADMILL_INCLINE_STAGES: RunningStageSpec[] = [
  { id: "tm-1", type: "WARMUP", label: "Caminhada rápida + trote", durationSeconds: 300, targetSpeedKmH: 8.5, inclinePct: 1, rpe: 3 },
  { id: "tm-2", type: "RUN", label: "Bloco inclinação 3%", durationSeconds: 1200, targetSpeedKmH: 10.0, inclinePct: 3, intensityLabel: "Z3 força aeróbia", rpe: 7 },
  { id: "tm-3", type: "COOLDOWN", label: "Soltura plana 0,5%", durationSeconds: 300, targetSpeedKmH: 8.0, inclinePct: 0.5, rpe: 3 },
];

const TREADMILL_PROGRESSIVE_STAGES: RunningStageSpec[] = [
  { id: "tp-1", type: "WARMUP", label: "Aquecimento esteira", durationSeconds: 300, targetSpeedKmH: 9.0, inclinePct: 1, rpe: 3 },
  { id: "tp-2", type: "RUN", label: "Bloco 1 — 9,5 km/h", durationSeconds: 480, targetSpeedKmH: 9.5, inclinePct: 1, rpe: 5 },
  { id: "tp-3", type: "RUN", label: "Bloco 2 — 10,5 km/h", durationSeconds: 480, targetSpeedKmH: 10.5, inclinePct: 1.5, rpe: 6 },
  { id: "tp-4", type: "SPRINT", label: "Fechamento — 11,5 km/h", durationSeconds: 300, targetSpeedKmH: 11.5, inclinePct: 2.5, rpe: 8 },
  { id: "tp-5", type: "COOLDOWN", label: "Caminhada leve", durationSeconds: 240, targetSpeedKmH: 6.0, inclinePct: 0.5, rpe: 2 },
];

const FARTLEK_STAGES: RunningStageSpec[] = [
  { id: "fk-wu", type: "WARMUP", label: "Aquecimento solto", durationSeconds: 480, targetPaceSecPerKm: 365, rpe: 4 },
  { id: "fk-fast", type: "SPRINT", label: "Aceleração 2 min", durationSeconds: 120, targetPaceSecPerKm: 282, groupId: "g-fk", repeatGroupCount: 5, rpe: 8 },
  { id: "fk-slow", type: "ACTIVE_RECOVERY", label: "Trote leve 1 min 30 s", durationSeconds: 90, targetPaceSecPerKm: 375, groupId: "g-fk", repeatGroupCount: 5, rpe: 4 },
  { id: "fk-cd", type: "COOLDOWN", label: "Desaquecimento", durationSeconds: 300, targetPaceSecPerKm: 385, rpe: 3 },
];

const SPRINTS_8X400_STAGES: RunningStageSpec[] = [
  { id: "sp8-wu", type: "WARMUP", label: "Aquecimento", durationSeconds: 600, targetPaceSecPerKm: 365, rpe: 4 },
  { id: "sp8-rep", type: "SPRINT", label: "Tiro curto 400 m", distanceMeters: 400, distanceKm: 0.4, targetPaceSecPerKm: 262, paceMinSecPerKm: 255, paceMaxSecPerKm: 270, groupId: "g-sp8", repeatGroupCount: 8, rpe: 9 },
  { id: "sp8-rec", type: "REST", label: "Recuperação parada/caminhada", durationSeconds: 75, groupId: "g-sp8", repeatGroupCount: 8, rpe: 2 },
  { id: "sp8-cd", type: "COOLDOWN", label: "Desaquecimento", durationSeconds: 300, targetPaceSecPerKm: 390, rpe: 3 },
];

const LONG_10K_TARGETS: RunningKmTargetSpec[] = [
  { kmNumber: 1, targetPaceSecPerKm: 345, paceMinSecPerKm: 335, paceMaxSecPerKm: 358, notes: "Saída controlada" },
  { kmNumber: 2, targetPaceSecPerKm: 342, paceMinSecPerKm: 332, paceMaxSecPerKm: 355 },
  { kmNumber: 3, targetPaceSecPerKm: 338, paceMinSecPerKm: 328, paceMaxSecPerKm: 350 },
  { kmNumber: 4, targetPaceSecPerKm: 334, paceMinSecPerKm: 324, paceMaxSecPerKm: 346 },
  { kmNumber: 5, targetPaceSecPerKm: 330, paceMinSecPerKm: 320, paceMaxSecPerKm: 342, notes: "Metade — hidratar" },
  { kmNumber: 6, targetPaceSecPerKm: 325, paceMinSecPerKm: 315, paceMaxSecPerKm: 336 },
  { kmNumber: 7, targetPaceSecPerKm: 320, paceMinSecPerKm: 310, paceMaxSecPerKm: 330 },
  { kmNumber: 8, targetPaceSecPerKm: 315, paceMinSecPerKm: 305, paceMaxSecPerKm: 325 },
  { kmNumber: 9, targetPaceSecPerKm: 310, paceMinSecPerKm: 300, paceMaxSecPerKm: 320 },
  { kmNumber: 10, targetPaceSecPerKm: 305, paceMinSecPerKm: 295, paceMaxSecPerKm: 315, notes: "Fechamento progressivo" },
];

const LONG_10K_STAGES: RunningStageSpec[] = [
  { id: "lg10-1", type: "RUN", label: "Longão progressivo 10 km", distanceKm: 10.0, targetPaceSecPerKm: 326, paceMinSecPerKm: 300, paceMaxSecPerKm: 350, intensityLabel: "Z2 → Z3", rpe: 7 },
];

const PROGRESSIVE_7K_TARGETS: RunningKmTargetSpec[] = [
  { kmNumber: 1, targetPaceSecPerKm: 345, paceMinSecPerKm: 335, paceMaxSecPerKm: 355 },
  { kmNumber: 2, targetPaceSecPerKm: 335, paceMinSecPerKm: 325, paceMaxSecPerKm: 345 },
  { kmNumber: 3, targetPaceSecPerKm: 325, paceMinSecPerKm: 315, paceMaxSecPerKm: 335 },
  { kmNumber: 4, targetPaceSecPerKm: 315, paceMinSecPerKm: 306, paceMaxSecPerKm: 324 },
  { kmNumber: 5, targetPaceSecPerKm: 305, paceMinSecPerKm: 296, paceMaxSecPerKm: 314 },
  { kmNumber: 6, targetPaceSecPerKm: 298, paceMinSecPerKm: 290, paceMaxSecPerKm: 306 },
  { kmNumber: 7, targetPaceSecPerKm: 290, paceMinSecPerKm: 282, paceMaxSecPerKm: 298, notes: "Fechar em ritmo de prova" },
];

const PROGRESSIVE_7K_STAGES: RunningStageSpec[] = [
  { id: "pr7-1", type: "RUN", label: "Corrida progressiva 7 km", distanceKm: 7.0, targetPaceSecPerKm: 316, paceMinSecPerKm: 282, paceMaxSecPerKm: 355, intensityLabel: "Z2 → Z4", rpe: 7 },
];

const HILL_6X300_STAGES: RunningStageSpec[] = [
  { id: "hl-wu", type: "WARMUP", label: "Aquecimento plano", durationSeconds: 600, targetPaceSecPerKm: 365, rpe: 4 },
  { id: "hl-up", type: "SPRINT", label: "Subida forte 300 m", distanceMeters: 300, distanceKm: 0.3, inclinePct: 5, groupId: "g-hl", repeatGroupCount: 6, rpe: 8, notes: "Joelhos altos, inclinação leve do tronco à frente." },
  { id: "hl-dn", type: "ACTIVE_RECOVERY", label: "Descida trotando/caminhando", durationSeconds: 90, groupId: "g-hl", repeatGroupCount: 6, rpe: 3 },
  { id: "hl-cd", type: "COOLDOWN", label: "Soltura plana", durationSeconds: 300, targetPaceSecPerKm: 385, rpe: 3 },
];

const LONG_12K_STAGES: RunningStageSpec[] = [
  { id: "lg12-1", type: "WARMUP", label: "Início leve", distanceKm: 2.0, targetPaceSecPerKm: 355, rpe: 4 },
  { id: "lg12-2", type: "RUN", label: "Corpo aeróbio", distanceKm: 8.0, targetPaceSecPerKm: 332, rpe: 6 },
  { id: "lg12-3", type: "RUN", label: "Fechamento firme", distanceKm: 2.0, targetPaceSecPerKm: 308, rpe: 7 },
];

const RACE_SIM_5K_STAGES: RunningStageSpec[] = [
  { id: "rs5-wu", type: "WARMUP", label: "Aquecimento pré-prova", durationSeconds: 600, targetPaceSecPerKm: 365, rpe: 4 },
  { id: "rs5-main", type: "RUN", label: "Simulação 5 km ritmo alvo", distanceKm: 5.0, targetPaceSecPerKm: 290, paceMinSecPerKm: 282, paceMaxSecPerKm: 298, intensityLabel: "Z4 prova", rpe: 8 },
  { id: "rs5-cd", type: "COOLDOWN", label: "Desaquecimento", durationSeconds: 300, targetPaceSecPerKm: 390, rpe: 3 },
];

const MARIANA_BEGINNER_STAGES: RunningStageSpec[] = [
  { id: "mb-wu", type: "WALK", label: "Caminhada inicial", durationSeconds: 300, rpe: 2 },
  { id: "mb-r", type: "RUN", label: "Trote confortável 3 min", durationSeconds: 180, targetPaceSecPerKm: 390, groupId: "g-mb", repeatGroupCount: 5, rpe: 5 },
  { id: "mb-w", type: "WALK", label: "Caminhada 1 min 30 s", durationSeconds: 90, groupId: "g-mb", repeatGroupCount: 5, rpe: 2 },
  { id: "mb-cd", type: "WALK", label: "Caminhada final", durationSeconds: 240, rpe: 2 },
];

const MARIANA_WALK_STAGES: RunningStageSpec[] = [
  { id: "mw-1", type: "WALK", label: "Caminhada contínua moderada", durationSeconds: 1800, rpe: 3, notes: "Postura ereta e braços soltos." },
];

const MARIANA_CONTINUOUS_STAGES: RunningStageSpec[] = [
  { id: "mc-1", type: "WARMUP", label: "Caminhada 5 min", durationSeconds: 300, rpe: 2 },
  { id: "mc-2", type: "RUN", label: "Corrida leve 3 km", distanceKm: 3.0, targetPaceSecPerKm: 395, rpe: 5 },
  { id: "mc-3", type: "COOLDOWN", label: "Caminhada 5 min", durationSeconds: 300, rpe: 2 },
];

const MARIANA_TREADMILL_STAGES: RunningStageSpec[] = [
  { id: "mt-1", type: "WALK", label: "Aquecimento 5,5 km/h", durationSeconds: 300, targetSpeedKmH: 5.5, inclinePct: 1, rpe: 2 },
  { id: "mt-2", type: "RUN", label: "Trote leve 8,0 km/h", durationSeconds: 900, targetSpeedKmH: 8.0, inclinePct: 1, rpe: 5 },
  { id: "mt-3", type: "WALK", label: "Volta à calma 5,0 km/h", durationSeconds: 300, targetSpeedKmH: 5.0, inclinePct: 0.5, rpe: 2 },
];

const RECOVERY_Z2_STAGES: RunningStageSpec[] = [
  { id: "rz2-1", type: "RUN", label: "Rodagem regenerativa leve", distanceKm: 5.0, targetPaceSecPerKm: 380, paceMinSecPerKm: 365, paceMaxSecPerKm: 400, intensityLabel: "Z1/Z2", rpe: 4 },
];

const FARTLEK_PYRAMID_STAGES: RunningStageSpec[] = [
  { id: "fp-wu", type: "WARMUP", label: "Aquecimento", durationSeconds: 480, targetPaceSecPerKm: 365, rpe: 4 },
  { id: "fp-1", type: "SPRINT", label: "1 min forte", durationSeconds: 60, targetPaceSecPerKm: 270, rpe: 8 },
  { id: "fp-r1", type: "ACTIVE_RECOVERY", label: "1 min leve", durationSeconds: 60, targetPaceSecPerKm: 385, rpe: 3 },
  { id: "fp-2", type: "SPRINT", label: "2 min forte", durationSeconds: 120, targetPaceSecPerKm: 280, rpe: 8 },
  { id: "fp-r2", type: "ACTIVE_RECOVERY", label: "1 min 30 s leve", durationSeconds: 90, targetPaceSecPerKm: 385, rpe: 3 },
  { id: "fp-3", type: "SPRINT", label: "3 min forte", durationSeconds: 180, targetPaceSecPerKm: 288, rpe: 8 },
  { id: "fp-r3", type: "ACTIVE_RECOVERY", label: "2 min leve", durationSeconds: 120, targetPaceSecPerKm: 385, rpe: 3 },
  { id: "fp-4", type: "SPRINT", label: "2 min forte", durationSeconds: 120, targetPaceSecPerKm: 280, rpe: 8 },
  { id: "fp-r4", type: "ACTIVE_RECOVERY", label: "1 min 30 s leve", durationSeconds: 90, targetPaceSecPerKm: 385, rpe: 3 },
  { id: "fp-5", type: "SPRINT", label: "1 min forte", durationSeconds: 60, targetPaceSecPerKm: 270, rpe: 8 },
  { id: "fp-cd", type: "COOLDOWN", label: "Desaquecimento", durationSeconds: 300, targetPaceSecPerKm: 390, rpe: 3 },
];

const INTERVAL_5X1000_STAGES: RunningStageSpec[] = [
  { id: "i5-wu", type: "WARMUP", label: "Aquecimento leve", durationSeconds: 600, targetPaceSecPerKm: 365, rpe: 4 },
  { id: "i5-sp", type: "INTERVAL", label: "Tiro 1000 m", distanceMeters: 1000, distanceKm: 1.0, targetPaceSecPerKm: 285, groupId: "g-i5", repeatGroupCount: 5, rpe: 8 },
  { id: "i5-ar", type: "ACTIVE_RECOVERY", label: "Recuperação 2 min", durationSeconds: 120, targetPaceSecPerKm: 400, groupId: "g-i5", repeatGroupCount: 5, rpe: 3 },
  { id: "i5-cd", type: "COOLDOWN", label: "Desaquecimento", durationSeconds: 300, targetPaceSecPerKm: 390, rpe: 3 },
];

const TREADMILL_HILL_35_STAGES: RunningStageSpec[] = [
  { id: "th-wu", type: "WARMUP", label: "Aquecimento plano", durationSeconds: 420, targetSpeedKmH: 9.0, inclinePct: 1, rpe: 3 },
  { id: "th-up", type: "RUN", label: "Subida 4% — 10 km/h", durationSeconds: 240, targetSpeedKmH: 10.0, inclinePct: 4, groupId: "g-th", repeatGroupCount: 3, rpe: 7 },
  { id: "th-fl", type: "ACTIVE_RECOVERY", label: "Plano 1% — 9,5 km/h", durationSeconds: 180, targetSpeedKmH: 9.5, inclinePct: 1, groupId: "g-th", repeatGroupCount: 3, rpe: 5 },
  { id: "th-cd", type: "COOLDOWN", label: "Soltura plana", durationSeconds: 360, targetSpeedKmH: 7.5, inclinePct: 0.5, rpe: 2 },
];

async function upsertGroup(trainerId: string, data: { name: string; description: string; targetLevel: string; defaultWeeklyKm: number }) {
  const existing = await db.runningGroup.findFirst({
    where: { trainerId, name: data.name },
  });
  if (existing) return { group: existing, created: false };
  const group = await db.runningGroup.create({
    data: { trainerId, ...data },
  });
  return { group, created: true };
}

async function upsertTemplate(
  trainerId: string,
  data: {
    name: string;
    description: string;
    workoutType: RunningWorkoutType;
    defaultEnvironment: RunningEnvironment;
    estimatedDistanceKm: number;
    estimatedDurationMin: number;
    stages: RunningStageSpec[];
  },
) {
  const existing = await db.runningWorkoutTemplate.findFirst({
    where: { trainerId, name: data.name },
  });
  if (existing) return { template: existing, created: false };
  const template = await db.runningWorkoutTemplate.create({
    data: {
      trainerId,
      name: data.name,
      description: data.description,
      workoutType: data.workoutType,
      defaultEnvironment: data.defaultEnvironment,
      estimatedDistanceKm: data.estimatedDistanceKm,
      estimatedDurationMin: data.estimatedDurationMin,
      stagesJson: data.stages as unknown as Prisma.InputJsonValue,
    },
  });
  return { template, created: true };
}

async function ensureActivePrescription(input: {
  trainerId: string;
  studentId: string;
  title: string;
  goal: string;
  workoutType: RunningWorkoutType;
  dailyGoalKm: number;
  weeklyGoalKm: number;
  runDaysOfWeek: number[];
  restDaysOfWeek: number[];
  allowedEnvironment: RunningEnvironment;
  expectedDurationMin: number;
  targetPaceSecPerKm: number;
  paceMinSecPerKm?: number;
  paceMaxSecPerKm?: number;
  intensityLabel: string;
  targetRpe: number;
  cycleName: string;
  cycleStartDate: string;
  cycleEndDate: string;
  stages: RunningStageSpec[];
  kmTargets: RunningKmTargetSpec[];
  notes: string;
}) {
  const existing = await db.runningPrescription.findFirst({
    where: { trainerId: input.trainerId, studentId: input.studentId, isActive: true },
    orderBy: { updatedAt: "desc" },
  });

  const payload = {
    title: input.title,
    goal: input.goal,
    workoutType: input.workoutType,
    dailyGoalKm: input.dailyGoalKm,
    weeklyGoalKm: input.weeklyGoalKm,
    runDaysOfWeek: input.runDaysOfWeek,
    restDaysOfWeek: input.restDaysOfWeek,
    allowedEnvironment: input.allowedEnvironment,
    expectedDurationMin: input.expectedDurationMin,
    targetPaceSecPerKm: input.targetPaceSecPerKm,
    paceMinSecPerKm: input.paceMinSecPerKm ?? null,
    paceMaxSecPerKm: input.paceMaxSecPerKm ?? null,
    intensityLabel: input.intensityLabel,
    targetRpe: input.targetRpe,
    stagesJson: input.stages as unknown as Prisma.InputJsonValue,
    kmTargetsJson: input.kmTargets as unknown as Prisma.InputJsonValue,
    cycleName: input.cycleName,
    cycleStartDate: input.cycleStartDate,
    cycleEndDate: input.cycleEndDate,
    rescheduleAllowed: true,
    allowMultipleSessions: true,
    notes: input.notes,
  };

  if (existing) {
    const hasStages = Array.isArray(existing.stagesJson) && existing.stagesJson.length > 0;
    if (existing.title && hasStages) {
      return { prescription: existing, action: "kept" as const };
    }
    const updated = await db.runningPrescription.update({
      where: { id: existing.id },
      data: payload,
    });
    return { prescription: updated, action: "updated" as const };
  }

  const created = await db.runningPrescription.create({
    data: {
      trainerId: input.trainerId,
      studentId: input.studentId,
      isActive: true,
      ...payload,
    },
  });
  return { prescription: created, action: "created" as const };
}

interface ScheduledSeedSpec {
  key: string;
  offsetDays: number;
  title: string;
  goal: string;
  workoutType: RunningWorkoutType;
  allowedEnvironment: RunningEnvironment;
  status: RunningScheduledStatus;
  isRestDay?: boolean;
  lockedUntilOffset?: number;
  targetDistanceKm: number | null;
  estimatedDurationSec: number | null;
  targetPaceSecPerKm: number | null;
  paceMinSecPerKm?: number | null;
  paceMaxSecPerKm?: number | null;
  intensityLabel?: string;
  targetRpe?: number;
  stages: RunningStageSpec[];
  kmTargets?: RunningKmTargetSpec[];
  notes?: string;
  session?: {
    environment: "STREET" | "TREADMILL";
    distanceKm: number;
    durationSeconds: number;
    rpe: number;
    treadmillSpeedKmH?: number;
    treadmillInclinePct?: number;
    elevationGainM?: number;
    paceOffsetSec: number;
    partialRatio?: number;
    notes: string;
    feedback?: {
      difficultyLevel: RunningDifficultyLevel;
      rpe: number;
      completedAsPlanned: boolean;
      neededExtraWalk: boolean;
      paceDifficulty: boolean;
      feltDiscomfort: boolean;
      wantsTrainerContact: boolean;
      comment: string;
      trainerReply?: string;
    };
  };
}

async function main() {
  const trainerUser = await db.user.findUnique({
    where: { email: "personal1@academia.dev" },
    include: { trainerProfile: true },
  });
  if (!trainerUser?.trainerProfile) {
    throw new Error("Personal demo personal1@academia.dev não encontrado.");
  }

  const lucasUser = await db.user.findUnique({
    where: { email: "aluno1@academia.dev" },
    include: { studentProfile: true },
  });
  if (!lucasUser?.studentProfile) {
    throw new Error("Aluno demo aluno1@academia.dev não encontrado.");
  }

  const marianaUser = await db.user.findUnique({
    where: { email: "aluno2@academia.dev" },
    include: { studentProfile: true },
  });

  const trainerId = trainerUser.trainerProfile.id;
  const lucasId = lucasUser.studentProfile.id;
  const marianaId = marianaUser?.studentProfile?.id ?? null;
  const tz = lucasUser.studentProfile.timezone || "America/Sao_Paulo";
  const today = formatLocalDate(new Date(), tz);

  // Garantir vínculo ativo caso não exista
  await db.trainerStudent.upsert({
    where: { trainerId_studentId: { trainerId, studentId: lucasId } },
    update: { status: "ACTIVE" },
    create: { trainerId, studentId: lucasId, status: "ACTIVE" },
  });
  if (marianaId) {
    await db.trainerStudent.upsert({
      where: { trainerId_studentId: { trainerId, studentId: marianaId } },
      update: { status: "ACTIVE" },
      create: { trainerId, studentId: marianaId, status: "ACTIVE" },
    });
  }

  const stats = {
    prescriptions: { created: 0, updated: 0, kept: 0 },
    groupsCreated: 0,
    groupMembersAdded: 0,
    templatesCreated: 0,
    scheduledCreated: 0,
    sessionsCreated: 0,
    feedbacksUpserted: 0,
    alertsCreated: 0,
    racesCreated: 0,
  };

  // 1. Prescrições ativas
  const lucasPresc = await ensureActivePrescription({
    trainerId,
    studentId: lucasId,
    title: "Ciclo 10 km Sub-50 — Base & Ritmo",
    goal: "Construir resistência aeróbia e sustentar pace de 4:54/km nos 10 km.",
    workoutType: "INTERVAL",
    dailyGoalKm: 6,
    weeklyGoalKm: 28,
    runDaysOfWeek: [1, 3, 5, 6],
    restDaysOfWeek: [0, 2, 4],
    allowedEnvironment: "BOTH",
    expectedDurationMin: 41,
    targetPaceSecPerKm: 312,
    paceMinSecPerKm: 295,
    paceMaxSecPerKm: 330,
    intensityLabel: "Moderado a Forte (Z3/Z4)",
    targetRpe: 7,
    cycleName: "Ciclo 10 km Sub-50 — Mês 1",
    cycleStartDate: addDaysToLocalDate(today, -21),
    cycleEndDate: addDaysToLocalDate(today, 14),
    stages: INTERVAL_4X1000_STAGES,
    kmTargets: INTERVAL_4X1000_KM_TARGETS,
    notes: "Priorize qualidade nos tiros e mantenha o dia de descanso ativo. Hidrate bem antes do longão.",
  });
  stats.prescriptions[lucasPresc.action] += 1;

  let marianaPrescId: string | null = null;
  if (marianaId) {
    const marianaPresc = await ensureActivePrescription({
      trainerId,
      studentId: marianaId,
      title: "Iniciação 5 km — Corrida & Caminhada",
      goal: "Correr 5 km contínuos com conforto e respiração controlada.",
      workoutType: "CONTINUOUS",
      dailyGoalKm: 4,
      weeklyGoalKm: 15,
      runDaysOfWeek: [1, 3, 5],
      restDaysOfWeek: [0, 2, 4, 6],
      allowedEnvironment: "BOTH",
      expectedDurationMin: 28,
      targetPaceSecPerKm: 390,
      intensityLabel: "Leve (Z2)",
      targetRpe: 5,
      cycleName: "Iniciação 5 km — Mês 1",
      cycleStartDate: addDaysToLocalDate(today, -14),
      cycleEndDate: addDaysToLocalDate(today, 21),
      stages: MARIANA_BEGINNER_STAGES,
      kmTargets: [],
      notes: "Respeite os blocos de caminhada nas primeiras semanas para proteger articulações.",
    });
    marianaPrescId = marianaPresc.prescription.id;
    stats.prescriptions[marianaPresc.action] += 1;
  }

  // 2. Grupos de treinamento
  const g1 = await upsertGroup(trainerId, {
    name: "Assessoria 10 km — Sub-50",
    description: "Grupo intermediário com foco em 10 km abaixo de 50 minutos.",
    targetLevel: "Intermediário",
    defaultWeeklyKm: 30,
  });
  if (g1.created) stats.groupsCreated += 1;

  const g2 = await upsertGroup(trainerId, {
    name: "Iniciantes 5 km — Parque",
    description: "Adaptação progressiva corrida + caminhada em ritmo confortável.",
    targetLevel: "Iniciante",
    defaultWeeklyKm: 15,
  });
  if (g2.created) stats.groupsCreated += 1;

  const g3 = await upsertGroup(trainerId, {
    name: "Meia Maratona 21 km — Performance",
    description: "Preparação estruturada de volume e limiar para 21,1 km.",
    targetLevel: "Avançado",
    defaultWeeklyKm: 48,
  });
  if (g3.created) stats.groupsCreated += 1;

  const memberships: Array<{ groupId: string; studentId: string }> = [
    { groupId: g1.group.id, studentId: lucasId },
    { groupId: g3.group.id, studentId: lucasId },
    ...(marianaId ? [{ groupId: g2.group.id, studentId: marianaId }] : []),
  ];
  for (const m of memberships) {
    const exists = await db.runningGroupMember.findUnique({
      where: { groupId_studentId: { groupId: m.groupId, studentId: m.studentId } },
    });
    if (!exists) {
      await db.runningGroupMember.create({ data: m });
      stats.groupMembersAdded += 1;
    }
  }

  // 3. 5 Templates de treino reutilizáveis
  const templates: Array<Parameters<typeof upsertTemplate>[1]> = [
    {
      name: "Intervalado 5x1000m (Ritmo 10 km)",
      description: "Clássico de limiar e VO2 para evolução nos 10 km.",
      workoutType: "INTERVAL",
      defaultEnvironment: "BOTH",
      estimatedDistanceKm: 8.0,
      estimatedDurationMin: 42,
      stages: INTERVAL_5X1000_STAGES,
    },
    {
      name: "Fartlek Pirâmide 1-2-3-2-1 min",
      description: "Variação dinâmica de ritmo por tempo para rua ou parque.",
      workoutType: "FARTLEK",
      defaultEnvironment: "STREET",
      estimatedDistanceKm: 6.5,
      estimatedDurationMin: 36,
      stages: FARTLEK_PYRAMID_STAGES,
    },
    {
      name: "Longão Progressivo 12 km",
      description: "Construção aeróbia com fechamento controlado mais firme.",
      workoutType: "LONG_RUN",
      defaultEnvironment: "STREET",
      estimatedDistanceKm: 12.0,
      estimatedDurationMin: 68,
      stages: LONG_12K_STAGES,
    },
    {
      name: "Esteira Subida Controlada 35 min",
      description: "Treino indoor com inclinação progressiva 1%–4% sem depender de GPS.",
      workoutType: "TREADMILL",
      defaultEnvironment: "TREADMILL",
      estimatedDistanceKm: 5.5,
      estimatedDurationMin: 35,
      stages: TREADMILL_HILL_35_STAGES,
    },
    {
      name: "Rodagem Regenerativa Z2",
      description: "Soltura leve entre sessões intensas.",
      workoutType: "RECOVERY",
      defaultEnvironment: "BOTH",
      estimatedDistanceKm: 5.0,
      estimatedDurationMin: 32,
      stages: RECOVERY_Z2_STAGES,
    },
  ];
  for (const tpl of templates) {
    const res = await upsertTemplate(trainerId, tpl);
    if (res.created) stats.templatesCreated += 1;
  }

  // 4. Calendário + Sessões + Feedbacks + Alertas (Lucas)
  const lucasSchedule: ScheduledSeedSpec[] = [
    {
      key: "lucas-m18-easy",
      offsetDays: -18,
      title: "Corrida Leve Aeróbia 5 km",
      goal: "Base aeróbia em ritmo confortável.",
      workoutType: "EASY_RUN",
      allowedEnvironment: "BOTH",
      status: "COMPLETED",
      targetDistanceKm: 5.0,
      estimatedDurationSec: 1750,
      targetPaceSecPerKm: 345,
      paceMinSecPerKm: 335,
      paceMaxSecPerKm: 360,
      intensityLabel: "Z2 leve",
      targetRpe: 5,
      stages: EASY_5K_STAGES,
      session: {
        environment: "STREET",
        distanceKm: 5.05,
        durationSeconds: 1742,
        rpe: 5,
        elevationGainM: 28,
        paceOffsetSec: -1,
        notes: "Corrida bem tranquila pela manhã no parque.",
        feedback: {
          difficultyLevel: "EASY",
          rpe: 5,
          completedAsPlanned: true,
          neededExtraWalk: false,
          paceDifficulty: false,
          feltDiscomfort: false,
          wantsTrainerContact: false,
          comment: "Respiração super controlada, parecia fácil manter o pace.",
          trainerReply: "Excelente controle de base! Segue firme no ciclo.",
        },
      },
    },
    {
      key: "lucas-m15-int800",
      offsetDays: -15,
      title: "Intervalado 4x800m",
      goal: "Desenvolver velocidade de cruzeiro acima do pace de 10 km.",
      workoutType: "INTERVAL",
      allowedEnvironment: "STREET",
      status: "COMPLETED",
      targetDistanceKm: 6.2,
      estimatedDurationSec: 2140,
      targetPaceSecPerKm: 315,
      paceMinSecPerKm: 272,
      paceMaxSecPerKm: 290,
      intensityLabel: "Z4 forte",
      targetRpe: 8,
      stages: INTERVAL_4X800_STAGES,
      session: {
        environment: "STREET",
        distanceKm: 6.25,
        durationSeconds: 2110,
        rpe: 8,
        elevationGainM: 34,
        paceOffsetSec: 2,
        notes: "Todos os tiros entre 4:35 e 4:44/km.",
        feedback: {
          difficultyLevel: "HARD",
          rpe: 8,
          completedAsPlanned: true,
          neededExtraWalk: false,
          paceDifficulty: false,
          feltDiscomfort: false,
          wantsTrainerContact: false,
          comment: "Último tiro exigiu bastante, mas fechei dentro da faixa.",
        },
      },
    },
    {
      key: "lucas-m12-tempo",
      offsetDays: -12,
      title: "Treino de Ritmo — Tempo Run 6 km",
      goal: "Sustentar limiar anaeróbio por 4 km contínuos.",
      workoutType: "TEMPO_RUN",
      allowedEnvironment: "STREET",
      status: "COMPLETED",
      targetDistanceKm: 6.0,
      estimatedDurationSec: 1860,
      targetPaceSecPerKm: 308,
      paceMinSecPerKm: 295,
      paceMaxSecPerKm: 310,
      intensityLabel: "Z3 limiar",
      targetRpe: 7,
      stages: TEMPO_6K_STAGES,
      kmTargets: TEMPO_6K_TARGETS,
      session: {
        environment: "STREET",
        distanceKm: 6.02,
        durationSeconds: 1848,
        rpe: 7,
        elevationGainM: 22,
        paceOffsetSec: -5,
        notes: "Bloco principal saiu um pouco mais rápido que o previsto.",
        feedback: {
          difficultyLevel: "MODERATE",
          rpe: 7,
          completedAsPlanned: true,
          neededExtraWalk: false,
          paceDifficulty: false,
          feltDiscomfort: false,
          wantsTrainerContact: false,
          comment: "Me senti solto e acelerei um pouco no km 4 e 5.",
          trainerReply: "Ótima sensação! Só evite acelerar além do alvo para preservar recuperação para o longão.",
        },
      },
    },
    {
      key: "lucas-m10-missed",
      offsetDays: -10,
      title: "Regenerativo Soltura 4 km",
      goal: "Recuperação ativa pós-tempo run.",
      workoutType: "RECOVERY",
      allowedEnvironment: "BOTH",
      status: "MISSED",
      targetDistanceKm: 4.0,
      estimatedDurationSec: 1520,
      targetPaceSecPerKm: 380,
      intensityLabel: "Z1/Z2",
      targetRpe: 4,
      stages: RECOVERY_Z2_STAGES,
    },
    {
      key: "lucas-m9-treadmill",
      offsetDays: -9,
      title: "Esteira Inclinada — Força Aeróbia",
      goal: "Trabalhar resistência muscular de corrida sem impacto excessivo.",
      workoutType: "TREADMILL",
      allowedEnvironment: "TREADMILL",
      status: "COMPLETED",
      targetDistanceKm: 5.0,
      estimatedDurationSec: 1800,
      targetPaceSecPerKm: 360,
      intensityLabel: "Z3 força aeróbia",
      targetRpe: 7,
      stages: TREADMILL_INCLINE_STAGES,
      session: {
        environment: "TREADMILL",
        distanceKm: 4.72,
        durationSeconds: 1800,
        rpe: 7,
        treadmillSpeedKmH: 10.0,
        treadmillInclinePct: 3.0,
        paceOffsetSec: 0,
        notes: "Feito na academia — 20 min firmes em inclinação 3%.",
        feedback: {
          difficultyLevel: "MODERATE",
          rpe: 7,
          completedAsPlanned: true,
          neededExtraWalk: false,
          paceDifficulty: false,
          feltDiscomfort: false,
          wantsTrainerContact: false,
          comment: "Inclinação pegou bem a panturrilha no bom sentido, ritmo consistente.",
        },
      },
    },
    {
      key: "lucas-m6-fartlek",
      offsetDays: -6,
      title: "Fartlek Livre no Parque 35 min",
      goal: "Alternância de estímulos aeróbio e anaeróbio.",
      workoutType: "FARTLEK",
      allowedEnvironment: "STREET",
      status: "COMPLETED",
      targetDistanceKm: 6.4,
      estimatedDurationSec: 2100,
      targetPaceSecPerKm: 325,
      intensityLabel: "Z2/Z4 variado",
      targetRpe: 7,
      stages: FARTLEK_STAGES,
      session: {
        environment: "STREET",
        distanceKm: 6.48,
        durationSeconds: 2075,
        rpe: 7,
        elevationGainM: 41,
        paceOffsetSec: 3,
        notes: "Ótimo encaixe nas acelerações de 2 min.",
        feedback: {
          difficultyLevel: "MODERATE",
          rpe: 7,
          completedAsPlanned: true,
          neededExtraWalk: false,
          paceDifficulty: false,
          feltDiscomfort: false,
          wantsTrainerContact: false,
          comment: "Treino divertido, tempo passou rápido.",
        },
      },
    },
    {
      key: "lucas-m5-sprints-partial",
      offsetDays: -5,
      title: "Tiros Curtos 8x400m",
      goal: "Estímulo neuromuscular e economia de corrida.",
      workoutType: "SPRINTS",
      allowedEnvironment: "STREET",
      status: "PARTIAL",
      targetDistanceKm: 5.8,
      estimatedDurationSec: 2220,
      targetPaceSecPerKm: 310,
      paceMinSecPerKm: 255,
      paceMaxSecPerKm: 270,
      intensityLabel: "Z5 intenso",
      targetRpe: 9,
      stages: SPRINTS_8X400_STAGES,
      session: {
        environment: "STREET",
        distanceKm: 3.9,
        durationSeconds: 1520,
        rpe: 9,
        elevationGainM: 12,
        paceOffsetSec: 8,
        partialRatio: 0.65,
        notes: "Parei após o 5º tiro por desconforto leve na panturrilha direita.",
        feedback: {
          difficultyLevel: "VERY_HARD",
          rpe: 9,
          completedAsPlanned: false,
          neededExtraWalk: true,
          paceDifficulty: true,
          feltDiscomfort: true,
          wantsTrainerContact: true,
          comment: "Senti panturrilha um pouco pesada nos últimos tiros, podemos ajustar o volume?",
        },
      },
    },
    {
      key: "lucas-m3-long10k",
      offsetDays: -3,
      title: "Longão Progressivo 10 km",
      goal: "Evoluir resistência de longa duração com negative split.",
      workoutType: "LONG_RUN",
      allowedEnvironment: "STREET",
      status: "COMPLETED",
      targetDistanceKm: 10.0,
      estimatedDurationSec: 3260,
      targetPaceSecPerKm: 326,
      paceMinSecPerKm: 300,
      paceMaxSecPerKm: 350,
      intensityLabel: "Z2 → Z3",
      targetRpe: 7,
      stages: LONG_10K_STAGES,
      kmTargets: LONG_10K_TARGETS,
      session: {
        environment: "STREET",
        distanceKm: 10.12,
        durationSeconds: 3238,
        rpe: 7,
        elevationGainM: 68,
        paceOffsetSec: -2,
        notes: "Fechou os 10 km em 53:58 com os últimos 3 km abaixo de 5:15/km!",
        feedback: {
          difficultyLevel: "HARD",
          rpe: 7,
          completedAsPlanned: true,
          neededExtraWalk: false,
          paceDifficulty: false,
          feltDiscomfort: false,
          wantsTrainerContact: false,
          comment: "Panturrilha respondeu muito bem depois de 2 dias soltos. Feliz com o negative split!",
        },
      },
    },
    {
      key: "lucas-m1-rest",
      offsetDays: -1,
      title: "Dia de Descanso e Recuperação",
      goal: "Supercompensação pós-longão.",
      workoutType: "RECOVERY",
      allowedEnvironment: "BOTH",
      status: "REST",
      isRestDay: true,
      targetDistanceKm: null,
      estimatedDurationSec: null,
      targetPaceSecPerKm: null,
      stages: [],
      notes: "Foco em sono, hidratação e mobilidade leve.",
    },
    {
      key: "lucas-0-today-int",
      offsetDays: 0,
      title: "Intervalado 4x1000m — Ritmo de Prova 10 km",
      goal: "Simular o ritmo alvo de 4:45/km nos blocos de 1 km com recuperação ativa.",
      workoutType: "INTERVAL",
      allowedEnvironment: "BOTH",
      status: "SCHEDULED",
      targetDistanceKm: 7.5,
      estimatedDurationSec: 2460,
      targetPaceSecPerKm: 312,
      paceMinSecPerKm: 278,
      paceMaxSecPerKm: 295,
      intensityLabel: "Z4 forte",
      targetRpe: 8,
      stages: INTERVAL_4X1000_STAGES,
      kmTargets: INTERVAL_4X1000_KM_TARGETS,
      notes: "Pode ser realizado na rua (GPS) ou esteira (12,6 km/h nos tiros / 9,0 km/h na recuperação).",
    },
    {
      key: "lucas-p1-treadmill",
      offsetDays: 1,
      title: "Esteira Progressiva 30 min",
      goal: "Ajustar velocidade e inclinação progressivamente em ambiente controlado.",
      workoutType: "TREADMILL",
      allowedEnvironment: "TREADMILL",
      status: "SCHEDULED",
      targetDistanceKm: 5.4,
      estimatedDurationSec: 1800,
      targetPaceSecPerKm: 333,
      intensityLabel: "Z2 → Z4",
      targetRpe: 7,
      stages: TREADMILL_PROGRESSIVE_STAGES,
      notes: "Siga as indicações de velocidade (km/h) e inclinação em cada bloco.",
    },
    {
      key: "lucas-p2-rest",
      offsetDays: 2,
      title: "Descanso Ativo / Mobilidade",
      goal: "Recuperação articular e alongamento.",
      workoutType: "WALK",
      allowedEnvironment: "BOTH",
      status: "REST",
      isRestDay: true,
      targetDistanceKm: null,
      estimatedDurationSec: null,
      targetPaceSecPerKm: null,
      stages: [],
      notes: "Caminhada leve opcional de 20 min.",
    },
    {
      key: "lucas-p3-prog7k",
      offsetDays: 3,
      title: "Progressivo 7 km por Quilômetro",
      goal: "Começar confortável e acelerar a cada quilômetro até ritmo de prova.",
      workoutType: "PROGRESSIVE",
      allowedEnvironment: "STREET",
      status: "SCHEDULED",
      targetDistanceKm: 7.0,
      estimatedDurationSec: 2212,
      targetPaceSecPerKm: 316,
      paceMinSecPerKm: 282,
      paceMaxSecPerKm: 355,
      intensityLabel: "Z2 → Z4",
      targetRpe: 7,
      stages: PROGRESSIVE_7K_STAGES,
      kmTargets: PROGRESSIVE_7K_TARGETS,
    },
    {
      key: "lucas-p5-hills",
      offsetDays: 5,
      title: "Treinamento em Subida 6x300m",
      goal: "Potência de passada e força de panturrilha/glúteos.",
      workoutType: "HILL_TRAINING",
      allowedEnvironment: "STREET",
      status: "SCHEDULED",
      targetDistanceKm: 5.5,
      estimatedDurationSec: 2040,
      targetPaceSecPerKm: 345,
      intensityLabel: "Z4 força",
      targetRpe: 8,
      stages: HILL_6X300_STAGES,
    },
    {
      key: "lucas-p7-locked-12k",
      offsetDays: 7,
      title: "Longão Preparatório 12 km",
      goal: "Expandir volume semanal em direção aos 12 km contínuos.",
      workoutType: "LONG_RUN",
      allowedEnvironment: "STREET",
      status: "LOCKED",
      lockedUntilOffset: 5,
      targetDistanceKm: 12.0,
      estimatedDurationSec: 4080,
      targetPaceSecPerKm: 332,
      intensityLabel: "Z2/Z3",
      targetRpe: 7,
      stages: LONG_12K_STAGES,
      notes: "Liberado pelo treinador 2 dias antes da execução.",
    },
    {
      key: "lucas-p9-locked-sim",
      offsetDays: 9,
      title: "Simulação de Prova 5 km",
      goal: "Teste controlado de ritmo para calibração da meta dos 10 km.",
      workoutType: "RACE_SIMULATION",
      allowedEnvironment: "STREET",
      status: "LOCKED",
      lockedUntilOffset: 8,
      targetDistanceKm: 7.5,
      estimatedDurationSec: 2350,
      targetPaceSecPerKm: 290,
      paceMinSecPerKm: 282,
      paceMaxSecPerKm: 298,
      intensityLabel: "Z4 prova",
      targetRpe: 8,
      stages: RACE_SIM_5K_STAGES,
      notes: "Liberado na véspera pelo treinador.",
    },
  ];

  // Calendário Mariana (secundária)
  const marianaSchedule: ScheduledSeedSpec[] = marianaId
    ? [
        {
          key: "mari-m7-walk",
          offsetDays: -7,
          title: "Caminhada Ativa 30 min",
          goal: "Adaptação cardiovascular inicial.",
          workoutType: "WALK",
          allowedEnvironment: "BOTH",
          status: "COMPLETED",
          targetDistanceKm: 2.8,
          estimatedDurationSec: 1800,
          targetPaceSecPerKm: 640,
          stages: MARIANA_WALK_STAGES,
          session: {
            environment: "STREET",
            distanceKm: 2.85,
            durationSeconds: 1790,
            rpe: 3,
            elevationGainM: 10,
            paceOffsetSec: 0,
            notes: "Caminhada agradável no final da tarde.",
            feedback: {
              difficultyLevel: "EASY",
              rpe: 3,
              completedAsPlanned: true,
              neededExtraWalk: false,
              paceDifficulty: false,
              feltDiscomfort: false,
              wantsTrainerContact: false,
              comment: "Super confortável!",
            },
          },
        },
        {
          key: "mari-m3-easy",
          offsetDays: -3,
          title: "Corrida + Caminhada 4 km",
          goal: "Evolução segura dos blocos corridos.",
          workoutType: "EASY_RUN",
          allowedEnvironment: "STREET",
          status: "COMPLETED",
          targetDistanceKm: 4.0,
          estimatedDurationSec: 1890,
          targetPaceSecPerKm: 470,
          stages: MARIANA_BEGINNER_STAGES,
          session: {
            environment: "STREET",
            distanceKm: 3.95,
            durationSeconds: 1870,
            rpe: 5,
            elevationGainM: 15,
            paceOffsetSec: 2,
            notes: "Consegui manter todos os 5 blocos de trote.",
            feedback: {
              difficultyLevel: "MODERATE",
              rpe: 5,
              completedAsPlanned: true,
              neededExtraWalk: false,
              paceDifficulty: false,
              feltDiscomfort: false,
              wantsTrainerContact: false,
              comment: "Fiquei cansada só no último bloco, mas deu certo!",
            },
          },
        },
        {
          key: "mari-0-cont",
          offsetDays: 0,
          title: "Corrida Contínua Leve 3,5 km",
          goal: "Primeiro bloco contínuo de 3 km.",
          workoutType: "CONTINUOUS",
          allowedEnvironment: "BOTH",
          status: "SCHEDULED",
          targetDistanceKm: 3.5,
          estimatedDurationSec: 1785,
          targetPaceSecPerKm: 395,
          stages: MARIANA_CONTINUOUS_STAGES,
        },
        {
          key: "mari-p2-tm",
          offsetDays: 2,
          title: "Esteira Leve 25 min",
          goal: "Rodagem leve em ambiente interno.",
          workoutType: "TREADMILL",
          allowedEnvironment: "TREADMILL",
          status: "SCHEDULED",
          targetDistanceKm: 3.0,
          estimatedDurationSec: 1500,
          targetPaceSecPerKm: 450,
          stages: MARIANA_TREADMILL_STAGES,
        },
      ]
    : [];

  async function seedScheduleForStudent(
    studentId: string,
    prescriptionId: string,
    groupId: string,
    cycleName: string,
    items: ScheduledSeedSpec[],
  ) {
    for (const item of items) {
      const scheduledDate = addDaysToLocalDate(today, item.offsetDays);
      let sw = await db.runningScheduledWorkout.findFirst({
        where: { studentId, scheduledDate, title: item.title },
      });

      if (!sw) {
        sw = await db.runningScheduledWorkout.create({
          data: {
            trainerId,
            studentId,
            groupId,
            prescriptionId,
            cycleName,
            title: item.title,
            goal: item.goal,
            scheduledDate,
            lockedUntilDate:
              item.lockedUntilOffset !== undefined
                ? addDaysToLocalDate(today, item.lockedUntilOffset)
                : null,
            rescheduleAllowed: !item.isRestDay && item.status !== "LOCKED",
            workoutType: item.workoutType,
            allowedEnvironment: item.allowedEnvironment,
            targetDistanceKm: item.targetDistanceKm,
            estimatedDurationSec: item.estimatedDurationSec,
            targetPaceSecPerKm: item.targetPaceSecPerKm,
            paceMinSecPerKm: item.paceMinSecPerKm ?? null,
            paceMaxSecPerKm: item.paceMaxSecPerKm ?? null,
            intensityLabel: item.intensityLabel ?? null,
            targetRpe: item.targetRpe ?? null,
            stagesJson: item.stages as unknown as Prisma.InputJsonValue,
            kmTargetsJson: (item.kmTargets ?? []) as unknown as Prisma.InputJsonValue,
            notes: item.notes ?? null,
            status: item.status,
            isRestDay: Boolean(item.isRestDay),
          },
        });
        stats.scheduledCreated += 1;
      }

      if (!item.session) continue;

      const uuid = `${TAG}-sess-${item.key}`;
      let sess = await db.runningSession.findUnique({ where: { clientSessionUuid: uuid } });
      const startedAt = utcFromLocal(scheduledDate, 6, 30);
      const finishedAt = new Date(startedAt.getTime() + item.session.durationSeconds * 1000);

      if (!sess) {
        const expanded = expandStages(item.stages);
        const executed = buildExecutedStages(
          item.stages,
          item.session.paceOffsetSec,
          item.session.partialRatio,
        );
        const plannedVsActual = comparePlannedVsActual(expanded, executed);
        const isStreet = item.session.environment === "STREET";
        const routePoints = isStreet
          ? buildIbirapueraRoute(item.session.distanceKm, item.session.durationSeconds, startedAt.getTime())
          : null;
        const splits = buildSplits(item.session.distanceKm, item.session.durationSeconds, item.kmTargets);

        sess = await db.runningSession.create({
          data: {
            trainerId,
            studentId,
            prescriptionId,
            scheduledWorkoutId: sw.id,
            localDate: scheduledDate,
            environment: item.session.environment,
            workoutType: item.workoutType,
            dataSource: isStreet ? "APP_GPS" : "APP_TIMER",
            status: "COMPLETED",
            distanceKm: item.session.distanceKm,
            durationSeconds: item.session.durationSeconds,
            activeDurationSeconds: item.session.durationSeconds,
            movingDurationSeconds: Math.max(0, item.session.durationSeconds - 24),
            pausedDurationSeconds: 24,
            startedAt,
            finishedAt,
            treadmillSpeedKmH: isStreet ? null : (item.session.treadmillSpeedKmH ?? null),
            treadmillInclinePct: isStreet ? null : (item.session.treadmillInclinePct ?? null),
            elevationGainM: isStreet ? (item.session.elevationGainM ?? null) : null,
            routePointsJson: routePoints ? (routePoints as unknown as Prisma.InputJsonValue) : undefined,
            splitsJson: splits as unknown as Prisma.InputJsonValue,
            stageTimesJson: stageBreakdownFromExpanded(
              item.stages,
              item.session.partialRatio ?? 1,
            ) as Prisma.InputJsonValue,
            plannedVsActualJson: plannedVsActual as unknown as Prisma.InputJsonValue,
            physiologicalJson: undefined,
            biomechanicsJson: undefined,
            dataQualityFlag: item.session.partialRatio ? "PARTIAL" : "COMPLETE",
            dataReliabilityFlag: "VERIFIED",
            rpe: item.session.rpe,
            feedbackComment: item.session.feedback?.comment ?? null,
            notes: item.session.notes,
            shareWithNutritionist: true,
            clientSessionUuid: uuid,
          },
        });
        stats.sessionsCreated += 1;
      }

      if (item.session.feedback) {
        const fbData = item.session.feedback;
        const fb = await db.runningSessionFeedback.upsert({
          where: { sessionId: sess.id },
          update: {},
          create: {
            sessionId: sess.id,
            studentId,
            trainerId,
            difficultyLevel: fbData.difficultyLevel,
            rpe: fbData.rpe,
            completedAsPlanned: fbData.completedAsPlanned,
            neededExtraWalk: fbData.neededExtraWalk,
            paceDifficulty: fbData.paceDifficulty,
            feltDiscomfort: fbData.feltDiscomfort,
            wantsTrainerContact: fbData.wantsTrainerContact,
            comment: fbData.comment,
            trainerReply: fbData.trainerReply ?? null,
            trainerRepliedAt: fbData.trainerReply ? new Date(finishedAt.getTime() + 3600_000) : null,
          },
        });
        stats.feedbacksUpserted += 1;

        // Criar alertas realistas apenas para a sessão parcial/muito difícil de Lucas
        if (item.key === "lucas-m5-sprints-partial") {
          const alertDefs: Array<{
            alertType: "VERY_HARD_RUN" | "DISCOMFORT_REPORTED" | "CONTACT_REQUESTED";
            severity: string;
            reason: string;
          }> = [
            {
              alertType: "VERY_HARD_RUN",
              severity: "HIGH",
              reason: "Aluno classificou 'Tiros Curtos 8x400m' como Muito difícil (RPE 9/10) e encerrou parcialmente.",
            },
            {
              alertType: "DISCOMFORT_REPORTED",
              severity: "HIGH",
              reason: "Desconforto relatado pelo aluno durante os tiros (panturrilha direita).",
            },
            {
              alertType: "CONTACT_REQUESTED",
              severity: "WARNING",
              reason: "Aluno solicitou contato do treinador para ajustar volume.",
            },
          ];
          for (const ad of alertDefs) {
            const existsAlert = await db.runningAlert.findFirst({
              where: { studentId, sessionId: sess.id, alertType: ad.alertType },
            });
            if (!existsAlert) {
              await db.runningAlert.create({
                data: {
                  trainerId,
                  studentId,
                  sessionId: sess.id,
                  feedbackId: fb.id,
                  alertType: ad.alertType,
                  severity: ad.severity,
                  reason: ad.reason,
                },
              });
              stats.alertsCreated += 1;
            }
          }
        }

        // Alerta histórico já resolvido para o Tempo Run
        if (item.key === "lucas-m12-tempo") {
          const existsAlert = await db.runningAlert.findFirst({
            where: { studentId, sessionId: sess.id, alertType: "PACE_OUT_OF_RANGE" },
          });
          if (!existsAlert) {
            await db.runningAlert.create({
              data: {
                trainerId,
                studentId,
                sessionId: sess.id,
                feedbackId: fb.id,
                alertType: "PACE_OUT_OF_RANGE",
                severity: "INFO",
                reason: "Ritmo médio ligeiramente abaixo da faixa mínima prescrita no bloco principal.",
                resolvedAt: new Date(finishedAt.getTime() + 7200_000),
                resolvedByUserId: trainerUser!.id,
              },
            });
            stats.alertsCreated += 1;
          }
        }
      }
    }
  }

  await seedScheduleForStudent(
    lucasId,
    lucasPresc.prescription.id,
    g1.group.id,
    "Ciclo 10 km Sub-50 — Mês 1",
    lucasSchedule,
  );

  if (marianaId && marianaPrescId) {
    await seedScheduleForStudent(
      marianaId,
      marianaPrescId,
      g2.group.id,
      "Iniciação 5 km — Mês 1",
      marianaSchedule,
    );
  }

  // 5. Provas-alvo (RunningRaceGoal)
  const raceGoals: Array<{
    studentId: string;
    raceName: string;
    raceDate: string;
    distanceKm: number;
    category: string;
    objective: string;
    targetTimeSeconds: number;
    prepStartDate: string;
    notes: string;
    paceStrategyJson: RunningKmTargetSpec[];
  }> = [
    {
      studentId: lucasId,
      raceName: "Corrida Internacional 10 km — Etapa Primavera",
      raceDate: addDaysToLocalDate(today, 42),
      distanceKm: 10,
      category: "10K",
      objective: "Sub-49:00 (pace médio 4:54/km)",
      targetTimeSeconds: 2940,
      prepStartDate: addDaysToLocalDate(today, -21),
      notes: "Prova principal do ciclo. Estratégia conservadora nos 3 primeiros km.",
      paceStrategyJson: [
        { kmNumber: 1, targetPaceSecPerKm: 302, paceMinSecPerKm: 296, paceMaxSecPerKm: 308, notes: "Saída sem queimar" },
        { kmNumber: 5, targetPaceSecPerKm: 295, paceMinSecPerKm: 290, paceMaxSecPerKm: 300, notes: "Cruzeiro + hidratação" },
        { kmNumber: 8, targetPaceSecPerKm: 290, paceMinSecPerKm: 285, paceMaxSecPerKm: 295, notes: "Progressão" },
        { kmNumber: 10, targetPaceSecPerKm: 282, paceMinSecPerKm: 275, paceMaxSecPerKm: 290, notes: "Sprint final" },
      ],
    },
    {
      studentId: lucasId,
      raceName: "Meia Maratona da Cidade 21 km",
      raceDate: addDaysToLocalDate(today, 115),
      distanceKm: 21.1,
      category: "21K",
      objective: "Sub-1h53 (pace médio 5:21/km)",
      targetTimeSeconds: 6780,
      prepStartDate: addDaysToLocalDate(today, 45),
      notes: "Início do ciclo específico após os 10 km de Primavera.",
      paceStrategyJson: [
        { kmNumber: 1, targetPaceSecPerKm: 332, paceMinSecPerKm: 325, paceMaxSecPerKm: 340, notes: "Aquecimento natural" },
        { kmNumber: 10, targetPaceSecPerKm: 322, paceMinSecPerKm: 316, paceMaxSecPerKm: 328, notes: "Metade controlada" },
        { kmNumber: 18, targetPaceSecPerKm: 315, paceMinSecPerKm: 308, paceMaxSecPerKm: 322, notes: "Fechamento firme" },
      ],
    },
    ...(marianaId
      ? [
          {
            studentId: marianaId,
            raceName: "Circuito das Estações 5 km",
            raceDate: addDaysToLocalDate(today, 35),
            distanceKm: 5,
            category: "5K",
            objective: "Completar 5 km contínuos abaixo de 31:00",
            targetTimeSeconds: 1860,
            prepStartDate: addDaysToLocalDate(today, -14),
            notes: "Foco em regularidade e prazer na prova.",
            paceStrategyJson: [],
          },
        ]
      : []),
  ];

  for (const rg of raceGoals) {
    const existing = await db.runningRaceGoal.findFirst({
      where: { studentId: rg.studentId, raceName: rg.raceName },
    });
    if (!existing) {
      await db.runningRaceGoal.create({
        data: {
          trainerId,
          studentId: rg.studentId,
          raceName: rg.raceName,
          raceDate: rg.raceDate,
          distanceKm: rg.distanceKm,
          category: rg.category,
          objective: rg.objective,
          targetTimeSeconds: rg.targetTimeSeconds,
          prepStartDate: rg.prepStartDate,
          notes: rg.notes,
          paceStrategyJson: rg.paceStrategyJson as unknown as Prisma.InputJsonValue,
          isActive: true,
          approvedByTrainer: true,
        },
      });
      stats.racesCreated += 1;
    }
  }

  console.log(JSON.stringify({ ok: true, today, stats }, null, 2));
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("[SEED_RUNNING_PRO_DEMO_ERROR]", err);
    process.exit(1);
  });
