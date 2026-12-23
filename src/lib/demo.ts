/**
 * Modo demonstração: ligado por `npm run demo`, só em desenvolvimento.
 * Esconde dos menus o que não faz parte da história do Raio-X. Nada é apagado.
 */
export const DEMO_MODE =
  process.env.NEXT_PUBLIC_DEMO_MODE === "1" && process.env.NODE_ENV !== "production";

export const DEMO_STEPS = [
  { key: "aluna", label: "Aluna", hint: "Marina conta como está, treina e registra as refeições" },
  { key: "personal", label: "Personal", hint: "Rafael abre o Raio-X da Marina" },
  { key: "nutri", label: "Nutri", hint: "Beatriz, a nutricionista, recebe o aviso" },
  { key: "resultado", label: "Resultado", hint: "Camila, 6 semanas depois do ajuste" },
] as const;
export type DemoStep = (typeof DEMO_STEPS)[number]["key"];
