import { reviewProgram } from "@/modules/programs/review";
import { db } from "@/lib/db";
import { recordAuditLog } from "@/lib/audit";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  createTrainingProgram,
  duplicateTrainingProgram,
  listTrainingPrograms,
  toggleFavoriteProgram,
} from "@/modules/programs/service";
import { assertRole, requireAuth } from "@/modules/tenant/guard";

const createSchema = z.object({
  baseId: z.string().optional(),
  scope: z.enum(["PRIVATE", "ORGANIZATION"]).optional(),
  organizationId: z.string().nullable().optional(),
  name: z.string().min(2).max(140),
  description: z.string().min(5).max(1500),
  category: z.string().min(2).max(60),
  goal: z.string().min(2).max(120),
  level: z.string().default("INTERMEDIATE"),
  modality: z.string().default("STRENGTH"),
  divisionType: z.string().default("ABC"),
  frequencyPerWeek: z.number().int().min(1).max(7).default(3),
  estimatedMinutes: z.number().int().min(15).max(180).default(50),
  plannedWeeks: z.number().int().min(1).max(52).default(8),
  environmentType: z.string().default("CONVENTIONAL"),
  requiredEquipment: z.array(z.string()).optional(),
  restrictionsJson: z.record(z.string(), z.unknown()).nullable().optional(),
  daysJson: z
    .array(
      z.object({
        label: z.string(),
        name: z.string(),
        exercises: z.array(
          z.object({
            exerciseId: z.string().nullable().optional(),
            namePt: z.string(),
            sets: z.number().int().min(1).max(20),
            repsRange: z.string(),
            restSeconds: z.number().int().min(0).max(600).optional(),
            trainingMethod: z.string().optional(),
            notes: z.string().nullable().optional(),
          }),
        ).min(1).max(40),
      }),
    )
    .min(1).max(14),
  referencesText: z.string().nullable().optional(),
});

const patchSchema = z.object({
  action: z.enum(["FAVORITE", "DUPLICATE", "ARCHIVE", "VALIDATE", "SUBMIT", "PUBLISH", "REJECT"]),
  programId: z.string().min(1),
});

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER", "ADMIN"]);
    const sp = request.nextUrl.searchParams;
    const programs = await listTrainingPrograms({
      userId: user.id,
      scope: sp.get("scope") || undefined,
      category: sp.get("category") || undefined,
      environmentType: sp.get("environmentType") || undefined,
      search: sp.get("search") || undefined,
    });
    return NextResponse.json({ programs: programs.map(p => ({...p, isFavoritedBy: undefined,
      favorite: p.isFavoritedBy.includes(user.id), mine: p.authorUserId === user.id })) });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER", "ADMIN"]);
    const body = await request.json();
    const parsed = createSchema.parse(body);
    const program = await createTrainingProgram(user.id, parsed, user.role === "ADMIN");
    return NextResponse.json({ program }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER", "ADMIN"]);
    const body = await request.json();
    const parsed = patchSchema.parse(body);
    if (parsed.action === "SUBMIT" || parsed.action === "PUBLISH" || parsed.action === "REJECT") {
      return NextResponse.json(await reviewProgram(user.id, parsed.programId, parsed.action));
    }
    if (parsed.action === "ARCHIVE" || parsed.action === "VALIDATE") {
      const target = await db.trainingProgram.findFirstOrThrow({
        where: { id: parsed.programId, authorUserId: user.id, isArchived: false }
      });
      const archive = parsed.action === "ARCHIVE";
      if (target.scope === "OFFICIAL" && !archive)
        return NextResponse.json({error:"Use a fila de revisão oficial."},{status:403});
      if (!archive) assertRole(user, ["TRAINER"]);
      await db.trainingProgram.update({ where: { id: target.id }, data: {
        isArchived: archive, validationStatus: archive ? "ARCHIVED" : "VALIDATED",
      } });
      await recordAuditLog({ actorUserId:user.id, action:"PROGRAM_"+parsed.action,
        entityType:"TrainingProgram", entityId:target.id, metadata:{version:target.version} });
      return NextResponse.json({ ok: true });
    }
    const program =
      parsed.action === "DUPLICATE"
        ? await duplicateTrainingProgram(user.id, parsed.programId)
        : await toggleFavoriteProgram(user.id, parsed.programId);
    return NextResponse.json({ program: {...program, isFavoritedBy: undefined} });
  } catch (error) {
    return handleApiError(error);
  }
}