export interface GpsSample {
  latitude: number;
  longitude: number;
  accuracyMeters: number;
  timestampMs: number;
  altitudeMeters?: number | null;
  speedMps?: number | null;
}

export interface FilteredRoutePoint {
  latitude: number;
  longitude: number;
  accuracyMeters: number;
  timestampMs: number;
  altitudeMeters: number | null;
  cumulativeMeters: number;
  gapBeforePoint?: boolean;
}

export interface KmSplitDTO {
  kmNumber: number;
  splitSeconds: number;
  cumulativeActiveSeconds: number;
  paceSecPerKm: number;
}

export interface AutoPauseConfig {
  enabled: boolean;
  stopSpeedMps: number;
  confirmStopSeconds: number;
  resumeDistanceMeters: number;
  maxGpsGapSeconds: number;
}

export const DEFAULT_AUTO_PAUSE_CONFIG: AutoPauseConfig = {
  enabled: true,
  stopSpeedMps: 0.55,
  confirmStopSeconds: 5,
  resumeDistanceMeters: 8,
  maxGpsGapSeconds: 20,
};

export interface GpsTrackerState {
  config: AutoPauseConfig;
  points: FilteredRoutePoint[];
  splits: KmSplitDTO[];
  lastAcceptedSample: GpsSample | null;
  lastElevationRefMeters: number | null;
  firstTimestampMs: number | null;
  totalDistanceMeters: number;
  totalDurationSeconds: number;
  activeDurationSeconds: number;
  autoPausedSeconds: number;
  elevationGainM: number;
  isAutoPaused: boolean;
  stoppedSinceMs: number | null;
  resumeBufferMeters: number;
  lastSplitBoundarySeconds: number;
  rejectedSamplesCount: number;
  gpsGapCount: number;
  dataQualityFlag: "COMPLETE" | "PARTIAL_GPS_GAP";
}

export interface GpsIngestResult {
  state: GpsTrackerState;
  accepted: boolean;
  rejectionReason?:
    | "INVALID_COORDINATES"
    | "NON_MONOTONIC_TIMESTAMP"
    | "LOW_ACCURACY"
    | "DUPLICATE_POINT"
    | "IMPOSSIBLE_JUMP"
    | "STATIONARY_JITTER";
  completedSplit?: KmSplitDTO;
  autoPauseTransition?: "AUTO_PAUSED" | "RESUMED" | "GPS_GAP";
  currentPaceSecPerKm: number | null;
  averagePaceSecPerKm: number | null;
}

const EARTH_RADIUS_M = 6_371_000;

export function haversineMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_M * c;
}

export function createGpsTrackerState(
  config?: Partial<AutoPauseConfig>,
): GpsTrackerState {
  return {
    config: { ...DEFAULT_AUTO_PAUSE_CONFIG, ...config },
    points: [],
    splits: [],
    lastAcceptedSample: null,
    lastElevationRefMeters: null,
    firstTimestampMs: null,
    totalDistanceMeters: 0,
    totalDurationSeconds: 0,
    activeDurationSeconds: 0,
    autoPausedSeconds: 0,
    elevationGainM: 0,
    isAutoPaused: false,
    stoppedSinceMs: null,
    resumeBufferMeters: 0,
    lastSplitBoundarySeconds: 0,
    rejectedSamplesCount: 0,
    gpsGapCount: 0,
    dataQualityFlag: "COMPLETE",
  };
}

function computeWindowCurrentPace(
  points: FilteredRoutePoint[],
  totalActiveSeconds: number,
): number | null {
  if (points.length < 2 || totalActiveSeconds < 5) return null;
  const latest = points[points.length - 1];
  let anchor = points[0];
  for (let i = points.length - 2; i >= 0; i--) {
    const candidate = points[i];
    if (candidate.gapBeforePoint) {
      anchor = points[i];
      break;
    }
    anchor = candidate;
    if ((latest.timestampMs - candidate.timestampMs) / 1000 >= 30) {
      break;
    }
  }

  const distM = latest.cumulativeMeters - anchor.cumulativeMeters;
  const dtSec = (latest.timestampMs - anchor.timestampMs) / 1000;
  if (distM < 25 || dtSec < 5) return null;
  return Math.round((dtSec / distM) * 1000);
}

