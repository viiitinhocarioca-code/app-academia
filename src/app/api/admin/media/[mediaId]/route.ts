import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { getRequestMeta } from "@/lib/auth";
import { reviewExerciseMediaByAdmin } from "@/modules/admin/service";
import { assertRole, requireAuth } from "@/modules/tenant/guard";

const reviewMediaSchema = z.object({
  decision: z.enum(["APPROVED", "REJECTED"]),
  setAsPrimary: z.boolean().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ mediaId: string }> },
) {
  try {
    const user = await requireAuth();
    assertRole(user, ["ADMIN"]);
    const meta = await getRequestMeta();
    const { mediaId } = await context.params;
    const body = await request.json();
    const parsed = reviewMediaSchema.parse(body);

    const media = await reviewExerciseMediaByAdmin({
      mediaId,
      adminUserId: user.id,
      decision: parsed.decision,
      setAsPrimary: parsed.setAsPrimary,
      ipAddress: meta.ipAddress,
    });

    return NextResponse.json({ media });
  } catch (error) {
    return handleApiError(error);
  }
}
