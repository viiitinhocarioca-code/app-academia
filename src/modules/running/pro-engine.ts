import {
  computePaceSecPerKm,
  formatPace,
  type RunningExecutedStageInput,
  type RunningExternalImportInput,
  type RunningKmTargetSpec,
  type RunningStageComparisonDTO,
  type RunningStageSpec,
  type RunningStageTimesBreakdown,
  type RunningStageType,
} from "./contracts";

export interface ExpandedRunningStage {
  stageIndex: number;
  stageId: string;
  type: RunningStageType;
  label: string;
  repetitionNumber: number;
  totalRepetitions: number;
  durationSeconds: number | null;
  distanceKm: number | null;
  targetPaceSecPerKm: number | null;
  paceMinSecPerKm: number | null;
  paceMaxSecPerKm: number | null;
  targetSpeedKmH: number | null;
  inclinePct: number | null;
  rpe: number | null;
  notes: string | null;
  isDistanceEstimated: boolean;
  isDurationEstimated: boolean;
}

export interface PrescriptionSummaryResult {
  totalBlocks: number;
  totalExpandedSteps: number;
  totalRepetitions: number;
  mandatoryDistanceKm: number;
  estimatedDistanceKm: number;
  totalDistanceKm: number | null;
  mandatoryDurationSec: number;
  estimatedDurationSec: number;
  totalDurationSec: number | null;
  /** Calculado EXCLUSIVAMENTE por tempo total comparável / distância total comparável */
  weightedAvgPaceSecPerKm: number | null;
  equivalentTreadmillSpeedKmH: number | null;
  hasTimeOnlyWithoutPace: boolean;
  byModality: RunningStageTimesBreakdown;
  distanceByModalityKm: {
    warmupKm: number;
    walkKm: number;
    runKm: number;
    sprintKm: number;
    recoveryKm: number;
    restKm: number;
    cooldownKm: number;
  };
  warnings: string[];
  expandedStages: ExpandedRunningStage[];
}

export function paceToSpeedKmH(paceSecPerKm: number | null | undefined): number | null {
  if (!paceSecPerKm || !Number.isFinite(paceSecPerKm) || paceSecPerKm <= 0) {
    return null;
  }
  return Number((3600 / paceSecPerKm).toFixed(2));
}

export function speedKmHToPace(speedKmH: number | null | undefined): number | null {
  if (!speedKmH || !Number.isFinite(speedKmH) || speedKmH <= 0) {
    return null;
  }
  return Math.round(3600 / speedKmH);
}

function resolveStageDistanceKm(stage: RunningStageSpec): number | null {
  if (typeof stage.distanceKm === "number" && Number.isFinite(stage.distanceKm) && stage.distanceKm > 0) {
    return Number(stage.distanceKm.toFixed(4));
  }
  if (
    typeof stage.distanceMeters === "number" &&
    Number.isFinite(stage.distanceMeters) &&
    stage.distanceMeters > 0
  ) {
    return Number((stage.distanceMeters / 1000).toFixed(4));
  }
  return null;
}

function resolveStagePaceSec(stage: RunningStageSpec): number | null {
  if (
    typeof stage.targetPaceSecPerKm === "number" &&
    Number.isFinite(stage.targetPaceSecPerKm) &&
    stage.targetPaceSecPerKm > 0
  ) {
    return Math.round(stage.targetPaceSecPerKm);
  }
  if (typeof stage.targetSpeedKmH === "number" && stage.targetSpeedKmH > 0) {
    return speedKmHToPace(stage.targetSpeedKmH);
  }
  return null;
}

/**
 * Expande blocos e grupos repetidos (ex.: repetir N× [corrida + tiro + recuperação])
 * em uma timeline sequencial pronta para execução guiada e comparação planejado × realizado.
 */