function computeAveragePace(
  totalDistanceMeters: number,
  activeDurationSeconds: number,
): number | null {
  if (totalDistanceMeters < 20 || activeDurationSeconds <= 0) return null;
  return Math.round((activeDurationSeconds / totalDistanceMeters) * 1000);
}

export function ingestGpsSample(
  prevState: GpsTrackerState,
  sample: GpsSample,
): GpsIngestResult {
  const reject = (
    reason: NonNullable<GpsIngestResult["rejectionReason"]>,
  ): GpsIngestResult => {
    const nextState: GpsTrackerState = {
      ...prevState,
      rejectedSamplesCount: prevState.rejectedSamplesCount + 1,
    };
    return {
      state: nextState,
      accepted: false,
      rejectionReason: reason,
      currentPaceSecPerKm: computeWindowCurrentPace(
        nextState.points,
        nextState.activeDurationSeconds,
      ),
      averagePaceSecPerKm: computeAveragePace(
        nextState.totalDistanceMeters,
        nextState.activeDurationSeconds,
      ),
    };
  };

  if (
    !Number.isFinite(sample.latitude) ||
    !Number.isFinite(sample.longitude) ||
    !Number.isFinite(sample.accuracyMeters) ||
    !Number.isFinite(sample.timestampMs) ||
    Math.abs(sample.latitude) > 90 ||
    Math.abs(sample.longitude) > 180 ||
    sample.accuracyMeters < 0
  ) {
    return reject("INVALID_COORDINATES");
  }

  if (sample.accuracyMeters > 35) {
    return reject("LOW_ACCURACY");
  }

  const prevSample = prevState.lastAcceptedSample;
  if (!prevSample) {
    const firstPoint: FilteredRoutePoint = {
      latitude: sample.latitude,
      longitude: sample.longitude,
      accuracyMeters: sample.accuracyMeters,
      timestampMs: sample.timestampMs,
      altitudeMeters: sample.altitudeMeters ?? null,
      cumulativeMeters: 0,
    };
    const nextState: GpsTrackerState = {
      ...prevState,
      points: [firstPoint],
      lastAcceptedSample: sample,
      lastElevationRefMeters:
        sample.altitudeMeters !== null &&
        sample.altitudeMeters !== undefined &&
        sample.accuracyMeters <= 20
          ? sample.altitudeMeters
          : null,
      firstTimestampMs: sample.timestampMs,
    };
    return {
      state: nextState,
      accepted: true,
      currentPaceSecPerKm: null,
      averagePaceSecPerKm: null,
    };
  }

  const deltaSec = (sample.timestampMs - prevSample.timestampMs) / 1000;
  if (deltaSec <= 0) {
    return reject("NON_MONOTONIC_TIMESTAMP");
  }

  const deltaMeters = haversineMeters(
    prevSample.latitude,
    prevSample.longitude,
    sample.latitude,
    sample.longitude,
  );

  // Lacuna longa de sinal GPS: não preenche deslocamento não medido nem marca como parada
  if (deltaSec > prevState.config.maxGpsGapSeconds) {
    const reAnchoredPoint: FilteredRoutePoint = {
      latitude: sample.latitude,
      longitude: sample.longitude,
      accuracyMeters: sample.accuracyMeters,
      timestampMs: sample.timestampMs,
      altitudeMeters: sample.altitudeMeters ?? null,
      cumulativeMeters: prevState.totalDistanceMeters,
      gapBeforePoint: true,
    };
    const nextState: GpsTrackerState = {
      ...prevState,
      points: [...prevState.points, reAnchoredPoint],
      lastAcceptedSample: sample,
      stoppedSinceMs: null,
      resumeBufferMeters: 0,
      gpsGapCount: prevState.gpsGapCount + 1,
      dataQualityFlag: "PARTIAL_GPS_GAP",
      totalDurationSeconds: Math.round(
        (sample.timestampMs - (prevState.firstTimestampMs ?? sample.timestampMs)) /
          1000,
      ),
    };
    return {
      state: nextState,
      accepted: true,
      autoPauseTransition: "GPS_GAP",
      currentPaceSecPerKm: null,
      averagePaceSecPerKm: computeAveragePace(
        nextState.totalDistanceMeters,
        nextState.activeDurationSeconds,
      ),
    };
  }

  if (deltaMeters < 0.05 && deltaSec < 1) {
    return reject("DUPLICATE_POINT");
  }

  const derivedSpeedMps = deltaMeters / deltaSec;
  if (derivedSpeedMps > 12.5) {
    return reject("IMPOSSIBLE_JUMP");
  }

  if (deltaMeters < 2.5 && sample.accuracyMeters > 10) {
    return reject("STATIONARY_JITTER");
  }

  const effectiveSpeedMps =
    sample.speedMps !== null && sample.speedMps !== undefined
      ? sample.speedMps
      : derivedSpeedMps;

  let isAutoPaused = prevState.isAutoPaused;
  let stoppedSinceMs = prevState.stoppedSinceMs;
  let resumeBufferMeters = prevState.resumeBufferMeters;
  let activeDurationSeconds = prevState.activeDurationSeconds;
  let autoPausedSeconds = prevState.autoPausedSeconds;
  let totalDistanceMeters = prevState.totalDistanceMeters;
  let transition: GpsIngestResult["autoPauseTransition"];

  if (prevState.config.enabled) {
    if (effectiveSpeedMps < prevState.config.stopSpeedMps) {
      if (!isAutoPaused) {
        if (stoppedSinceMs === null) {
          stoppedSinceMs = prevSample.timestampMs;
        }
        const stoppedElapsedSec = (sample.timestampMs - stoppedSinceMs) / 1000;
        if (stoppedElapsedSec >= prevState.config.confirmStopSeconds) {
          isAutoPaused = true;
          autoPausedSeconds += deltaSec;
          transition = "AUTO_PAUSED";
        } else {
          activeDurationSeconds += deltaSec;
          totalDistanceMeters += deltaMeters >= 0.5 ? deltaMeters : 0;
        }
      } else {
        autoPausedSeconds += deltaSec;
        resumeBufferMeters += deltaMeters;
      }
    } else {
      stoppedSinceMs = null;
      if (isAutoPaused) {
        resumeBufferMeters += deltaMeters;
        if (
          effectiveSpeedMps >= 0.9 ||
          resumeBufferMeters >= prevState.config.resumeDistanceMeters
        ) {
          isAutoPaused = false;
          resumeBufferMeters = 0;
          activeDurationSeconds += deltaSec;
          totalDistanceMeters += deltaMeters;
          transition = "RESUMED";
        } else {
          autoPausedSeconds += deltaSec;
        }
      } else {
        activeDurationSeconds += deltaSec;
        totalDistanceMeters += deltaMeters;
      }
    }
  } else {
    activeDurationSeconds += deltaSec;
    totalDistanceMeters += deltaMeters;
  }

  let elevationGainM = prevState.elevationGainM;
  let lastElevationRefMeters = prevState.lastElevationRefMeters;
  if (
    sample.altitudeMeters !== null &&
    sample.altitudeMeters !== undefined &&
    sample.accuracyMeters <= 20
  ) {
    if (lastElevationRefMeters === null) {
      lastElevationRefMeters = sample.altitudeMeters;
    } else {
      const altDelta = sample.altitudeMeters - lastElevationRefMeters;
      if (altDelta >= 3) {
        elevationGainM = Number((elevationGainM + altDelta).toFixed(1));
        lastElevationRefMeters = sample.altitudeMeters;
      } else if (altDelta <= -3) {
        lastElevationRefMeters = sample.altitudeMeters;
      }
    }
  }

  const nextSplits = [...prevState.splits];
  let lastSplitBoundarySeconds = prevState.lastSplitBoundarySeconds;
  let completedSplit: KmSplitDTO | undefined;
  const completedKms = Math.floor(totalDistanceMeters / 1000);
  if (completedKms > nextSplits.length) {
    const splitSec = Math.max(
      1,
      Math.round(activeDurationSeconds - lastSplitBoundarySeconds),
    );
    completedSplit = {
      kmNumber: nextSplits.length + 1,
      splitSeconds: splitSec,
      cumulativeActiveSeconds: Math.round(activeDurationSeconds),
      paceSecPerKm: splitSec,
    };
    nextSplits.push(completedSplit);
    lastSplitBoundarySeconds = activeDurationSeconds;
  }

  const acceptedPoint: FilteredRoutePoint = {
    latitude: sample.latitude,
    longitude: sample.longitude,
    accuracyMeters: sample.accuracyMeters,
    timestampMs: sample.timestampMs,
    altitudeMeters: sample.altitudeMeters ?? null,
    cumulativeMeters: Number(totalDistanceMeters.toFixed(2)),
  };

  const nextState: GpsTrackerState = {
    ...prevState,
    points: [...prevState.points, acceptedPoint],
    splits: nextSplits,
    lastAcceptedSample: sample,
    lastElevationRefMeters,
    totalDistanceMeters: Number(totalDistanceMeters.toFixed(2)),
    totalDurationSeconds: Math.round(
      (sample.timestampMs - (prevState.firstTimestampMs ?? sample.timestampMs)) /
        1000,
    ),
    activeDurationSeconds: Number(activeDurationSeconds.toFixed(2)),
    autoPausedSeconds: Number(autoPausedSeconds.toFixed(2)),
    elevationGainM,
    isAutoPaused,
    stoppedSinceMs,
    resumeBufferMeters,
    lastSplitBoundarySeconds,
  };

  return {
    state: nextState,
    accepted: true,
    completedSplit,
    autoPauseTransition: transition,
    currentPaceSecPerKm: computeWindowCurrentPace(
      nextState.points,
      nextState.activeDurationSeconds,
    ),
    averagePaceSecPerKm: computeAveragePace(
      nextState.totalDistanceMeters,
      nextState.activeDurationSeconds,
    ),
  };
}

