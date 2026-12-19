import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  listVerificationQueueAdmin,
  reviewProfessionalVerificationByAdmin,
} from "@/modules/marketplace/service";
import { assertRole, requireAuth } from "@/modules/tenant/guard";

const patchSchema = z.object({
  profileId: z.string().min(1),
  status: z.enum([
    "UNSUBMITTED",
    "PENDING_REVIEW",
    "CORRECTION_REQUESTED",
    "VERIFIED",
    "REJECTED",
    "SUSPENDED",
  ]),
  notes: z.string().max(500).nullable().optional(),
});

export async function GET() {
  try {
    const user = await requireAuth();
    assertRole(user, ["ADMIN"]);
    const queue = await listVerificationQueueAdmin();
    return NextResponse.json({ queue });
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
    const profile = await reviewProfessionalVerificationByAdmin({
      actorUserId: user.id,
      ...parsed,
    });
    return NextResponse.json({ profile });
  } catch (error) {
    return handleApiError(error);
  }
}