export function expandStages(stages: RunningStageSpec[]): ExpandedRunningStage[] {
  const expanded: ExpandedRunningStage[] = [];
  let i = 0;

  while (i < stages.length) {
    const current = stages[i];
    if (current.groupId && (current.repeatGroupCount ?? 1) > 1) {
      const gid = current.groupId;
      const repeatCount = Math.min(30, Math.max(1, Math.floor(current.repeatGroupCount ?? 1)));
      const groupItems: RunningStageSpec[] = [];
      while (i < stages.length && stages[i].groupId === gid) {
        groupItems.push(stages[i]);
        i += 1;
      }
      for (let rep = 1; rep <= repeatCount; rep++) {
        for (const item of groupItems) {
          pushSingleStage(expanded, item, rep, repeatCount);
        }
      }
    } else {
      const reps = Math.min(30, Math.max(1, Math.floor(current.repetitions ?? 1)));
      for (let rep = 1; rep <= reps; rep++) {
        pushSingleStage(expanded, current, rep, reps);
        // Se a etapa define recoverySeconds embutido (formato legado), expande etapa de recuperação
        if (current.recoverySeconds && current.recoverySeconds > 0 && rep < reps) {
          expanded.push({
            stageIndex: expanded.length,
            stageId: `${current.id}-rec-${rep}`,
            type: "RECOVERY",
            label: "Recuperação",
            repetitionNumber: rep,
            totalRepetitions: reps,
            durationSeconds: Math.round(current.recoverySeconds),
            distanceKm: null,
            targetPaceSecPerKm: null,
            paceMinSecPerKm: null,
            paceMaxSecPerKm: null,
            targetSpeedKmH: null,
            inclinePct: null,
            rpe: null,
            notes: null,
            isDistanceEstimated: false,
            isDurationEstimated: false,
          });
        }
      }
      i += 1;
    }
  }

  return expanded;
}

function pushSingleStage(
  expanded: ExpandedRunningStage[],
  stage: RunningStageSpec,
  rep: number,
  totalReps: number,
) {
  const explicitDist = resolveStageDistanceKm(stage);
  const explicitDur =
    typeof stage.durationSeconds === "number" &&
    Number.isFinite(stage.durationSeconds) &&
    stage.durationSeconds > 0
      ? Math.round(stage.durationSeconds)
      : null;
  const paceSec = resolveStagePaceSec(stage);
  const speedKmH =
    typeof stage.targetSpeedKmH === "number" && stage.targetSpeedKmH > 0
      ? Number(stage.targetSpeedKmH.toFixed(2))
      : paceToSpeedKmH(paceSec);

  // Regra estrita: nunca inventar distância para etapa somente por tempo sem pace/velocidade!
  let finalDist = explicitDist;
  let finalDur = explicitDur;
  let isDistEst = false;
  let isDurEst = false;

  if (finalDist === null && finalDur !== null && paceSec !== null) {
    finalDist = Number((finalDur / paceSec).toFixed(4));
    isDistEst = true;
  } else if (finalDur === null && finalDist !== null && paceSec !== null) {
    finalDur = Math.round(finalDist * paceSec);
    isDurEst = true;
  }

  expanded.push({
    stageIndex: expanded.length,
    stageId: stage.id,
    type: stage.type,
    label: stage.label,
    repetitionNumber: rep,
    totalRepetitions: totalReps,
    durationSeconds: finalDur,
    distanceKm: finalDist,
    targetPaceSecPerKm: paceSec,
    paceMinSecPerKm: stage.paceMinSecPerKm ?? null,
    paceMaxSecPerKm: stage.paceMaxSecPerKm ?? null,
    targetSpeedKmH: speedKmH,
    inclinePct:
      typeof stage.inclinePct === "number" && Number.isFinite(stage.inclinePct)
        ? stage.inclinePct
        : null,
    rpe: typeof stage.rpe === "number" && Number.isFinite(stage.rpe) ? stage.rpe : null,
    notes: stage.notes?.trim() || null,
    isDistanceEstimated: isDistEst,
    isDurationEstimated: isDurEst,
  });
}

function addModalityTime(
  breakdown: RunningStageTimesBreakdown,
  type: RunningStageType,
  sec: number,
) {
  if (sec <= 0) return;
  switch (type) {
    case "WARMUP":
      breakdown.warmupSec += sec;
      break;
    case "WALK":
      breakdown.walkSec += sec;
      break;
    case "RUN":
      breakdown.runSec += sec;
      break;
    case "SPRINT":
    case "INTERVAL":
      breakdown.sprintSec += sec;
      break;
    case "ACTIVE_RECOVERY":
    case "RECOVERY":
      breakdown.recoverySec += sec;
      break;
    case "REST":
      breakdown.restSec += sec;
      break;
    case "COOLDOWN":
      breakdown.cooldownSec += sec;
      break;
  }
}