// ─── Pace Control ────────────────────────────────────────────────

export type PaceZoneStatus =
  | "FASTER"
  | "ON_TARGET"
  | "SLOWER"
  | "INSUFFICIENT_DATA";

export interface PaceControlResult {
  status: PaceZoneStatus;
  referencePaceSecPerKm: number | null;
  targetMinSecPerKm: number | null;
  targetMaxSecPerKm: number | null;
  deltaFromTargetSecPerKm: number | null;
  labelPt: string;
}

export function evaluatePaceControl(input: {
  currentPaceSecPerKm: number | null;
  averagePaceSecPerKm: number | null;
  targetPaceSecPerKm?: number | null;
  paceMinSecPerKm?: number | null;
  paceMaxSecPerKm?: number | null;
  toleranceSecPerKm?: number;
}): PaceControlResult {
  const refPace = input.currentPaceSecPerKm ?? input.averagePaceSecPerKm;
  if (!refPace || refPace <= 0) {
    return {
      status: "INSUFFICIENT_DATA",
      referencePaceSecPerKm: null,
      targetMinSecPerKm: input.paceMinSecPerKm ?? null,
      targetMaxSecPerKm: input.paceMaxSecPerKm ?? null,
      deltaFromTargetSecPerKm: null,
      labelPt: "Dados insuficientes para ritmo",
    };
  }

  const tolerance = input.toleranceSecPerKm ?? 10;
  let minSec = input.paceMinSecPerKm ?? null;
  let maxSec = input.paceMaxSecPerKm ?? null;

  if (minSec === null && maxSec === null && input.targetPaceSecPerKm) {
    minSec = Math.max(60, input.targetPaceSecPerKm - tolerance);
    maxSec = input.targetPaceSecPerKm + tolerance;
  }

  if (minSec === null || maxSec === null) {
    return {
      status: "ON_TARGET",
      referencePaceSecPerKm: refPace,
      targetMinSecPerKm: null,
      targetMaxSecPerKm: null,
      deltaFromTargetSecPerKm: null,
      labelPt: "Ritmo livre em andamento",
    };
  }

  // Lembrete: quanto MENOR o pace em seg/km, MAIS RÁPIDO o atleta corre
  if (refPace < minSec) {
    return {
      status: "FASTER",
      referencePaceSecPerKm: refPace,
      targetMinSecPerKm: minSec,
      targetMaxSecPerKm: maxSec,
      deltaFromTargetSecPerKm: refPace - minSec,
      labelPt: "Mais rápido que a faixa prescrita",
    };
  }

  if (refPace > maxSec) {
    return {
      status: "SLOWER",
      referencePaceSecPerKm: refPace,
      targetMinSecPerKm: minSec,
      targetMaxSecPerKm: maxSec,
      deltaFromTargetSecPerKm: refPace - maxSec,
      labelPt: "Mais lento que a faixa prescrita",
    };
  }

  return {
    status: "ON_TARGET",
    referencePaceSecPerKm: refPace,
    targetMinSecPerKm: minSec,
    targetMaxSecPerKm: maxSec,
    deltaFromTargetSecPerKm: 0,
    labelPt: "Dentro da faixa prescrita",
  };
}

