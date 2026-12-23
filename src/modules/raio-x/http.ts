import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getRaioX,
  notifyOtherProfessional,
  RAIO_X_ACTIONS,
  RAIO_X_RULES,
  requestRaioXAccess,
  resolveRaioXRule,
  type RaioXViewer,
} from "./service";

const actionSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("RESOLVE"),
    rule: z.enum(RAIO_X_RULES),
    action: z.enum(RAIO_X_ACTIONS),
  }),
  z.object({ type: z.literal("NOTIFY"), rule: z.enum(RAIO_X_RULES) }),
  z.object({ type: z.literal("REQUEST_ACCESS") }),
]);

/** Ações comuns às rotas do personal e do nutricionista. */
export async function handleRaioXAction(viewer: RaioXViewer, studentId: string, body: unknown) {
  const input = actionSchema.parse(body);
  let message: string;
  if (input.type === "RESOLVE") {
    await resolveRaioXRule(viewer, studentId, input.rule, input.action);
    message = input.action === "ADJUSTED" ? "Marcado como ajustado." : "Descartado por 14 dias.";
  } else if (input.type === "NOTIFY") {
    await notifyOtherProfessional(viewer, studentId, input.rule);
    message = "Profissional avisado.";
  } else {
    const { sent } = await requestRaioXAccess(viewer, studentId);
    message = sent ? "Pedido enviado ao aluno." : "Você já pediu esta semana.";
  }
  return NextResponse.json({ message, raioX: await getRaioX(viewer, studentId) });
}
