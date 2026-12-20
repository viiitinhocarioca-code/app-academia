import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { getCurrentSessionUser, getRequestMeta } from "@/lib/auth";
import { getTrainerScopeId, requireAuth } from "@/modules/tenant/guard";
import {
  createCustomExercise,
  getExerciseFacets,
  searchExercises,
} from "@/modules/exercises/service";

const createExerciseSchema = z.object({
  namePt: z.string().min(2, "Informe o nome do exercício."),
  nameEn: z.string().optional(),
  muscleRegion:z.string().trim().max(80).optional(),
  movementPattern:z.string().trim().max(80).optional(),
  organizationId:z.string().max(100).optional(),
  submitForGlobalReview:z.boolean().optional(),
  description: z.string().max(500).optional(),
  primaryMuscleId: z.string().min(1, "Selecione o grupo muscular."),
  equipmentId: z.string().min(1, "Selecione o equipamento."),
  instructions: z.string().min(5, "Informe as instruções de execução."),
  tips: z.string().optional(),
  aliases: z.array(z.string()).optional(),
  difficulty: z.enum(["BEGINNER", "INTERMEDIATE", "ADVANCED"]).optional(),
});

export async function GET(request: Request) {
  try {
    const user = await getCurrentSessionUser();
    const { searchParams } = new URL(request.url);

    const q = searchParams.get("q") ?? undefined;
    const muscleGroupId = searchParams.get("muscleGroupId") ?? undefined;
    const equipmentId = searchParams.get("equipmentId") ?? undefined;
    const scopeParam = searchParams.get("scope");
    const scope =
      scopeParam === "global" || scopeParam === "custom" ? scopeParam : "all";
    const mediaOnly = searchParams.get("mediaOnly") === "true";
    const page = Number(searchParams.get("page") ?? "1") || 1;
    const pageSize = Number(searchParams.get("pageSize") ?? "24") || 24;
    const includeFacets = searchParams.get("includeFacets") === "1";

    const result = await searchExercises({
      viewerRole: user?.role ?? "STUDENT",
      viewerTrainerId: user?.trainerId ?? null,
      q,
      muscleGroupId,
      equipmentId,
      scope,
      mediaOnly,
      page,
      pageSize,
    });

    if (includeFacets) {
      const facets = await getExerciseFacets();
      return NextResponse.json({ ...result, facets });
    }

    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireAuth();
    const trainerId = getTrainerScopeId(user);
    const meta = await getRequestMeta();
    const body = await request.json();
    const parsed = createExerciseSchema.parse(body);

    const exercise = await createCustomExercise({
      trainerId,
      actorUserId: user.id,
      namePt: parsed.namePt,
      nameEn: parsed.nameEn,
      description: parsed.description,
      primaryMuscleId: parsed.primaryMuscleId,
      equipmentId: parsed.equipmentId,
      muscleRegion:parsed.muscleRegion,movementPattern:parsed.movementPattern,
      organizationId:parsed.organizationId,
      submitForGlobalReview:parsed.submitForGlobalReview,
      instructions: parsed.instructions,
      tips: parsed.tips,
      aliases: parsed.aliases,
      difficulty: parsed.difficulty,
      ipAddress: meta.ipAddress,
    });

    return NextResponse.json({ exercise }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