function addModalityDistance(
  breakdown: PrescriptionSummaryResult["distanceByModalityKm"],
  type: RunningStageType,
  km: number,
) {
  if (km <= 0) return;
  switch (type) {
    case "WARMUP":
      breakdown.warmupKm += km;
      break;
    case "WALK":
      breakdown.walkKm += km;
      break;
    case "RUN":
      breakdown.runKm += km;
      break;
    case "SPRINT":
    case "INTERVAL":
      breakdown.sprintKm += km;
      break;
    case "ACTIVE_RECOVERY":
    case "RECOVERY":
      breakdown.recoveryKm += km;
      break;
    case "REST":
      breakdown.restKm += km;
      break;
    case "COOLDOWN":
      breakdown.cooldownKm += km;
      break;
  }
}

/**
 * Motor determinístico de cálculo da prescrição.
 * - Pace médio ponderado = tempo comparável total / distância comparável total.
 * - Jamais inventa distância para blocos apenas por tempo sem ritmo/velocidade.
 * - Sinaliza incompatibilidades antes da publicação.
 */
export function calculatePrescriptionSummary(input: {
  stages: RunningStageSpec[];
  kmTargets?: RunningKmTargetSpec[];
  targetDistanceKm?: number | null;
  targetPaceSecPerKm?: number | null;
}): PrescriptionSummaryResult {
  const warnings: string[] = [];
  const expanded = expandStages(input.stages);

  for (const s of input.stages) {
    const hasDist = resolveStageDistanceKm(s) !== null;
    const hasDur = typeof s.durationSeconds === "number" && s.durationSeconds > 0;
    if (!hasDist && !hasDur) {
      warnings.push(`A etapa "${s.label}" não possui duração nem distância definida.`);
    }
    if (
      s.paceMinSecPerKm &&
      s.paceMaxSecPerKm &&
      s.paceMinSecPerKm > s.paceMaxSecPerKm
    ) {
      warnings.push(
        `Na etapa "${s.label}", o pace mínimo (${formatPace(s.paceMinSecPerKm)}) é mais lento que o máximo (${formatPace(s.paceMaxSecPerKm)}).`,
      );
    }
    if (s.repetitions !== undefined && (s.repetitions < 1 || s.repetitions > 30)) {
      warnings.push(`A etapa "${s.label}" possui número de repetições fora do limite (1 a 30).`);
    }
  }

  let mandatoryDist = 0;
  let estimatedDist = 0;
  let mandatoryDur = 0;
  let estimatedDur = 0;
  let comparableDist = 0;
  let comparableDur = 0;
  let hasTimeOnlyWithoutPace = false;

  const byModality: RunningStageTimesBreakdown = {
    warmupSec: 0,
    walkSec: 0,
    runSec: 0,
    sprintSec: 0,
    recoverySec: 0,
    restSec: 0,
    cooldownSec: 0,
  };
  const distanceByModalityKm = {
    warmupKm: 0,
    walkKm: 0,
    runKm: 0,
    sprintKm: 0,
    recoveryKm: 0,
    restKm: 0,
    cooldownKm: 0,
  };

  for (const step of expanded) {
    if (step.durationSeconds !== null) {
      if (step.isDurationEstimated) {
        estimatedDur += step.durationSeconds;
      } else {
        mandatoryDur += step.durationSeconds;
      }
      addModalityTime(byModality, step.type, step.durationSeconds);
    }

    if (step.distanceKm !== null) {
      if (step.isDistanceEstimated) {
        estimatedDist += step.distanceKm;
      } else {
        mandatoryDist += step.distanceKm;
      }
      addModalityDistance(distanceByModalityKm, step.type, step.distanceKm);
    } else if (step.durationSeconds !== null && step.type !== "REST") {
      hasTimeOnlyWithoutPace = true;
    }

    if (
      step.distanceKm !== null &&
      step.distanceKm > 0 &&
      step.durationSeconds !== null &&
      step.durationSeconds > 0
    ) {
      comparableDist += step.distanceKm;
      comparableDur += step.durationSeconds;
    }
  }

  const totalDistRaw = mandatoryDist + estimatedDist;
  const totalDurRaw = mandatoryDur + estimatedDur;

  const weightedAvgPace =
    comparableDist > 0 && comparableDur > 0
      ? Math.round(comparableDur / comparableDist)
      : input.targetPaceSecPerKm && input.targetPaceSecPerKm > 0
        ? Math.round(input.targetPaceSecPerKm)
        : null;

  // Alertas de conflito entre meta de distância, etapas e estratégia por km
  const kmTargets = input.kmTargets ?? [];
  if (kmTargets.length > 0 && totalDistRaw > 0) {
    const maxKm = Math.max(...kmTargets.map((k) => k.kmNumber));
    if (Math.abs(maxKm - totalDistRaw) > 0.5) {
      warnings.push(
        `A estratégia por km cobre ${maxKm} km, enquanto os blocos somam ${totalDistRaw.toFixed(2)} km.`,
      );
    }
  }

  if (
    input.targetDistanceKm &&
    input.targetDistanceKm > 0 &&
    totalDistRaw > 0 &&
    Math.abs(input.targetDistanceKm - totalDistRaw) > 0.5
  ) {
    warnings.push(
      `A meta definida (${input.targetDistanceKm.toFixed(2)} km) difere da soma dos blocos (${totalDistRaw.toFixed(2)} km).`,
    );
  }

  if (hasTimeOnlyWithoutPace) {
    warnings.push(
      "Há etapas apenas por tempo sem pace/velocidade — a distância total exibida não inventa valores para essas etapas.",
    );
  }

  const totalReps = expanded.reduce(
    (acc, st) => (st.type === "SPRINT" || st.type === "INTERVAL" ? acc + 1 : acc),
    0,
  );

  return {
    totalBlocks: input.stages.length,
    totalExpandedSteps: expanded.length,
    totalRepetitions: totalReps > 0 ? totalReps : expanded.length,
    mandatoryDistanceKm: Number(mandatoryDist.toFixed(2)),
    estimatedDistanceKm: Number(estimatedDist.toFixed(2)),
    totalDistanceKm: totalDistRaw > 0 ? Number(totalDistRaw.toFixed(2)) : null,
    mandatoryDurationSec: Math.round(mandatoryDur),
    estimatedDurationSec: Math.round(estimatedDur),
    totalDurationSec: totalDurRaw > 0 ? Math.round(totalDurRaw) : null,
    weightedAvgPaceSecPerKm: weightedAvgPace,
    equivalentTreadmillSpeedKmH: paceToSpeedKmH(weightedAvgPace),
    hasTimeOnlyWithoutPace,
    byModality,
    distanceByModalityKm: {
      warmupKm: Number(distanceByModalityKm.warmupKm.toFixed(2)),
      walkKm: Number(distanceByModalityKm.walkKm.toFixed(2)),
      runKm: Number(distanceByModalityKm.runKm.toFixed(2)),
      sprintKm: Number(distanceByModalityKm.sprintKm.toFixed(2)),
      recoveryKm: Number(distanceByModalityKm.recoveryKm.toFixed(2)),
      restKm: Number(distanceByModalityKm.restKm.toFixed(2)),
      cooldownKm: Number(distanceByModalityKm.cooldownKm.toFixed(2)),
    },
    warnings,
    expandedStages: expanded,
  };
}

