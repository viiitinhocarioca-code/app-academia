import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { getRequestMeta } from "@/lib/auth";
import { setUserActiveStatusByAdmin } from "@/modules/admin/service";
import { assertRole, requireAuth } from "@/modules/tenant/guard";

const statusSchema = z.object({
  isActive: z.boolean(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ userId: string }> },
) {
  try {
    const admin = await requireAuth();
    assertRole(admin, ["ADMIN"]);
    const { userId } = await context.params;
    const body = await request.json();
    const parsed = statusSchema.parse(body);
    const { ipAddress } = await getRequestMeta();

    const user = await setUserActiveStatusByAdmin({
      targetUserId: userId,
      adminUserId: admin.id,
      isActive: parsed.isActive,
      ipAddress,
    });

    return NextResponse.json({ user });
  } catch (error) {
    return handleApiError(error);
  }
}
