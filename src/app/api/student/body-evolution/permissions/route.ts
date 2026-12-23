import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { HEALTH_DATA_CATEGORIES } from "@/modules/body-evolution/access";
import {
  exportStudentBodyDataLgpd,
  getHealthDataPermissions,
  upsertHealthDataPermission,
} from "@/modules/body-evolution/service";
import { getStudentScopeId, requireAuth } from "@/modules/tenant/guard";

const permSchema = z.object({
  targetType: z.enum(["TRAINER", "NUTRITIONIST"]),
  targetId: z.string().min(1),
  granted: z.boolean(),
  allowedCategories: z.array(z.enum(HEALTH_DATA_CATEGORIES)).max(HEALTH_DATA_CATEGORIES.length).optional(),
});

export async function GET(req: Request) {
  try {
    const user = await requireAuth();
    const studentId = getStudentScopeId(user);
    const { searchParams } = new URL(req.url);
    if (searchParams.get("export") === "lgpd") {
      const bundle = await exportStudentBodyDataLgpd(studentId);
      return NextResponse.json(bundle, {
        headers: {
          "Content-Disposition": 'attachment; filename="apexfit-dados-corporais-lgpd.json"',
        },
      });
    }
    const permissions = await getHealthDataPermissions(studentId);
    return NextResponse.json({ permissions });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(req: Request) {
  try {
    const user = await requireAuth();
    const studentId = getStudentScopeId(user);
    const parsed = permSchema.parse(await req.json());
    await upsertHealthDataPermission(studentId, parsed);
    const permissions = await getHealthDataPermissions(studentId);
    return NextResponse.json({ permissions });
  } catch (error) {
    return handleApiError(error);
  }
}