/**
 * Gera estratégia progressiva de pace por quilômetro (ex.: começa mais leve e fecha forte).
 */
export function buildProgressiveKmTargets(
  totalKm: number,
  startPaceSec: number,
  endPaceSec: number,
  toleranceSec = 10,
): RunningKmTargetSpec[] {
  const count = Math.min(45, Math.max(1, Math.floor(totalKm)));
  const targets: RunningKmTargetSpec[] = [];
  for (let km = 1; km <= count; km++) {
    const ratio = count === 1 ? 0 : (km - 1) / (count - 1);
    const pace = Math.round(startPaceSec + (endPaceSec - startPaceSec) * ratio);
    targets.push({
      kmNumber: km,
      targetPaceSecPerKm: pace,
      paceMinSecPerKm: Math.max(150, pace - toleranceSec),
      paceMaxSecPerKm: pace + toleranceSec,
      notes: km === 1 ? "Saída controlada" : km === count ? "Fechamento progressivo" : null,
    });
  }
  return targets;
}

/**
 * Compara etapa planejada vs realizada.
 * Nunca trata velocidade acima da prescrita automaticamente como "melhor".
 */
export function comparePlannedVsActual(
  expandedStages: ExpandedRunningStage[],
  executedStages: RunningExecutedStageInput[],
): RunningStageComparisonDTO[] {
  const byIndex = new Map<number, RunningExecutedStageInput>();
  for (const ex of executedStages) {
    byIndex.set(ex.stageIndex, ex);
  }

  return expandedStages.map((planned) => {
    const actual = byIndex.get(planned.stageIndex);
    if (!actual) {
      return {
        stageIndex: planned.stageIndex,
        stageId: planned.stageId,
        label: planned.label,
        type: planned.type,
        repetitionNumber: planned.repetitionNumber,
        plannedDurationSeconds: planned.durationSeconds,
        plannedDistanceKm: planned.distanceKm,
        plannedPaceSecPerKm: planned.targetPaceSecPerKm,
        paceMinSecPerKm: planned.paceMinSecPerKm,
        paceMaxSecPerKm: planned.paceMaxSecPerKm,
        actualDurationSeconds: null,
        actualDistanceKm: null,
        actualPaceSecPerKm: null,
        paceDeltaSecPerKm: null,
        status: "NOT_EVALUABLE",
        note: "Sem registro individual para esta etapa.",
      };
    }

    if (actual.status === "SKIPPED") {
      return {
        stageIndex: planned.stageIndex,
        stageId: planned.stageId,
        label: planned.label,
        type: planned.type,
        repetitionNumber: planned.repetitionNumber,
        plannedDurationSeconds: planned.durationSeconds,
        plannedDistanceKm: planned.distanceKm,
        plannedPaceSecPerKm: planned.targetPaceSecPerKm,
        paceMinSecPerKm: planned.paceMinSecPerKm,
        paceMaxSecPerKm: planned.paceMaxSecPerKm,
        actualDurationSeconds: actual.actualDurationSeconds,
        actualDistanceKm: actual.actualDistanceKm,
        actualPaceSecPerKm: null,
        paceDeltaSecPerKm: null,
        status: "SKIPPED",
        note: "Etapa pulada pelo aluno.",
      };
    }

    if (actual.status === "PARTIAL") {
      return {
        stageIndex: planned.stageIndex,
        stageId: planned.stageId,
        label: planned.label,
        type: planned.type,
        repetitionNumber: planned.repetitionNumber,
        plannedDurationSeconds: planned.durationSeconds,
        plannedDistanceKm: planned.distanceKm,
        plannedPaceSecPerKm: planned.targetPaceSecPerKm,
        paceMinSecPerKm: planned.paceMinSecPerKm,
        paceMaxSecPerKm: planned.paceMaxSecPerKm,
        actualDurationSeconds: actual.actualDurationSeconds,
        actualDistanceKm: actual.actualDistanceKm,
        actualPaceSecPerKm:
          actual.actualDistanceKm && actual.actualDurationSeconds
            ? computePaceSecPerKm(actual.actualDistanceKm, actual.actualDurationSeconds)
            : null,
        paceDeltaSecPerKm: null,
        status: "PARTIAL",
        note: "Etapa encerrada parcialmente.",
      };
    }

    const actualPace =
      actual.actualDistanceKm && actual.actualDurationSeconds
        ? computePaceSecPerKm(actual.actualDistanceKm, actual.actualDurationSeconds)
        : null;

    if (planned.targetPaceSecPerKm && actualPace) {
      const minOk = planned.paceMinSecPerKm ?? planned.targetPaceSecPerKm - 10;
      const maxOk = planned.paceMaxSecPerKm ?? planned.targetPaceSecPerKm + 10;
      const delta = actualPace - planned.targetPaceSecPerKm;

      if (actualPace < minOk) {
        return {
          stageIndex: planned.stageIndex,
          stageId: planned.stageId,
          label: planned.label,
          type: planned.type,
          repetitionNumber: planned.repetitionNumber,
          plannedDurationSeconds: planned.durationSeconds,
          plannedDistanceKm: planned.distanceKm,
          plannedPaceSecPerKm: planned.targetPaceSecPerKm,
          paceMinSecPerKm: minOk,
          paceMaxSecPerKm: maxOk,
          actualDurationSeconds: actual.actualDurationSeconds,
          actualDistanceKm: actual.actualDistanceKm,
          actualPaceSecPerKm: actualPace,
          paceDeltaSecPerKm: delta,
          status: "FASTER_THAN_TARGET",
          note: "Ritmo mais rápido que a faixa prescrita (revisar esforço com o treinador).",
        };
      }
      if (actualPace > maxOk) {
        return {
          stageIndex: planned.stageIndex,
          stageId: planned.stageId,
          label: planned.label,
          type: planned.type,
          repetitionNumber: planned.repetitionNumber,
          plannedDurationSeconds: planned.durationSeconds,
          plannedDistanceKm: planned.distanceKm,
          plannedPaceSecPerKm: planned.targetPaceSecPerKm,
          paceMinSecPerKm: minOk,
          paceMaxSecPerKm: maxOk,
          actualDurationSeconds: actual.actualDurationSeconds,
          actualDistanceKm: actual.actualDistanceKm,
          actualPaceSecPerKm: actualPace,
          paceDeltaSecPerKm: delta,
          status: "SLOWER_THAN_TARGET",
          note: "Ritmo mais lento que a faixa prescrita.",
        };
      }
      return {
        stageIndex: planned.stageIndex,
        stageId: planned.stageId,
        label: planned.label,
        type: planned.type,
        repetitionNumber: planned.repetitionNumber,
        plannedDurationSeconds: planned.durationSeconds,
        plannedDistanceKm: planned.distanceKm,
        plannedPaceSecPerKm: planned.targetPaceSecPerKm,
        paceMinSecPerKm: minOk,
        paceMaxSecPerKm: maxOk,
        actualDurationSeconds: actual.actualDurationSeconds,
        actualDistanceKm: actual.actualDistanceKm,
        actualPaceSecPerKm: actualPace,
        paceDeltaSecPerKm: delta,
        status: "ON_TARGET",
        note: "Executado dentro da faixa planejada.",
      };
    }

    return {
      stageIndex: planned.stageIndex,
      stageId: planned.stageId,
      label: planned.label,
      type: planned.type,
      repetitionNumber: planned.repetitionNumber,
      plannedDurationSeconds: planned.durationSeconds,
      plannedDistanceKm: planned.distanceKm,
      plannedPaceSecPerKm: planned.targetPaceSecPerKm,
      paceMinSecPerKm: planned.paceMinSecPerKm,
      paceMaxSecPerKm: planned.paceMaxSecPerKm,
      actualDurationSeconds: actual.actualDurationSeconds,
      actualDistanceKm: actual.actualDistanceKm,
      actualPaceSecPerKm: actualPace,
      paceDeltaSecPerKm: null,
      status: actual.status === "COMPLETED" ? "ON_TARGET" : "NOT_EVALUABLE",
      note: "Etapa concluída.",
    };
  });
}

