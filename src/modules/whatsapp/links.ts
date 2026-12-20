export type WhatsAppIntent =
  | "GENERAL_TRAINER"
  | "GENERAL_NUTRITIONIST"
  | "EXERCISE_QUESTION"
  | "REQUEST_SUBSTITUTION"
  | "SEND_FORM_VIDEO"
  | "MEAL_QUESTION";

export function sanitizePhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 15) return null;
  return digits.length > 11 ? digits : `55${digits}`;
}

/**
 * Monta mensagens contextuais seguras para WhatsApp.
 * Nunca envia automaticamente e NUNCA inclui dados clínicos, avaliações ou prescrições completas.
 */
export function buildContextualWhatsAppLink(params: {
  phoneDigits: string;
  intent: WhatsAppIntent;
  workoutLabel?: string | null;
  exerciseName?: string | null;
  mealName?: string | null;
}): string {
  const safePhone = sanitizePhone(params.phoneDigits);
  if (!safePhone) {
    throw new Error("Número de WhatsApp inválido.");
  }
  let msg = "Olá! Gostaria de falar com você pelo app ApexFit.";
  switch (params.intent) {
    case "EXERCISE_QUESTION":
      msg = `Olá! Estou realizando${params.workoutLabel ? ` o ${params.workoutLabel}` : " meu treino"} e gostaria de tirar uma dúvida sobre${params.exerciseName ? ` o exercício ${params.exerciseName}` : " o exercício atual"}.`;
      break;
    case "REQUEST_SUBSTITUTION":
      msg = `Olá! O aparelho está ocupado${params.exerciseName ? ` (${params.exerciseName})` : ""}. Qual substituição você recomenda?`;
      break;
    case "SEND_FORM_VIDEO":
      msg = `Olá! Gostaria de enviar um vídeo da execução${params.exerciseName ? ` de ${params.exerciseName}` : ""} para avaliação.`;
      break;
    case "MEAL_QUESTION":
      msg = `Olá! Tenho uma dúvida sobre${params.mealName ? ` a refeição ${params.mealName}` : " meu plano alimentar"}.`;
      break;
    case "GENERAL_NUTRITIONIST":
      msg = "Olá! Gostaria de tirar uma dúvida sobre meu acompanhamento nutricional.";
      break;
    case "GENERAL_TRAINER":
      msg = "Olá! Gostaria de falar sobre meu treino.";
      break;
  }
  return `https://wa.me/${safePhone}?text=${encodeURIComponent(msg)}`;
}

