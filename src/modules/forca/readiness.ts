import { db } from "@/lib/db";
import { formatLocalDate, normalizeTimezone } from "@/lib/timezone";
import { HttpError } from "@/modules/tenant/guard";

/** Decide o tipo de treino de hoje. Quem não participa do módulo treina normalmente. */
export async function resolveTrainingMode(studentId: string): Promise<"NORMAL" | "SHORT"> {
  const enrollment = await db.strengthCareEnrollment.findUnique({
    where: { studentId },
    include: { student: { select: { timezone: true } } },
  });
  if (!enrollment) return "NORMAL";
  const localDate = formatLocalDate(new Date(), normalizeTimezone(enrollment.student.timezone));
  const today = await db.dailyWellness.findUnique({
    where: { studentId_localDate: { studentId, localDate } },
  });
  // Sinal de alerta vale o dia todo, mesmo para quem sair do módulo.
  if (!enrollment.active && today?.decision !== "EMERGENCY") return "NORMAL";
  if (enrollment.needsClearance && !enrollment.clearanceConfirmedAt) {
    throw new HttpError(
      409,
      "CLEARANCE_REQUIRED",
      "Leve a liberação do médico ao seu personal antes de começar a treinar.",
    );
  }
  if (!today) {
    throw new HttpError(409, "READINESS_REQUIRED", "Antes de começar, conte como você está hoje.");
  }
  if (today.decision === "REST" || today.decision === "EMERGENCY") {
    throw new HttpError(409, "TRAINING_NOT_ADVISED", "Hoje é dia de descansar.");
  }
  return today.decision === "SHORT" ? "SHORT" : "NORMAL";
}
