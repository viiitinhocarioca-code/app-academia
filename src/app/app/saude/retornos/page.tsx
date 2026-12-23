"use client";

import { DisclaimerFooter, ErrorState, LoadingState, Notice, SaudeShell, useResource } from "@/components/saude/ui";

interface Reply { id: string; professional: string; sourceType: string; reply: string; repliedAt: string | null }

const SOURCE: Record<string, string> = {
  WORKOUT_FEEDBACK: "Feedback de treino",
  RUN: "Corrida",
  MEAL_DIFFICULTY: "Dificuldade na refeição",
  CHECKIN: "Check-in",
  SYMPTOM: "Sintoma",
  APPLICATION: "Aplicação",
};

export default function RetornosPage() {
  const { data, error, loading, reload } = useResource<{ items: Reply[] }>("retornos");
  return (
    <SaudeShell title="Retornos da equipe" subtitle="Respostas dos seus profissionais" active="inicio">
      {loading && !data ? <LoadingState /> : error ? <ErrorState error={error} onRetry={reload} /> : data!.items.length === 0 ? (
        <Notice>Nenhum retorno ainda.</Notice>
      ) : (
        <ul className="space-y-2">
          {data!.items.map((r) => (
            <li key={r.id} className="rounded-2xl border border-[#2C322E] bg-[#191D1B] p-4">
              <p className="text-[12px] font-semibold uppercase tracking-wide text-[#A7ADA7]">
                {SOURCE[r.sourceType] ?? r.sourceType}
                {r.repliedAt ? ` · ${new Date(r.repliedAt).toLocaleDateString("pt-BR")}` : ""}
              </p>
              <p className="text-[15px] font-bold text-[#F3F5F1]">{r.professional}</p>
              <p className="mt-1 whitespace-pre-wrap break-words text-[15px] text-[#C9CEC8]">{r.reply}</p>
            </li>
          ))}
        </ul>
      )}
      <DisclaimerFooter>Este canal não é atendimento de emergência. Em emergência, ligue 192 (SAMU).</DisclaimerFooter>
    </SaudeShell>
  );
}
