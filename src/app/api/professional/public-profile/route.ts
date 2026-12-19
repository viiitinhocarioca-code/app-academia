import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { db } from "@/lib/db";
import { upsertPublicProfessionalProfile } from "@/modules/marketplace/service";
import { requireAuth } from "@/modules/tenant/guard";

const profileSchema = z.object({
  modality: z.enum(["TRAINER", "NUTRITIONIST"]),
  displayName: z.string().min(2).max(120),
  slug: z.string().max(80).optional(),
  photoUrl: z.string().max(500).nullable().optional(),
  bio: z.string().max(1500).nullable().optional(),
  specialties: z.array(z.string().max(60)).max(15).optional(),
  goalsServed: z.array(z.string().max(60)).max(15).optional(),
  education: z.string().max(240).nullable().optional(),
  registrationCode: z.string().max(60).nullable().optional(),
  verificationDocRef: z.string().max(200).nullable().optional(),
  experienceYears: z.number().int().min(0).max(80).nullable().optional(),
  city: z.string().max(80).nullable().optional(),
  state: z.string().max(40).nullable().optional(),
  region: z.string().max(80).nullable().optional(),
  offersInPerson: z.boolean().optional(),
  offersOnline: z.boolean().optional(),
  socialLinksJson: z.record(z.string(), z.string()).optional(),
  availabilityNote: z.string().max(200).nullable().optional(),
  hourlyRateCents: z.number().int().min(0).max(5_000_000).nullable().optional(),
  isPublished: z.boolean().optional(),
});

export async function GET() {
  try {
    const user = await requireAuth();
    const profiles = await db.publicProfessionalProfile.findMany({
      where: { userId: user.id },
    });
    return NextResponse.json({ profiles });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(request: NextRequest) {
  try {
    const user = await requireAuth();
    const body = await request.json();
    const parsed = profileSchema.parse(body);
    const profile = await upsertPublicProfessionalProfile(user.id, parsed);
    return NextResponse.json({ profile });
  } catch (error) {
    return handleApiError(error);
  }
}
