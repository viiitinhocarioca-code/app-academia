import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { getRequestMeta } from "@/lib/auth";
import { registerProfessionalAccount } from "@/modules/multiprofessional/service";

const registerSchema = z.object({
  name: z.string().min(2).max(120),
  email: z.string().email().max(180),
  password: z.string().min(8).max(120),
  modalities: z
    .array(z.enum(["TRAINER", "NUTRITIONIST", "MERCHANT"]))
    .min(1)
    .max(3),
  cref: z.string().max(40).nullable().optional(),
  crn: z.string().max(40).nullable().optional(),
  brandName: z.string().max(120).nullable().optional(),
  clinicName: z.string().max(120).nullable().optional(),
  businessName: z.string().max(120).nullable().optional(),
  documentNumber: z.string().max(40).nullable().optional(),
  city: z.string().max(80).nullable().optional(),
  state: z.string().max(40).nullable().optional(),
  whatsapp: z.string().max(40).nullable().optional(),
  lgpdConsent: z.boolean(),
});

export async function POST(request: NextRequest) {
  try {
    const meta = await getRequestMeta();
    const body = await request.json();
    const parsed = registerSchema.parse(body);

    const account = await registerProfessionalAccount({
      ...parsed,
      ipAddress: meta.ipAddress,
    });
    return NextResponse.json(
      {
        account,
        message:
          "Solicitação recebida. Seus perfis profissionais aguardam verificação e aprovação do administrador.",
      },
      { status: 201 },
    );
  } catch (error) {
    return handleApiError(error);
  }
}
