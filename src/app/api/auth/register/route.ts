import { NextResponse } from "next/server";
import { recordAuditLog } from "@/lib/audit";
import { getRequestMeta } from "@/lib/auth";

/**
 * Cadastro público irrestrito de administradores e personais é bloqueado por segurança.
 * Alunos entram exclusivamente por convite emitido por um Personal Trainer (/api/auth/activate).
 */
export async function POST() {
  const meta = await getRequestMeta();
  await recordAuditLog({
    action: "PUBLIC_REGISTER_BLOCKED",
    entityType: "User",
    metadata: { reason: "Cadastro público irrestrito desabilitado." },
    ipAddress: meta.ipAddress,
  });

  return NextResponse.json(
    {
      error:
        "Cadastro público desabilitado. Alunos devem usar o link de convite enviado pelo seu personal trainer.",
      code: "PUBLIC_REGISTRATION_DISABLED",
    },
    { status: 403 },
  );
}
