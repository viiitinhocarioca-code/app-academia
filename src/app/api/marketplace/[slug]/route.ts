import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  createProfessionalLead,
  getPublicProfileBySlug,
} from "@/modules/marketplace/service";
import { HttpError } from "@/modules/tenant/guard";

const leadSchema = z.object({
  visitorName: z.string().min(2).max(120),
  visitorEmail: z.string().email().max(180),
  visitorPhone: z.string().max(40).nullable().optional(),
  goal: z.string().max(200).nullable().optional(),
  message: z.string().max(1000).nullable().optional(),
});

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  try {
    const { slug } = await context.params;
    const profile = await getPublicProfileBySlug(slug);
    return NextResponse.json({ profile });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  try {
    const { slug } = await context.params;
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anon";
    const rl = checkRateLimit(`lead:${ip}`, 10, 600_000);
    if (!rl.allowed) {
      throw new HttpError(429, "RATE_LIMITED", "Muitas solicitações enviadas em sequência.");
    }
    const body = await request.json();
    const parsed = leadSchema.parse(body);
    const lead = await createProfessionalLead({ slug, ...parsed });
    return NextResponse.json({ lead: { id: lead.id, status: lead.status } }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
