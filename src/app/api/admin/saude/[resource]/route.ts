import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { adminTechOverview, FEATURE_FLAGS, listFlags, setFlag, type FeatureKey } from "@/modules/saude/flags";
import { adminListProfessionalProfiles, adminReviewProfessionalProfile } from "@/modules/saude/pro";
import { HttpError, requireAuth } from "@/modules/tenant/guard";

/** Administração técnica do Minha Saúde. Nenhuma rota aqui devolve dado clínico de paciente. */
type Ctx = { params: Promise<{ resource: string }> };

async function admin() {
  const user = await requireAuth();
  if (user.role !== "ADMIN") throw new HttpError(403, "FORBIDDEN_ROLE", "Somente administradores.");
  return user;
}

export async function GET(request: Request, ctx: Ctx) {
  try {
    await admin();
    const { resource } = await ctx.params;
    const p = Object.fromEntries(new URL(request.url).searchParams.entries());
    if (resource === "visao") return NextResponse.json(await adminTechOverview());
    if (resource === "flags") return NextResponse.json({ items: await listFlags() });
    if (resource === "profissionais") return NextResponse.json({ items: await adminListProfessionalProfiles(p.status) });
    throw new HttpError(404, "RESOURCE_NOT_FOUND", "Recurso desconhecido.");
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request, ctx: Ctx) {
  try {
    const user = await admin();
    const { resource } = await ctx.params;
    const body = await request.json();
    if (resource === "flags") {
      const keys = Object.keys(FEATURE_FLAGS) as [FeatureKey, ...FeatureKey[]];
      const input = z.object({ key: z.enum(keys), enabled: z.boolean() }).parse(body);
      await setFlag(user, input.key, input.enabled);
      return NextResponse.json({ ok: true });
    }
    if (resource === "profissionais") {
      const input = z.object({ id: z.string().min(1), status: z.enum(["APPROVED", "SUSPENDED"]) }).parse(body);
      return NextResponse.json({ status: await adminReviewProfessionalProfile(user, input.id, input.status) });
    }
    throw new HttpError(404, "RESOURCE_NOT_FOUND", "Recurso desconhecido.");
  } catch (error) {
    return handleApiError(error);
  }
}
