const CODES = ["READINESS_REQUIRED", "TRAINING_NOT_ADVISED", "CLEARANCE_REQUIRED"];

/** Se o treino depende da resposta de hoje, devolve a tela que resolve isso. */
export function getForcaStartPath(code: unknown, dayId: string): string | null {
  return typeof code === "string" && CODES.includes(code)
    ? `/app/forca?treino=${encodeURIComponent(dayId)}`
    : null;
}
