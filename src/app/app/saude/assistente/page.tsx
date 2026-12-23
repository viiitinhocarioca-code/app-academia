"use client";

import Link from "next/link";
import { useState } from "react";
import { Sparkles } from "lucide-react";
import { Card, DisclaimerFooter, ErrorState, LoadingState, Notice, SaudeShell, Segmented, Toggle, useResource } from "@/components/saude/ui";

interface Summary { from: string; to: string; text: string; generatedBy: "APP" | "AI"; ai: { provider: string; model: string } | null; facts: Array<{ key: string; label: string; value: number | string; source: string }>; missing: string[] }
interface AiStatus { available: boolean; enabled: boolean; providerImplemented: boolean; consent: boolean; remainingToday: number }

export default function AssistentePage() {
  const [period, setPeriod] = useState<"semana" | "mes">("semana");
  const [useAi, setUseAi] = useState(false);
  const status = useResource<AiStatus>("ia-status");
  const summary = useResource<Summary>(`assistente?periodo=${period}${useAi ? "&ia=1" : ""}`);
  return (
    <SaudeShell title="Assistente" subtitle="Resumo dos seus registros" active="perfil">
      <Segmented label="Período" value={period} onChange={setPeriod} options={[{ value: "semana", label: "Semana" }, { value: "mes", label: "30 dias" }]} />
      {status.data && (
        <Card className="space-y-1">
          <Toggle label="Usar IA para reescrever o resumo" description={!status.data.enabled ? "IA desligada nesta plataforma." : !status.data.consent ? "Requer sua autorização em Perfil." : `Restam ${status.data.remainingToday} usos hoje.`} checked={useAi && status.data.available} onChange={(v) => setUseAi(v && status.data!.available)} />
          {!status.data.consent && status.data.enabled && <Link href="/app/saude/perfil#ia" className="text-[13px] font-semibold text-[#CDEF7F]">Autorizar uso de IA</Link>}
        </Card>
      )}
      {summary.loading && !summary.data ? <LoadingState /> : summary.error ? (
        <ErrorState error={summary.error} onRetry={() => { setUseAi(false); void summary.reload(); }} />
      ) : summary.data ? (
        <>
          <Card className="space-y-2">
            <p className="flex items-center gap-2 text-[12px] font-bold uppercase tracking-wide text-[#CDEF7F]">
              {summary.data.generatedBy === "AI" && <Sparkles className="h-4 w-4" aria-hidden="true" />}
              {summary.data.generatedBy === "AI" ? `Gerado por IA (${summary.data.ai?.provider}) a partir dos seus registros` : "Resumo dos seus registros"}
            </p>
            <p className="whitespace-pre-wrap text-[16px] leading-relaxed text-[#F3F5F1]">{summary.data.text}</p>
          </Card>
          <Card className="space-y-1">
            <p className="text-[15px] font-bold text-[#F3F5F1]">De onde vêm os números</p>
            {summary.data.facts.map((f) => (
              <Link key={f.key} href={f.source} className="flex min-h-[40px] items-center justify-between text-[14px] text-[#A7ADA7]">
                <span>{f.label}</span>
                <span className="font-semibold text-[#F3F5F1]">{f.value} ›</span>
              </Link>
            ))}
            {summary.data.missing.length > 0 && <p className="pt-1 text-[13px] text-amber-200">Registros incompletos: {summary.data.missing.join("; ")}.</p>}
          </Card>
        </>
      ) : null}
      <Notice>O assistente organiza seus registros. Ele não diagnostica, não indica dose e não substitui seu profissional.</Notice>
      <DisclaimerFooter />
    </SaudeShell>
  );
}
