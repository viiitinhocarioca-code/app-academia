import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { createRaceGoal, listRaceGoals } from "@/modules/running/pro-service";
import { kmTargetSchema } from "@/modules/running/schemas";
import { assertRole, getTrainerScopeId, requireAuth } from "@/modules/tenant/guard";

const createSchema = z.object({
  studentId: z.string().min(1),
  raceName: z.string().min(2).max(120),
  raceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  distanceKm: z.number().min(1).max(250),
  category: z.enum(["5K", "10K", "HALF", "MARATHON", "CUSTOM"]).default("CUSTOM"),
  objective: z.string().max(300).nullable().optional(),
  targetTimeSeconds: z.number().int().min(120).max(86400).nullable().optional(),
  paceStrategy: z.array(kmTargetSchema).max(50).optional(),
  prepStartDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  notes: z.string().max(600).nullable().optional(),
});

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER", "ADMIN"]);
    const trainerId = getTrainerScopeId(user);
    const studentId = request.nextUrl.searchParams.get("studentId") ?? undefined;
    const races = await listRaceGoals(trainerId, studentId);
    return NextResponse.json({ races });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER", "ADMIN"]);
    const trainerId = getTrainerScopeId(user);
    const body = createSchema.parse(await request.json());
    const race = await createRaceGoal(trainerId, user.id, body);
    return NextResponse.json({ race }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
