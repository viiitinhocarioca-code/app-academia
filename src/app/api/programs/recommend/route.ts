import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { recommendProgramsForProfile } from "@/modules/programs/service";
import { assertRole, requireAuth } from "@/modules/tenant/guard";

const schema = z.object({
  goal: z.string().max(120).optional(),
  level: z.string().max(40).optional(),
  frequencyPerWeek: z.number().int().min(1).max(7).optional(),
  maxMinutesPerSession: z.number().int().min(15).max(180).optional(),
  environmentType: z.string().max(40).optional(),
  availableEquipment: z.array(z.string()).max(40).optional(),
  modality: z.string().max(40).optional(),
  restrictions: z.array(z.string()).max(20).optional(),
});

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER", "ADMIN"]);
    const body = await request.json();
    const parsed = schema.parse(body);
    const recommendations = await recommendProgramsForProfile(user.id, { ...parsed, availableEquipment: parsed.availableEquipment ?? [] });
    return NextResponse.json({ recommendations: recommendations.map(row => ({...row, program:{...row.program, isFavoritedBy:undefined}})) });
  } catch (error) {
    return handleApiError(error);
  }
}
