"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Card, DisclaimerFooter, ErrorState, LoadingState, Notice, SaudeShell, SectionTitle, SecondaryButton, api, useResource } from "@/components/saude/ui";

interface Item { key: string; label: string; kind: string; note: string; state: string; stateLabel: string; lastSyncedAt: string | null; records: number; lastError: string | null }
interface DataRow { id: string; provider: string; label: string; valueNumeric: number | null; valueText: string | null; unit: string | null; measuredAt: string; validationStatus: string; isEstimate: boolean; usagePermissions: string[] }

const STATE_TONE: Record<string, string> = {
  CONNECTED: "text-[#CDEF7F]",
  SYNCED: "text-[#CDEF7F]",
  SYNCING: "text-sky-300",
  NOT_CONNECTED: "text-[#A7ADA7]",
  PERMISSION_REQUIRED: "text-amber-200",
  SYNC_ERROR: "text-red-300",
  EXTERNAL_DEPENDENCY: "text-amber-200",
  UNAVAILABLE: "text-[#A7ADA7]",
};
const STATUS_LABEL: Record<string, string> = { CONFIRMED: "Confirmado", PENDING_CONFIRMATION: "Aguardando sua confirmação", DUPLICATE: "Duplicado (já registrado no app)", CONFLICT: "Conflito com outra fonte", REJECTED: "Rejeitado" };

export default function DispositivosPage() {
  return (
    <Suspense fallback={null}>
      <Content />
    </Suspense>
  );
}

const POLAR_MESSAGES: Record<string, { tone: "success" | "error"; text: string }> = {
  ok: { tone: "success", text: "Polar conectada. Os treinos dos últimos 30 dias foram trazidos para Atividades." },
  negado: { tone: "error", text: "Conexão com a Polar cancelada." },
  invalido: { tone: "error", text: "Retorno da Polar inválido ou expirado. Tente de novo." },
  consentimento: { tone: "error", text: "Aceite os termos de compartilhamento em account.polar.com e tente de novo." },
  erro: { tone: "error", text: "Não foi possível conectar a Polar." },
};

