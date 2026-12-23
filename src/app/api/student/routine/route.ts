import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  createRoutineScheduledItem,
  deleteRoutineScheduledItem,
  getStudentRoutine,
  updateRoutineItemStatus,
  updateRoutineScheduledItemDetails,
} from "@/modules/routine/service";
import {
  assertRole,
  getStudentScopeId,
  requireAuth,
} from "@/modules/tenant/guard";

const toggleItemSchema = z.object({
  itemId: z.string().min(1),
  status: z.enum([
    "PENDING",
    "IN_PROGRESS",
    "COMPLETED",
    "PARTIALLY_COMPLETED",
    "MISSED",
    "CANCELLED",
    "RESCHEDULED",
  ]),
  scheduledDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

const createHabitSchema = z.object({
  title: z.string().min(2).max(120),
  description: z.string().max(400).nullable().optional(),
  scheduledDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  scheduledTime: z.string().max(10).nullable().optional(),
});

const editHabitSchema = z.object({
  itemId: z.string().min(1),
  title: z.string().min(2).max(120),
  description: z.string().max(400).nullable().optional(),
  scheduledDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  scheduledTime: z.string().max(10).nullable().optional(),
});

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["STUDENT"]);
    const studentId = getStudentScopeId(user);
    const dateParam = request.nextUrl.searchParams.get("date") ?? undefined;
    const routine = await getStudentRoutine(studentId, dateParam);
    return NextResponse.json(routine);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["STUDENT"]);
    const studentId = getStudentScopeId(user);
    const body = await request.json();
    const parsed = createHabitSchema.parse(body);

    const created = await createRoutineScheduledItem(
      null,
      studentId,
      {
        type: "HABIT",
        title: parsed.title,
        description: parsed.description ?? null,
        scheduledDate: parsed.scheduledDate,
        scheduledTime: parsed.scheduledTime ?? null,
      },
      user.id,
    );
    const routine = await getStudentRoutine(studentId, parsed.scheduledDate);
    return NextResponse.json({ created, routine }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["STUDENT"]);
    const studentId = getStudentScopeId(user);
    const body = await request.json();
    const parsed = toggleItemSchema.parse(body);

    const updated = await updateRoutineItemStatus(
      studentId,
      parsed.itemId,
      parsed.status,
      parsed.scheduledDate,
    );
    const routine = await getStudentRoutine(studentId, updated.scheduledDate);
    return NextResponse.json({ updated, routine });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["STUDENT"]);
    const studentId = getStudentScopeId(user);
    const body = await request.json();
    const parsed = editHabitSchema.parse(body);

    const updated = await updateRoutineScheduledItemDetails(studentId, parsed.itemId, {
      title: parsed.title,
      description: parsed.description ?? null,
      scheduledDate: parsed.scheduledDate,
      scheduledTime: parsed.scheduledTime ?? null,
    });
    const routine = await getStudentRoutine(studentId, updated.scheduledDate);
    return NextResponse.json({ updated, routine });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["STUDENT"]);
    const studentId = getStudentScopeId(user);
    const itemId = request.nextUrl.searchParams.get("itemId")?.trim();
    if (!itemId) {
      return NextResponse.json(
        { error: "Identificador da atividade ausente." },
        { status: 400 },
      );
    }

    const result = await deleteRoutineScheduledItem(studentId, itemId);
    const dateParam = request.nextUrl.searchParams.get("date") ?? result.scheduledDate;
    const routine = await getStudentRoutine(studentId, dateParam);
    return NextResponse.json({ deleted: true, routine });
  } catch (error) {
    return handleApiError(error);
  }
}
