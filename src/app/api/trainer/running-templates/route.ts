import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  createRunningTemplate,
  deleteRunningTemplate,
  listRunningTemplates,
} from "@/modules/running/service";
import {
  assertRole,
  getTrainerScopeId,
  requireAuth,
} from "@/modules/tenant/guard";

const WORKOUT_TYPES = [
  "CONTINUOUS",
  "DISTANCE",
  "DURATION",
  "RECOVERY",
  "LONG_RUN",
  "INTERVAL",
  "FARTLEK",
  "PROGRESSIVE",
  "TEMPO_RUN",
  "WALK",
  "RUN_WALK",
  "TREADMILL",
  "HYBRID",
] as const;

const stageSchema = z.object({
  id: z.string().min(1),
  type: z.enum(["WARMUP", "RUN", "INTERVAL", "WALK", "RECOVERY", "COOLDOWN"]),
  label: z.string().min(1).max(120),
  distanceKm: z.number().min(0.05).max(100).nullable().optional(),
  durationSeconds: z.number().int().min(5).max(43200).nullable().optional(),
  targetPaceSecPerKm: z.number().int().min(120).max(1200).nullable().optional(),
  intensityLabel: z.string().max(60).nullable().optional(),
  repetitions: z.number().int().min(1).max(50).optional(),
  recoverySeconds: z.number().int().min(0).max(3600).nullable().optional(),
  notes: z.string().max(300).nullable().optional(),
});

const createTemplateSchema = z.object({
  name: z.string().min(2).max(120),
  description: z.string().max(400).nullable().optional(),
  workoutType: z.enum(WORKOUT_TYPES),
  defaultEnvironment: z.enum(["STREET", "TREADMILL", "BOTH"]).default("BOTH"),
  estimatedDistanceKm: z.number().min(0.1).max(200).nullable().optional(),
  estimatedDurationMin: z.number().int().min(1).max(600).nullable().optional(),
  stages: z.array(stageSchema).max(30).default([]),
});

export async function GET() {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER"]);
    const trainerId = getTrainerScopeId(user);
    const templates = await listRunningTemplates(trainerId);
    return NextResponse.json({ templates });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER"]);
    const trainerId = getTrainerScopeId(user);
    const body = await request.json();
    const parsed = createTemplateSchema.parse(body);

    const template = await createRunningTemplate(trainerId, user.id, parsed);
    return NextResponse.json({ template }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER"]);
    const trainerId = getTrainerScopeId(user);
    const templateId = request.nextUrl.searchParams.get("id");
    if (!templateId) {
      return NextResponse.json({ error: "Parâmetro id obrigatório." }, { status: 400 });
    }
    const result = await deleteRunningTemplate(trainerId, templateId, user.id);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
