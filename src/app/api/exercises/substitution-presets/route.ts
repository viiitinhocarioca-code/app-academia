import {alternative} from "@/modules/biomechanics/prescription";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  listSubstitutionPresets,
  upsertSubstitutionPreset,
} from "@/modules/biomechanics/substitution";
import { assertRole, requireAuth } from "@/modules/tenant/guard";

const presetSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(2).max(100),
  sourceExerciseId: z.string().min(1),
  organizationId: z.string().nullable().optional(),
  alternativeConfigs:z.array(alternative).min(1).max(5),
  blockedExerciseIds: z.array(z.string()).max(30).optional(),
});

export async function GET() {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER", "ADMIN"]);
    const presets = await listSubstitutionPresets(user.id);
    return NextResponse.json({ presets });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER", "ADMIN"]);
    const body = await request.json();
    const parsed = presetSchema.parse(body);
    const preset = await upsertSubstitutionPreset(user.id, parsed);
    return NextResponse.json({ preset }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
