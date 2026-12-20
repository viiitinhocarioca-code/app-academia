import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { getCurrentSessionUser, getRequestMeta } from "@/lib/auth";
import { requireAuth, assertRole } from "@/modules/tenant/guard";
import {
  attachExternalAuthorizedMedia,
  saveUploadedExerciseMedia, MAX_MEDIA_BYTES,
} from "@/modules/exercises/media";
import { getExerciseDetail } from "@/modules/exercises/service";

const attachJsonSchema = z.object({
  url: z.string().min(1),
  format: z.enum(["gif", "webp", "mp4", "png", "jpg"]),
  licenseStatus: z.enum(["LICENSED", "ORIGINAL_AI", "PENDING", "UNAUTHORIZED"]),
  sourceName: z.string().min(2),
  sourceLicense: z.string().min(2),
  attribution: z.string().optional(),
  isPrimary: z.boolean().optional(),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await getCurrentSessionUser();
    const meta = await getRequestMeta();
    const { id } = await context.params;

    const detail = await getExerciseDetail({
      exerciseId: id,
      viewerRole: user?.role ?? "STUDENT",
      viewerTrainerId: user?.trainerId ?? null,
      actorUserId: user?.id,
      ipAddress: meta.ipAddress,
    });

    return NextResponse.json({
      media: detail.distributableMedia,
      complianceNotes: detail.mediaComplianceNotes,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireAuth();
    assertRole(user,['TRAINER','ADMIN']);
    const meta = await getRequestMeta();
    const { id } = await context.params;
    const contentType = request.headers.get("content-type") ?? "";

    if (contentType.includes("multipart/form-data")) {
      if (Number(request.headers.get("content-length")) > MAX_MEDIA_BYTES + 65536) {
        return NextResponse.json({error:"Arquivo acima do limite."},{status:413});
      }
      const form = await request.formData();
      const file = form.get("file");
      if (!(file instanceof File)) {
        return NextResponse.json(
          { error: "Arquivo obrigatório no campo 'file'.", code: "MISSING_FILE" },
          { status: 400 },
        );
      }

      if (file.size>MAX_MEDIA_BYTES) return NextResponse.json({error:"Arquivo acima do limite."},{status:413});
      const arrayBuffer = await file.arrayBuffer();
      const sourceLicense =
        typeof form.get("sourceLicense") === "string"
          ? String(form.get("sourceLicense"))
          : undefined;
      const isPrimary = form.get("isPrimary") !== "false";

      const media = await saveUploadedExerciseMedia({
        exerciseId: id,
        actorUserId: user.id,
        actorRole: user.role,
        trainerId: user.trainerId,
        fileName: file.name,
        mimeType: file.type,
        buffer: Buffer.from(arrayBuffer),
        sourceLicense,
        isPrimary,
        ipAddress: meta.ipAddress,
      });

      return NextResponse.json({ media }, { status: 201 });
    }

    const body = await request.json();
    const parsed = attachJsonSchema.parse(body);

    const media = await attachExternalAuthorizedMedia({
      exerciseId: id,
      actorUserId: user.id,
      actorRole: user.role,
      trainerId: user.trainerId,
      ...parsed,
      ipAddress: meta.ipAddress,
    });

    return NextResponse.json({ media }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
