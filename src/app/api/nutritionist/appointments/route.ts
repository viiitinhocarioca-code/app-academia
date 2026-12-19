import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  createNutritionAppointment,
  listNutritionAppointments,
  updateNutritionAppointmentStatus,
} from "@/modules/nutrition/service";
import { getNutritionistScopeId, requireAuth } from "@/modules/tenant/guard";

const createSchema = z.object({
  studentId: z.string().min(1),
  title: z.string().max(120).optional(),
  scheduledDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  scheduledTime: z.string().regex(/^\d{2}:\d{2}$/),
  durationMin: z.number().int().min(15).max(180).optional(),
  privateNotes: z.string().max(1000).nullable().optional(),
  studentNotes: z.string().max(500).nullable().optional(),
  returnDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
});

const patchSchema = z.object({
  appointmentId: z.string().min(1),
  status: z.enum(["SCHEDULED", "COMPLETED", "NO_SHOW", "CANCELLED", "RESCHEDULED"]),
  scheduledDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  scheduledTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  privateNotes: z.string().max(1000).nullable().optional(),
});

export async function GET() {
  try {
    const user = await requireAuth();
    const nutritionistId = getNutritionistScopeId(user);
    const appointments = await listNutritionAppointments(nutritionistId);
    return NextResponse.json({ appointments });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    const nutritionistId = getNutritionistScopeId(user);
    const body = await request.json();
    const parsed = createSchema.parse(body);
    const appointment = await createNutritionAppointment(
      nutritionistId,
      user.id,
      parsed,
    );
    return NextResponse.json({ appointment }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const user = await requireAuth();
    const nutritionistId = getNutritionistScopeId(user);
    const body = await request.json();
    const parsed = patchSchema.parse(body);
    const appointment = await updateNutritionAppointmentStatus(
      nutritionistId,
      parsed.appointmentId,
      user.id,
      parsed,
    );
    return NextResponse.json({ appointment });
  } catch (error) {
    return handleApiError(error);
  }
}
