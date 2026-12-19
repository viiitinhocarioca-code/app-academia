import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  listAllProfessionalsForAdmin,
  updateProfessionalApprovalByAdmin,
} from "@/modules/admin/fase3-service";
import { assertRole, requireAuth } from "@/modules/tenant/guard";

const patchSchema = z.object({
  modality: z.enum(["TRAINER", "NUTRITIONIST", "MERCHANT"]),
  profileId: z.string().min(1),
  approvalStatus: z.enum(["PENDING", "APPROVED", "SUSPENDED", "INACTIVE"]),
  planTier: z.string().max(40).optional(),
  maxQuota: z.number().int().min(1).max(10000).optional(),
});

export async function GET() {
  try {
    const user = await requireAuth();
    assertRole(user, ["ADMIN"]);
    const data = await listAllProfessionalsForAdmin();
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
    const updated = await updateProfessionalApprovalByAdmin({
      actorUserId: user.id,
      ...parsed,
    });
    return NextResponse.json({ updated });
  } catch (error) {
    return handleApiError(error);
  }
}
