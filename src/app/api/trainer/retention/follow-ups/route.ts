import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  getTrainerRetentionDashboard,
  recordRetentionFollowUp,
} from "@/modules/retention/service";
import {
  assertRole,
  getTrainerScopeId,
  requireAuth,
} from "@/modules/tenant/guard";

const followUpSchema = z.object({
  studentId: z.string().min(1),
  category: z.string().min(2).max(60),
  alertCategory: z.string().max(60).nullable().optional(),
  channel: z.string().min(2).max(40),
  summary: z.string().min(3).max(500),
  outcome: z.string().max(300).nullable().optional(),
  internalNotes: z.string().max(600).nullable().optional(),
  nextActionDate: z.string().nullable().optional(),
  status: z.enum(["OPEN", "RESOLVED"]).optional(),
});

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER"]);
    const trainerId = getTrainerScopeId(user);
    const body = await request.json();
    const parsed = followUpSchema.parse(body);

    const followUp = await recordRetentionFollowUp(
      trainerId,
      parsed.studentId,
      user.id,
      parsed,
    );
    const dashboard = await getTrainerRetentionDashboard(trainerId, user.id);
    return NextResponse.json({ followUp, dashboard }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
