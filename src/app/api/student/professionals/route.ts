import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  listStudentLinkedProfessionals,
  terminateStudentProfessionalLink,
} from "@/modules/multiprofessional/service";
import {
  assertRole,
  getStudentScopeId,
  requireAuth,
} from "@/modules/tenant/guard";

const deleteSchema = z.object({
  modality: z.enum(["TRAINER", "NUTRITIONIST"]),
  linkId: z.string().min(1),
});

export async function GET() {
  try {
    const user = await requireAuth();
    assertRole(user, ["STUDENT"]);
    const studentId = getStudentScopeId(user);
    const data = await listStudentLinkedProfessionals(studentId);
    return NextResponse.json(data);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["STUDENT"]);
    const studentId = getStudentScopeId(user);
    const body = await request.json();
    const parsed = deleteSchema.parse(body);

    const result = await terminateStudentProfessionalLink({
      studentId,
      actorUserId: user.id,
      modality: parsed.modality,
      linkId: parsed.linkId,
    });
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
