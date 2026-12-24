"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Plus } from "lucide-react";
import { StudentShell } from "@/components/layout/StudentShell";
import { StudentAuthPrompt } from "@/components/student/StudentAuthGate";
import type { EvolutionPeriodFilter } from "@/modules/body-evolution/contracts";
import { WeighingFormModal } from "@/components/student/body-evolution/WeighingFormModal";
import { OverviewTab } from "@/components/student/body-evolution/OverviewTab";
import { CompositionTab } from "@/components/student/body-evolution/CompositionTab";
import { HistoryTab } from "@/components/student/body-evolution/HistoryTab";
import { ComparisonTab } from "@/components/student/body-evolution/ComparisonTab";
import { DevicesTab } from "@/components/student/body-evolution/DevicesTab";
import type { BodyEvolutionOverviewPayload } from "@/components/student/body-evolution/types";

type TabId = "overview" | "composition" | "history" | "comparison" | "devices";

const TABS: Array<{ id: TabId; label: string }> = [
  { id: "overview", label: "Visão geral" },
  { id: "composition", label: "Composição" },
  { id: "history", label: "Histórico" },
  { id: "comparison", label: "Comparativo" },
  { id: "devices", label: "Dispositivos" },
];

function BodyEvolutionContent() {
  const searchParams = useSearchParams();
  const initialTabParam = searchParams.get("tab");
  const initialAction = searchParams.get("action");

  const [activeTab, setActiveTab] = useState<TabId>(() => {
    if (initialTabParam === "comparativo") return "comparison";
    if (initialTabParam === "dispositivos") return "devices";
    if (initialTabParam === "historico") return "history";
    if (initialTabParam === "composicao") return "composition";
    return "overview";
  });
  const [period, setPeriod] = useState<EvolutionPeriodFilter>("90d");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [metricCode, setMetricCode] = useState("weight_kg");
  const [data, setData] = useState<BodyEvolutionOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [weighOpen, setWeighOpen] = useState(() => initialAction === "weigh");

  const loadData = useCallback(async () => {
    const params = new URLSearchParams({ period, metricCode });
    if (period === "custom") {
      if (customStart) params.set("startDate", customStart);
      if (customEnd) params.set("endDate", customEnd);
    }
    try {
      const res = await fetch(`/api/student/body-evolution?${params.toString()}`, {
        cache: "no-store",
      });
      if (res.status === 401 || res.status === 403) {
        setNeedsAuth(true);
        return;
      }
      if (!res.ok) {
        setError("Não foi possível carregar sua Evolução Corporal.");
        return;
      }
      const json = (await res.json()) as BodyEvolutionOverviewPayload;
      setData(json);
      setNeedsAuth(false);
      setError(null);
    } catch {
      setError("Sem conexão para carregar Evolução Corporal.");
    } finally {
      setLoading(false);
    }
  }, [period, metricCode, customStart, customEnd]);

  useEffect(() => {
    const id = window.setTimeout(() => void loadData(), 0);
    return () => window.clearTimeout(id);
  }, [loadData]);

  useEffect(() => {
    if (!data || activeTab !== "devices") return;
    if (window.location.hash === "#privacidade") {
      const id = window.setTimeout(() => {
        document.querySelector("#privacidade")?.scrollIntoView({ behavior: "smooth" });
      }, 60);
      return () => window.clearTimeout(id);
    }
  }, [data, activeTab]);

  async function handleConfirmPending(assessmentId: string) {
    const res = await fetch(`/api/student/body-evolution/${assessmentId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirmMeasurement: true }),
    });
    if (res.ok) await loadData();
  }

  return (
    <StudentShell
      header={
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <Link
              href="/app"
              aria-label="Voltar ao início"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#2D302D] bg-[#181A19] text-[#F5F5F5]"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <h1 className="truncate text-base font-bold text-[#F5F5F5]">
              Evolução Corporal
            </h1>
          </div>

          <button
            type="button"
            onClick={() => setWeighOpen(true)}
            className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-full bg-[#CBEA77] px-3 text-xs font-bold text-[#0D0F0F]"
          >
            <Plus className="h-3.5 w-3.5" />
            Registrar
          </button>
        </div>
      }
    >
      {needsAuth ? (
        <StudentAuthPrompt onAuthenticated={loadData} />
      ) : loading ? (
        <div className="space-y-3 pt-1">
          <div className="h-10 animate-pulse rounded-full bg-[#181A19]" />
          <div className="grid grid-cols-2 gap-2.5">
            <div className="h-24 animate-pulse rounded-[16px] bg-[#181A19]" />
            <div className="h-24 animate-pulse rounded-[16px] bg-[#181A19]" />
          </div>
          <div className="h-52 animate-pulse rounded-[18px] bg-[#181A19]" />
        </div>
      ) : error || !data ? (
        <div className="rounded-[16px] border border-red-400/30 bg-red-500/10 p-4 text-xs text-red-200">
          {error ?? "Sem dados disponíveis."}
        </div>
      ) : (
        <div className="space-y-4">
          {/* Abas horizontais deslizáveis sem quebra estranha */}
          <div
            role="tablist"
            aria-label="Seções de Evolução Corporal"
            className="flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {TABS.map((t) => {
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  role="tab"
                  aria-selected={active}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`min-h-[36px] shrink-0 whitespace-nowrap rounded-full border px-3.5 text-xs font-semibold transition-colors ${
                    active
                      ? "border-[#CBEA77] bg-[#CBEA77] text-[#0D0F0F]"
                      : "border-[#2D302D] bg-[#181A19] text-[#A1A1AA] hover:text-[#F5F5F5]"
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          {activeTab === "overview" && (
            <OverviewTab
              data={data}
              period={period}
              customStart={customStart}
              customEnd={customEnd}
              onChangePeriod={setPeriod}
              onChangeCustomRange={(s, e) => {
                setCustomStart(s);
                setCustomEnd(e);
              }}
              onChangeMetric={setMetricCode}
              onOpenWeighModal={() => setWeighOpen(true)}
              onConfirmPending={handleConfirmPending}
            />
          )}

          {activeTab === "composition" && <CompositionTab data={data} />}

          {activeTab === "history" && <HistoryTab history={data.history} />}

          {activeTab === "comparison" && <ComparisonTab data={data} />}

          {activeTab === "devices" && (
            <DevicesTab data={data} onReload={loadData} />
          )}

          <WeighingFormModal
            open={weighOpen}
            onClose={() => setWeighOpen(false)}
            onSaved={loadData}
            defaultHeightCm={data.student.heightCm}
          />
        </div>
      )}
    </StudentShell>
  );
}

export default function BodyEvolutionPage() {
  return (
    <Suspense
      fallback={
        <StudentShell>
          <div className="h-48 animate-pulse rounded-[18px] bg-[#181A19]" />
        </StudentShell>
      }
    >
      <BodyEvolutionContent />
    </Suspense>
  );
}
