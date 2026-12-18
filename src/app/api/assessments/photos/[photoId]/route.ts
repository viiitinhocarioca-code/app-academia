import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  deleteProgressPhoto,
  getAuthorizedPhotoFile,
  updatePhotoSharing,
} from "@/modules/assessments/service";
import {
  assertRole,
  getStudentScopeId,
  requireAuth,
} from "@/modules/tenant/guard";

const shareSchema = z.object({
  shareWithTrainer: z.boolean(),
});

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ photoId: string }> },
) {
  try {
    const user = await requireAuth();
    const { photoId } = await context.params;
    const token = request.nextUrl.searchParams.get("token");

    const { buffer, mimeType } = await getAuthorizedPhotoFile(user, photoId, token);

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": mimeType,
        "Cache-Control": "private, no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ photoId: string }> },
) {
  try {
    const user = await requireAuth();
    assertRole(user, ["STUDENT"]);
    const studentId = getStudentScopeId(user);
    const { photoId } = await context.params;
    const body = await request.json();
    const parsed = shareSchema.parse(body);

    const photo = await updatePhotoSharing(
      studentId,
      photoId,
      parsed.shareWithTrainer,
      user.id,
    );
    return NextResponse.json({ photo });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ photoId: string }> },
) {
  try {
    const user = await requireAuth();
    const { photoId } = await context.params;
    const result = await deleteProgressPhoto(user, photoId);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
