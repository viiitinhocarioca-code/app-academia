import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  createClinicAppointment,
  listClinicAppointments,
  updateClinicAppointmentStatus,
} from "@/modules/clinic/service";
import { requireAuth } from "@/modules/tenant/guard";

const createSchema = z.object({
  unitId: z.string().nullable().optional(),
  studentId: z.string().min(1),
  professionalUserId: z.string().min(1),
  appointmentType: z.enum(["CONSULTATION", "ASSESSMENT", "PERSONAL_SESSION", "FOLLOW_UP"]),
  startsAt: z.string().min(10),
  endsAt: z.string().min(10),
  notes: z.string().max(400).nullable().optional(),
});

const patchSchema = z.object({
  startsAt:z.iso.datetime().optional(),
  endsAt:z.iso.datetime().optional(),
  appointmentId: z.string().min(1),
  status: z.enum(["CONFIRMED", "COMPLETED", "CANCELLED", "NO_SHOW", "RESCHEDULED"]),
});

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ orgId: string }> },
) {
  try {
    const user = await requireAuth();
    const { orgId } = await context.params;
    const sp = request.nextUrl.searchParams;
    const appointments = await listClinicAppointments(user.id, orgId, {
      unitId: sp.get("unitId") || undefined,
      professionalUserId: sp.get("professionalUserId") || undefined,
      from: sp.get("from") || undefined,
      to: sp.get("to") || undefined,
    });
    return NextResponse.json({ appointments });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ orgId: string }> },
) {
  try {
    const user = await requireAuth();
    const { orgId } = await context.params;
    const body = await request.json();
    const parsed = createSchema.parse(body);
    const appointment = await createClinicAppointment(user.id, orgId, parsed);
    return NextResponse.json({ appointment }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ orgId: string }> },
) {
  try {
    const user = await requireAuth();
    const { orgId } = await context.params;
    const body = await request.json();
    const parsed = patchSchema.parse(body);
    const appointment = await updateClinicAppointmentStatus(
      user.id,
      orgId,
      parsed.appointmentId,
      parsed.status,parsed,
    );
    return NextResponse.json({ appointment });
  } catch (error) {
    return handleApiError(error);
  }
}