/**
 * Audita consistência entre distância, duração, pace e velocidade sem apagar histórico.
 */
export function auditSessionDataIntegrity(session: {
  distanceKm: number;
  durationSeconds: number;
  activeDurationSeconds?: number | null;
  treadmillSpeedKmH?: number | null;
}): {
  flag: "VERIFIED" | "ANOMALY_REVIEW";
  reason: string | null;
} {
  const activeSec =
    session.activeDurationSeconds && session.activeDurationSeconds > 0
      ? session.activeDurationSeconds
      : session.durationSeconds;

  if (session.distanceKm > 0 && activeSec <= 0) {
    return {
      flag: "ANOMALY_REVIEW",
      reason: "Distância registrada sem duração válida (> 0s).",
    };
  }
  if (session.distanceKm > 250) {
    return {
      flag: "ANOMALY_REVIEW",
      reason: `Distância de ${session.distanceKm.toFixed(2)} km acima do limite esperado para uma única sessão.`,
    };
  }
  const pace = computePaceSecPerKm(session.distanceKm, activeSec);
  if (pace !== null && pace < 130) {
    return {
      flag: "ANOMALY_REVIEW",
      reason: `Pace calculado (${formatPace(pace)}) mais rápido que o limite fisiológico (~2'10"/km).`,
    };
  }
  if (pace !== null && pace > 1800) {
    return {
      flag: "ANOMALY_REVIEW",
      reason: `Pace calculado (${formatPace(pace)}) acima de 30'00"/km — revisar tempo ou distância.`,
    };
  }
  if (session.treadmillSpeedKmH && session.treadmillSpeedKmH > 0 && session.distanceKm > 0) {
    const expectedKm = (session.treadmillSpeedKmH * activeSec) / 3600;
    const relDiff = Math.abs(expectedKm - session.distanceKm) / Math.max(0.2, expectedKm);
    if (relDiff > 0.35) {
      return {
        flag: "ANOMALY_REVIEW",
        reason: `Velocidade da esteira (${session.treadmillSpeedKmH} km/h) diverge em ${Math.round(relDiff * 100)}% da distância registrada.`,
      };
    }
  }

  return { flag: "VERIFIED", reason: null };
}

