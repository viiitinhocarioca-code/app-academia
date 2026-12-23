import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { createSessionRecord, getRequestMeta, setSessionCookie } from "@/lib/auth";
import { DEMO_MODE, DEMO_STEPS } from "@/lib/demo";
import { getDemoTarget, seedDemo } from "@/modules/demo/seed";

const schema = z.object({
  step: z.enum(DEMO_STEPS.map((s) => s.key)),
  reset: z.boolean().default(false),
});

/** Entra direto nas contas fictícias. Só existe no modo demonstração, com banco local. */
export async function POST(request: Request) {
  if (!DEMO_MODE) return NextResponse.json({ error: "Não encontrado." }, { status: 404 });
  try {
    const { step, reset } = schema.parse(await request.json());
    if (reset) await seedDemo();
    const { userId, path } = await getDemoTarget(step);
    const { rawToken, expiresAt } = await createSessionRecord(userId, await getRequestMeta());
    await setSessionCookie(rawToken, expiresAt);
    return NextResponse.json({ url: `${path}?demo=${step}` });
  } catch (error) {
    return handleApiError(error);
  }
}
