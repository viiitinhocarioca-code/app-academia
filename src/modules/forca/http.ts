import { NextResponse } from "next/server";
import { z } from "zod";
import type { RaioXViewer } from "@/modules/raio-x/service";
import {
  addEasyProtein,
  applyForcaProgram,
  confirmClearance,
  getProForca,
  inviteToForca,
  recordChairTestByPro,
  removeEasyProtein,
} from "./service";

const schema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("INVITE") }),
  z.object({ type: z.literal("CONFIRM_CLEARANCE") }),
  z.object({ type: z.literal("APPLY_PROGRAM"), key: z.enum(["START", "MAINTAIN", "HOME"]) }),
  z.object({ type: z.literal("CHAIR_TEST"), repetitions: z.number().int().min(0).max(60) }),
  z.object({
    type: z.literal("ADD_PROTEIN"),
    name: z.string().trim().min(2).max(80),
    portion: z.string().trim().min(1).max(60),
    proteinGrams: z.number().min(0).max(100).nullable(),
  }),
  z.object({ type: z.literal("REMOVE_PROTEIN"), id: z.string().min(1) }),
]);

export async function handleProForcaAction(viewer: RaioXViewer, studentId: string, body: unknown) {
  const input = schema.parse(body);
  let message = "Salvo.";
  let planId: string | null = null;
  switch (input.type) {
    case "INVITE":
      message = (await inviteToForca(viewer, studentId))
        ? "Convite enviado."
        : "Você já convidou esta semana.";
      break;
    case "CONFIRM_CLEARANCE":
      await confirmClearance(viewer, studentId);
      message = "Liberação médica confirmada.";
      break;
    case "APPLY_PROGRAM":
      ({ planId } = await applyForcaProgram(viewer, studentId, input.key));
      message = "Rascunho criado. Revise e publique.";
      break;
    case "CHAIR_TEST":
      await recordChairTestByPro(viewer, studentId, input.repetitions);
      break;
    case "ADD_PROTEIN":
      await addEasyProtein(viewer, studentId, {
        name: input.name,
        portion: input.portion,
        proteinGrams: input.proteinGrams,
      });
      break;
    case "REMOVE_PROTEIN":
      await removeEasyProtein(viewer, studentId, input.id);
      break;
  }
  return NextResponse.json({ message, planId, forca: await getProForca(viewer, studentId) });
}