function Content() {
  const search = useSearchParams();
  const center = useResource<{ items: Item[] }>("dispositivos");
  const data = useResource<{ items: DataRow[] }>("dados");
  const [token, setToken] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: "success" | "error"; text: string } | null>(
    search.get("strava") === "ok"
      ? { tone: "success", text: "Strava conectado." }
      : search.get("strava")
        ? { tone: "error", text: "Não foi possível conectar o Strava." }
        : POLAR_MESSAGES[search.get("polar") ?? ""] ?? null,
  );

  async function act(fn: () => Promise<unknown>, ok: string) {
    setMsg(null);
    try {
      await fn();
      setMsg({ tone: "success", text: ok });
      void center.reload();
      void data.reload();
    } catch (e) {
      setMsg({ tone: "error", text: (e as Error).message });
    }
  }

  return (
    <SaudeShell title="Dispositivos e integrações" subtitle="Conexões reais e suas permissões" active="perfil">
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      <Card className="space-y-1.5">
        <p className="text-[16px] font-bold text-[#F3F5F1]">Importar arquivo de relógio</p>
        <p className="text-[13px] text-[#A7ADA7]">
          Garmin, Coros, Suunto, Polar e outros: exporte o treino em .FIT, .GPX ou .TCX no app do relógio e importe em Treinos → Atividades.
        </p>
        <Link href="/app/treinos?tab=atividades" className="inline-flex min-h-[40px] items-center text-[13px] font-semibold text-[#CDEF7F]">
          Ir para Atividades
        </Link>
      </Card>
      {center.loading && !center.data ? <LoadingState /> : center.error ? <ErrorState error={center.error} onRetry={center.reload} /> : (
        <ul className="space-y-2">
          {center.data!.items.map((i) => (
            <li key={i.key}>
              <Card className="space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[16px] font-bold text-[#F3F5F1]">{i.label}</p>
                  <span className={`shrink-0 text-[12px] font-semibold ${STATE_TONE[i.state] ?? "text-[#A7ADA7]"}`}>{i.stateLabel}</span>
                </div>
                <p className="text-[13px] text-[#A7ADA7]">{i.note}</p>
                {i.lastSyncedAt && <p className="text-[12px] text-[#A7ADA7]">Última sincronização: {new Date(i.lastSyncedAt).toLocaleString("pt-BR")} · {i.records} registro(s)</p>}
                {i.lastError && <p className="text-[12px] text-red-300">{i.lastError}</p>}
                <div className="flex flex-wrap gap-2 pt-1">
                  {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- OAuth exige navegação completa */}
                  {i.key === "STRAVA" && i.state === "NOT_CONNECTED" && <a href="/api/student/saude/strava/conectar" className="inline-flex min-h-[40px] items-center rounded-full bg-[#FC4C02] px-4 text-[13px] font-bold text-white">Conectar com Strava</a>}
                  {i.key === "STRAVA" && ["CONNECTED", "SYNCED", "SYNC_ERROR", "PERMISSION_REQUIRED"].includes(i.state) && (
                    <SecondaryButton onClick={() => act(() => api("strava-sync", { method: "POST", json: {} }), "Sincronização concluída.")}>Sincronizar agora</SecondaryButton>
                  )}
                  {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- OAuth exige navegação completa */}
                  {i.key === "POLAR" && i.state === "NOT_CONNECTED" && <a href="/api/student/atividades/polar/conectar" className="inline-flex min-h-[40px] items-center rounded-full bg-[#D90429] px-4 text-[13px] font-bold text-white">Conectar com Polar</a>}
                  {i.key === "POLAR" && ["CONNECTED", "SYNCED", "SYNC_ERROR", "PERMISSION_REQUIRED"].includes(i.state) && (
                    <SecondaryButton
                      onClick={() =>
                        act(async () => {
                          const res = await fetch("/api/student/atividades/buscar", { method: "POST" });
                          const json = await res.json();
                          if (!res.ok) throw new Error(json?.error ?? "Não foi possível sincronizar.");
                          const polar = (json.sources as Array<{ provider: string; state: string; message?: string }>).find((s) => s.provider === "POLAR");
                          if (polar?.state === "ERROR") throw new Error(polar.message ?? "Falha ao sincronizar com a Polar.");
                        }, "Treinos da Polar sincronizados.")
                      }
                    >
                      Sincronizar agora
                    </SecondaryButton>
                  )}
                  {(i.key === "APPLE_HEALTHKIT" || i.key === "ANDROID_HEALTH_CONNECT") && i.state !== "EXTERNAL_DEPENDENCY" && i.state !== "UNAVAILABLE" && (
                    <SecondaryButton onClick={() => act(async () => setToken((await api<{ token: string }>("ponte-token", { method: "POST", json: { provider: i.key, label: null } })).token), "Código gerado. Cole no app nativo.")}>Gerar código para o app</SecondaryButton>
                  )}
                  {["CONNECTED", "SYNCED", "SYNC_ERROR", "PERMISSION_REQUIRED"].includes(i.state) && !["WITHINGS", "BLE_GENERIC", "NUTRITION_SCALE"].includes(i.key) && (
                    <button type="button" onClick={() => { if (window.confirm(`Desconectar ${i.label}? O acesso é revogado na hora.`)) void act(() => api("dispositivo-desconectar", { method: "POST", json: { provider: i.key } }), "Desconectado."); }} className="min-h-[40px] px-3 text-[13px] font-semibold text-red-300">Desconectar</button>
                  )}
                  {i.key === "NUTRITION_SCALE" && <Link href="/app/saude/balanca" className="inline-flex min-h-[40px] items-center rounded-full border border-[#2C322E] px-4 text-[13px] text-[#F3F5F1]">Abrir balança</Link>}
                  {(i.key === "WITHINGS" || i.key === "BLE_GENERIC") && <Link href="/app/evolucao-corporal" className="inline-flex min-h-[40px] items-center rounded-full border border-[#2C322E] px-4 text-[13px] text-[#F3F5F1]">Gerenciar em Evolução corporal</Link>}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
      {token && (
        <Notice tone="success">
          Código do app (aparece uma única vez): <span className="break-all font-mono text-[12px]">{token}</span>
        </Notice>
      )}

      <SectionTitle>Dados recebidos</SectionTitle>
      {data.loading && !data.data ? <LoadingState /> : data.error ? <ErrorState error={data.error} onRetry={data.reload} /> : data.data!.items.length === 0 ? <Notice>Nenhum dado importado.</Notice> : (
        <ul className="space-y-2">
          {data.data!.items.map((d) => (
            <li key={d.id} className="rounded-2xl border border-[#2C322E] bg-[#191D1B] p-3 text-[14px]">
              <p className="font-semibold text-[#F3F5F1]">{d.label}{d.isEstimate ? " · estimativa do aparelho" : ""}: {d.valueNumeric ?? d.valueText} {d.unit ?? ""}</p>
              <p className="text-[12px] text-[#A7ADA7]">Origem: {d.provider} · medido em {new Date(d.measuredAt).toLocaleString("pt-BR")} · {STATUS_LABEL[d.validationStatus] ?? d.validationStatus}{d.usagePermissions.includes("OWNER_ONLY") ? " · só você vê (regra do provedor)" : ""}</p>
              {(d.validationStatus === "PENDING_CONFIRMATION" || d.validationStatus === "CONFLICT") && (
                <div className="mt-2 flex gap-2">
                  <button type="button" onClick={() => act(() => api("dado-revisao", { method: "POST", json: { id: d.id, decision: "CONFIRMED" } }), "Registro confirmado.")} className="min-h-[40px] rounded-full bg-[#CDEF7F] px-4 text-[13px] font-bold text-[#101211]">É meu, confirmar</button>
                  <button type="button" onClick={() => act(() => api("dado-revisao", { method: "POST", json: { id: d.id, decision: "REJECTED" } }), "Registro rejeitado.")} className="min-h-[40px] rounded-full border border-[#2C322E] px-4 text-[13px] text-[#F3F5F1]">Rejeitar</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <DisclaimerFooter>Nenhuma integração aparece como conectada sem autorização real. Bioimpedância é estimativa do aparelho, não exame.</DisclaimerFooter>
    </SaudeShell>
  );
}
