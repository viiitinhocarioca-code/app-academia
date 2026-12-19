import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { searchMarketplaceProfessionals } from "@/modules/marketplace/service";

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams;
    const modRaw = (sp.get("modality") ?? "").toUpperCase();
    const modality =
      modRaw === "TRAINER" || modRaw === "NUTRITIONIST" ? modRaw : undefined;
    const profiles = await searchMarketplaceProfessionals({
      query: sp.get("q") ?? undefined,
      modality,
      specialty: sp.get("specialty") ?? undefined,
      city: sp.get("city") ?? undefined,
      region: sp.get("region") ?? undefined,
      onlineOnly: sp.get("onlineOnly") === "true",
      inPersonOnly: sp.get("inPersonOnly") === "true",
      goal: sp.get("goal") ?? undefined,
    });
    return NextResponse.json({ profiles });
  } catch (error) {
    return handleApiError(error);
  }
}
