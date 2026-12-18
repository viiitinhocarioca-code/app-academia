import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import {
  comparePhysicalAssessments,
  getAnamnesisForStudent,
  getBodyEvolutionSummary,
  listProgressPhotos,
  listStudentAssessmentsForStudent,
  uploadProgressPhoto,
} from "@/modules/assessments/service";
import {
  assertRole,
  getStudentScopeId,
  requireAuth,
} from "@/modules/tenant/guard";

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["STUDENT"]);
    const studentId = getStudentScopeId(user);

    const compareA = request.nextUrl.searchParams.get("compareA");
    const compareB = request.nextUrl.searchParams.get("compareB");

    const [anamnesis, assessments, bodyEvolution, photos, comparison] =
      await Promise.all([
        getAnamnesisForStudent(studentId),
        listStudentAssessmentsForStudent(studentId),
        getBodyEvolutionSummary(studentId),
        listProgressPhotos(user, studentId),
        compareA && compareB
          ? comparePhysicalAssessments(compareA, compareB, { studentId })
          : Promise.resolve(null),
      ]);

    return NextResponse.json({
      anamnesis,
      assessments,
      bodyEvolution,
      photos,
      comparison,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["STUDENT"]);
    const studentId = getStudentScopeId(user);

    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Selecione uma imagem válida (JPG, PNG ou WebP)." },
        { status: 400 },
      );
    }

    const poseRaw = String(form.get("pose") || "FRONT");
    const pose =
      poseRaw === "SIDE" || poseRaw === "BACK" ? poseRaw : ("FRONT" as const);
    const takenDate = String(
      form.get("takenDate") || new Date().toISOString().slice(0, 10),
    );
    const shareWithTrainer = String(form.get("shareWithTrainer") ?? "true") !== "false";
    const notes = form.get("notes") ? String(form.get("notes")) : null;
    const assessmentId = form.get("assessmentId")
      ? String(form.get("assessmentId"))
      : null;

    const buffer = Buffer.from(await file.arrayBuffer());
    const photo = await uploadProgressPhoto(user, {
      studentId,
      pose,
      takenDate,
      buffer,
      shareWithTrainer,
      assessmentId,
      notes,
    });

    return NextResponse.json({ photo }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
