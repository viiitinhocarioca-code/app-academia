import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { getCurrentSessionUser } from "@/lib/auth";
import { createSportEvent, listSportEvents } from "@/modules/events/service";
import { assertRole, requireAuth } from "@/modules/tenant/guard";

const createSchema = z.object({
  title: z.string().min(3).max(140),
  description: z.string().min(5).max(1500),
  eventType: z.enum(["RACE", "GROUP_CLASS", "WORKSHOP", "MEETUP", "CHALLENGE", "OTHER"]),
  eventDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  eventTime: z.string().max(10).nullable().optional(),
  location: z.string().max(200).nullable().optional(),
  city: z.string().max(80).nullable().optional(),
  organizerName: z.string().min(2).max(120),
  organizationId: z.string().nullable().optional(),
  maxParticipants: z.number().int().min(1).max(100000).nullable().optional(),
  rules: z.string().max(1000).nullable().optional(),
  externalUrl: z.string().url().max(400).nullable().optional(),
});

export async function GET(request: NextRequest) {
  try {
    const user = await getCurrentSessionUser();
    const city = request.nextUrl.searchParams.get("city") ?? undefined;
    const events = await listSportEvents(user?.id ?? null, city);
    return NextResponse.json({ events });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER", "NUTRITIONIST", "ADMIN"]);
    const body = await request.json();
    const parsed = createSchema.parse(body);
    const event = await createSportEvent(user.id, parsed);
    return NextResponse.json({ event }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