// ─── Privacidade de Percurso (Ocultação de Início e Fim) ──────────

export function buildPrivacySafeSharedRoute(
  points: FilteredRoutePoint[],
  trimMeters = 200,
): {
  visiblePoints: FilteredRoutePoint[];
  originalDistanceMeters: number;
  trimmedStartAndEnd: boolean;
} {
  if (points.length === 0) {
    return {
      visiblePoints: [],
      originalDistanceMeters: 0,
      trimmedStartAndEnd: false,
    };
  }

  const originalDistanceMeters = points[points.length - 1].cumulativeMeters;
  if (originalDistanceMeters <= trimMeters * 2.5) {
    return {
      visiblePoints: [],
      originalDistanceMeters,
      trimmedStartAndEnd: true,
    };
  }

  const visiblePoints = points.filter(
    (p) =>
      p.cumulativeMeters >= trimMeters &&
      p.cumulativeMeters <= originalDistanceMeters - trimMeters,
  );

  return {
    visiblePoints,
    originalDistanceMeters,
    trimmedStartAndEnd: true,
  };
}

// ─── Detecção de Duplicidade (Integrações Futuras §29) ──────────

export function detectPotentialDuplicateActivity(
  candidate: {
    startedAtMs: number;
    distanceKm: number;
    externalActivityId?: string | null;
  },
  existing: Array<{
    id: string;
    startedAtMs: number;
    distanceKm: number;
    externalActivityId?: string | null;
  }>,
): { isDuplicate: boolean; matchedSessionId?: string; reason?: string } {
  for (const row of existing) {
    if (
      candidate.externalActivityId &&
      row.externalActivityId &&
      candidate.externalActivityId === row.externalActivityId
    ) {
      return {
        isDuplicate: true,
        matchedSessionId: row.id,
        reason: "EXTERNAL_ID_MATCH",
      };
    }

    const startDiffSec = Math.abs(candidate.startedAtMs - row.startedAtMs) / 1000;
    const distDiffKm = Math.abs(candidate.distanceKm - row.distanceKm);
    if (startDiffSec <= 180 && distDiffKm <= 0.15) {
      return {
        isDuplicate: true,
        matchedSessionId: row.id,
        reason: "TIME_AND_DISTANCE_OVERLAP",
      };
    }
  }

  return { isDuplicate: false };
}
