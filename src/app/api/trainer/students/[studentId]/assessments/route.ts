import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  createPhysicalAssessment,
  getAnamnesisForTrainer,
  getBodyEvolutionSummary,
  listProgressPhotos,
  listStudentAssessmentsForTrainer,
  uploadProgressPhoto,
  upsertAnamnesisForTrainer,
} from "@/modules/assessments/service";
import {
  assertRole,
  getTrainerScopeId,
  requireAuth,
} from "@/modules/tenant/guard";

const anamnesisSchema = z.object({
  kind: z.literal("ANAMNESIS"),
  sportExperience: z.string().max(500).nullable().optional(),
  weeklyTrainingFreq: z.number().int().min(0).max(21).nullable().optional(),
  primaryGoals: z.string().max(500).nullable().optional(),
  reportedLimitations: z.string().max(1000).nullable().optional(),
  injuryHistory: z.string().max(1000).nullable().optional(),
  surgeriesHistory: z.string().max(1000).nullable().optional(),
  healthConditions: z.string().max(1000).nullable().optional(),
  voluntaryMedications: z.string().max(1000).nullable().optional(),
  preferences: z.string().max(500).nullable().optional(),
  notes: z.string().max(1000).nullable().optional(),
});

const assessmentSchema = z.object({
  kind: z.literal("ASSESSMENT"),
  assessmentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  nextAssessmentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  status: z.enum(["DRAFT", "IN_REVIEW"]).optional(),
  weightKg: z.number().min(20).max(400).nullable().optional(),
  heightCm: z.number().min(80).max(260).nullable().optional(),
  goal: z.string().max(300).nullable().optional(),
  notes: z.string().max(2000).nullable().optional(),
  measurementUnit: z.string().max(10).optional(),
  methodology: z.string().max(160).nullable().optional(),
  measurements: z.record(z.string(), z.number().nullable()).optional(),
  composition: z
    .object({
      bodyFatPercent: z.number().min(1).max(75).nullable().optional(),
      fatMassKg: z.number().min(0).max(250).nullable().optional(),
      leanMassKg: z.number().min(0).max(250).nullable().optional(),
      muscleMassKg: z.number().min(0).max(200).nullable().optional(),
      bodyWaterPercent: z.number().min(10).max(90).nullable().optional(),
      source: z.enum(["MEASURED", "ESTIMATED", "SELF_REPORTED"]).default("MEASURED"),
      formulaUsed: z.string().max(120).nullable().optional(),
      bioimpedanceJson: z.record(z.string(), z.unknown()).nullable().optional(),
      skinfoldsMmJson: z.record(z.string(), z.unknown()).nullable().optional(),
    })
    .optional(),
});

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ studentId: string }> },
) {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER"]);
    const trainerId = getTrainerScopeId(user);
    const { studentId } = await context.params;

    const [anamnesis, assessments, bodyEvolution, photos] = await Promise.all([
      getAnamnesisForTrainer(trainerId, studentId, user.id),
      listStudentAssessmentsForTrainer(trainerId, studentId, user.id),
      getBodyEvolutionSummary(studentId, trainerId),
      listProgressPhotos(user, studentId),
    ]);

    return NextResponse.json({
      anamnesis,
      assessments,
      bodyEvolution,
      photos,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ studentId: string }> },
) {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER"]);
    const trainerId = getTrainerScopeId(user);
    const { studentId } = await context.params;
    const contentType = request.headers.get("content-type") || "";

    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      const file = form.get("file");
      const poseRaw = String(form.get("pose") || "FRONT");
      const takenDate = String(
        form.get("takenDate") || new Date().toISOString().slice(0, 10),
      );
      const assessmentId = form.get("assessmentId")
        ? String(form.get("assessmentId"))
        : null;
      const notes = form.get("notes") ? String(form.get("notes")) : null;

      if (!(file instanceof File)) {
        return NextResponse.json(
          { error: "Arquivo de imagem obrigatório." },
          { status: 400 },
        );
      }

      const pose =
        poseRaw === "SIDE" || poseRaw === "BACK" ? poseRaw : ("FRONT" as const);
      const arrayBuf = await file.arrayBuffer();
      const photo = await uploadProgressPhoto(user, {
        studentId,
        pose,
        takenDate,
        buffer: Buffer.from(arrayBuf),
        shareWithTrainer: true,
        assessmentId,
        notes,
      });
      return NextResponse.json({ photo }, { status: 201 });
    }

    const body = await request.json();
    if (body?.kind === "ANAMNESIS") {
      const parsed = anamnesisSchema.parse(body);
      const anamnesis = await upsertAnamnesisForTrainer(
        trainerId,
        studentId,
        user.id,
        parsed,
      );
      return NextResponse.json({ anamnesis });
    }

    const parsed = assessmentSchema.parse(body);
    const assessment = await createPhysicalAssessment(
      trainerId,
      studentId,
      user.id,
      parsed,
    );
    return NextResponse.json({ assessment }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
