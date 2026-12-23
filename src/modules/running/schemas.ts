import { z } from "zod";

export const RUNNING_WORKOUT_TYPES = [
  "WALK",
  "CONTINUOUS",
  "EASY_RUN",
  "INTERVAL",
  "SPRINTS",
  "FARTLEK",
  "TEMPO_RUN",
  "LONG_RUN",
  "PROGRESSIVE",
  "RECOVERY",
  "HILL_TRAINING",
  "RACE_SIMULATION",
  "TREADMILL",
  "CUSTOM",
  "DISTANCE",
  "DURATION",
  "RUN_WALK",
  "HYBRID",
] as const;

export const RUNNING_STAGE_TYPES = [
  "WARMUP",
  "WALK",
  "RUN",
  "SPRINT",
  "INTERVAL",
  "ACTIVE_RECOVERY",
  "RECOVERY",
  "REST",
  "COOLDOWN",
] as const;

export const stageSchema = z.object({
  id: z.string().min(1).max(80),
  type: z.enum(RUNNING_STAGE_TYPES),
  label: z.string().min(1).max(120),
  distanceKm: z.number().min(0).max(100).nullable().optional(),
  distanceMeters: z.number().min(0).max(100000).nullable().optional(),
  durationSeconds: z.number().int().min(0).max(43200).nullable().optional(),
  targetPaceSecPerKm: z.number().int().min(100).max(2400).nullable().optional(),
  paceMinSecPerKm: z.number().int().min(100).max(2400).nullable().optional(),
  paceMaxSecPerKm: z.number().int().min(100).max(2400).nullable().optional(),
  targetSpeedKmH: z.number().min(1).max(35).nullable().optional(),
  intensityLabel: z.string().max(80).nullable().optional(),
  rpe: z.number().int().min(0).max(10).nullable().optional(),
  inclinePct: z.number().min(0).max(30).nullable().optional(),
  repetitions: z.number().int().min(1).max(30).optional(),
  recoverySeconds: z.number().int().min(0).max(3600).nullable().optional(),
  groupId: z.string().max(80).nullable().optional(),
  groupLabel: z.string().max(80).nullable().optional(),
  repeatGroupCount: z.number().int().min(1).max(30).nullable().optional(),
  notes: z.string().max(300).nullable().optional(),
});

export const kmTargetSchema = z.object({
  kmNumber: z.number().int().min(1).max(100),
  targetPaceSecPerKm: z.number().int().min(120).max(2400),
  paceMinSecPerKm: z.number().int().min(120).max(2400).nullable().optional(),
  paceMaxSecPerKm: z.number().int().min(120).max(2400).nullable().optional(),
  notes: z.string().max(240).nullable().optional(),
});

export const executedStageSchema = z.object({
  stageIndex: z.number().int().min(0).max(200),
  stageId: z.string().min(1).max(80),
  label: z.string().min(1).max(120),
  type: z.enum(RUNNING_STAGE_TYPES),
  repetitionNumber: z.number().int().min(1).max(50),
  actualDurationSeconds: z.number().int().min(0).max(43200).nullable(),
  actualDistanceKm: z.number().min(0).max(200).nullable(),
  status: z.enum(["COMPLETED", "PARTIAL", "SKIPPED"]),
  notes: z.string().max(300).nullable().optional(),
});
