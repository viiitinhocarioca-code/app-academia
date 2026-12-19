import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  listModerationQueueForAdmin,
  moderateProductByAdmin,
} from "@/modules/admin/fase3-service";
import { assertRole, requireAuth } from "@/modules/tenant/guard";

const patchSchema = z.object({
  productId: z.string().min(1),
  status: z.enum(["ACTIVE", "INACTIVE", "PENDING_REVIEW", "FLAGGED", "REMOVED"]),
  reason: z.string().max(500).nullable().optional(),
  reportId: z.string().nullable().optional(),
});

export async function GET() {
  try {
    const user = await requireAuth();
    assertRole(user, ["ADMIN"]);
    const data = await listModerationQueueForAdmin();
    return NextResponse.json(data);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["ADMIN"]);
    const body = await request.json();
    const parsed = patchSchema.parse(body);
    const updated = await moderateProductByAdmin({
      actorUserId: user.id,
      ...parsed,
    });
    return NextResponse.json({ updated });
  } catch (error) {
    return handleApiError(error);
  }
}
