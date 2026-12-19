import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { checkRateLimit } from "@/lib/rate-limit";
import { acceptProfessionalInviteByStudent } from "@/modules/multiprofessional/service";
import {
  assertRole,
  getStudentScopeId,
  HttpError,
  requireAuth,
} from "@/modules/tenant/guard";

const acceptSchema = z.object({
  inviteCode: z.string().min(4).max(32),
});

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["STUDENT"]);
    const rl = checkRateLimit(`accept-invite:${user.id}`, 10, 10 * 60_000);
    if (!rl.allowed) {
      throw new HttpError(
        429,
        "RATE_LIMITED",
        `Muitas tentativas. Aguarde ${rl.retryAfterSeconds}s antes de tentar novamente.`,
      );
    }
    const studentId = getStudentScopeId(user);
    const body = await request.json();
    const parsed = acceptSchema.parse(body);

    const result = await acceptProfessionalInviteByStudent({
      studentId,
      studentUserId: user.id,
      inviteCode: parsed.inviteCode,
    });
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