export interface DedupeExistingSessionRef {
  id: string;
  startedAt: Date;
  distanceKm: number;
  durationSeconds: number;
  externalProvider: string | null;
  externalActivityId: string | null;
  hasPhysiological: boolean;
  hasBiomechanics: boolean;
}

/**
 * Deduplicação determinística para futuras importações (Strava, Apple Watch, Garmin, Health Connect).
 * Garante que uma mesma corrida capturada por múltiplos dispositivos não seja somada 2x ou 3x.
 */
export function detectDuplicateExternalActivity(
  incoming: RunningExternalImportInput,
  existing: DedupeExistingSessionRef[],
): {
  action: "CREATE" | "RECONCILE" | "DUPLICATE_IGNORED";
  matchedSessionId: string | null;
  reason: string;
} {
  // 1. Correspondência exata por provedor + externalActivityId
  const exact = existing.find(
    (s) =>
      s.externalProvider === incoming.provider &&
      s.externalActivityId === incoming.externalActivityId,
  );
  if (exact) {
    return {
      action: "DUPLICATE_IGNORED",
      matchedSessionId: exact.id,
      reason: `Atividade ${incoming.provider}:${incoming.externalActivityId} já importada.`,
    };
  }

  // 2. Correspondência por janela temporal (≤ 10 min) e distância relativa (≤ 12%)
  const inStartMs = new Date(incoming.startedAt).getTime();
  if (!Number.isNaN(inStartMs)) {
    const fuzzy = existing.find((s) => {
      const diffMin = Math.abs(s.startedAt.getTime() - inStartMs) / 60_000;
      const distBase = Math.max(0.2, s.distanceKm, incoming.distanceKm);
      const distRel = Math.abs(s.distanceKm - incoming.distanceKm) / distBase;
      return diffMin <= 10 && distRel <= 0.12;
    });

    if (fuzzy) {
      const addsBioOrPhys =
        Boolean(incoming.physiological && !fuzzy.hasPhysiological) ||
        Boolean(incoming.biomechanics && !fuzzy.hasBiomechanics);
      if (addsBioOrPhys) {
        return {
          action: "RECONCILE",
          matchedSessionId: fuzzy.id,
          reason:
            "Corrida correspondente encontrada — preservando dados originais e complementando métricas fisiológicas/biomecânicas.",
        };
      }
      return {
        action: "DUPLICATE_IGNORED",
        matchedSessionId: fuzzy.id,
        reason:
          "Atividade equivalente já registrada na mesma janela de horário e distância.",
      };
    }
  }

  return {
    action: "CREATE",
    matchedSessionId: null,
    reason: "Nova atividade externa sem correspondência prévia.",
  };
}
