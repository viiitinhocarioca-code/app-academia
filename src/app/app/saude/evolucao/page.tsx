"use client";

import Link from "next/link";
import { useState } from "react";
import { Droplet, Dumbbell, Footprints, Heart, Scale, Utensils } from "lucide-react";
import { LineChart } from "@/components/saude/charts";
import {
  Card,
  DisclaimerFooter,
  ErrorState,
  LoadingState,
  Notice,
  SaudeShell,
  Segmented,
  SectionTitle,
  TextInput,
  addDays,
  fmtDateBr,
  fmtDecimal,
  todayLocal,
  useResource,
} from "@/components/saude/ui";

interface Evolution {
  from: string;
  to: string;
  weight: Array<{ date: string; value: number; source: string }>;
  weightSummary: { initial: number; current: number; variation: number; initialDate: string; currentDate: string } | null;
  metrics: Array<{ code: string; label: string; unit: string; points: Array<{ date: string; value: number; unit: string; origin: string; source: string }> }>;
  complementary: {
    workouts: number;
    runs: number;
    distanceKm: number;
    mealLogs: number;
    hydrationDays: number;
    hydrationAvgMl: number | null;
    wellbeing: Array<{ date: string; value: number }>;
  };
}

const SOURCE_LABEL: Record<string, string> = {
  MANUAL_SIMPLE: "Registro manual",
  MANUAL_COMPLETE: "Registro manual completo",
  PROFESSIONAL_ASSESSMENT: "Avaliação profissional",
  BLUETOOTH_SCALE: "Balança Bluetooth",
  WITHINGS_API: "Withings",
  APPLE_HEALTHKIT: "Apple Saúde",
  ANDROID_HEALTH_CONNECT: "Health Connect",
  GARMIN_API: "Garmin",
  OTHER_API: "Integração",
};

export default function EvolucaoSaudePage() {
  const today = todayLocal();
  const [period, setPeriod] = useState<"week" | "month" | "custom">("month");
  const [customFrom, setCustomFrom] = useState(addDays(today, -90));
  const [customTo, setCustomTo] = useState(today);
  const from = period === "week" ? addDays(today, -6) : period === "month" ? addDays(today, -29) : customFrom;
  const to = period === "custom" ? customTo : today;
  const { data, error, loading, reload } = useResource<Evolution>(`evolucao?from=${from}&to=${to}`);

  return (
    <SaudeShell title="Minha evolução" subtitle="Registros corporais e atividades" active="evolucao">
      <Segmented
        label="Período"
        value={period}
        onChange={setPeriod}
        options={[
          { value: "week", label: "Semana" },
          { value: "month", label: "Mês" },
          { value: "custom", label: "Período" },
        ]}
      />
      {period === "custom" && (
        <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
          <TextInput label="De" type="date" value={customFrom} max={customTo} onChange={(e) => setCustomFrom(e.target.value)} />
          <TextInput label="Até" type="date" value={customTo} max={today} onChange={(e) => setCustomTo(e.target.value)} />
        </div>
      )}

      {loading && !data ? (
        <LoadingState />
      ) : error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : data ? (
        <>
          <SectionTitle>Peso</SectionTitle>
          {data.weightSummary ? (
            <div className="grid grid-cols-3 gap-2">
              <Stat label="Inicial" value={`${fmtDecimal(data.weightSummary.initial, 1)} kg`} sub={fmtDateBr(data.weightSummary.initialDate)} />
              <Stat label="Atual" value={`${fmtDecimal(data.weightSummary.current, 1)} kg`} sub={fmtDateBr(data.weightSummary.currentDate)} />
              <Stat
                label="Variação"
                value={`${data.weightSummary.variation > 0 ? "+" : ""}${fmtDecimal(data.weightSummary.variation, 1)} kg`}
                sub="no período"
              />
            </div>
          ) : (
            <Notice>Nenhuma pesagem no período.</Notice>
          )}
          {data.weight.length > 0 && (
            <Card>
              <LineChart
                ariaLabel="Peso no período"
                unit="kg"
                points={data.weight.map((w) => ({ date: w.date, value: w.value, label: `${fmtDateBr(w.date)} · ${SOURCE_LABEL[w.source] ?? w.source}` }))}
              />
            </Card>
          )}

          <SectionTitle>Composição corporal</SectionTitle>
          {data.metrics.length === 0 ? (
            <Notice>Sem medições de composição no período. O app não estima composição a partir do peso.</Notice>
          ) : (
            data.metrics.map((m) => (
              <Card key={m.code} className="space-y-2">
                <p className="text-[16px] font-bold text-[#F3F5F1]">{m.label}</p>
                <LineChart
                  ariaLabel={m.label}
                  unit={m.unit}
                  points={m.points.map((p) => ({ date: p.date, value: p.value, label: `${fmtDateBr(p.date)} · ${p.origin === "ESTIMATED" ? "estimado pelo aparelho" : "medido"}` }))}
                />
              </Card>
            ))
          )}
          <Link href="/app/evolucao-corporal" className="block text-center text-[14px] font-semibold text-[#CDEF7F]">
            Medidas, fotos autorizadas e registros completos ›
          </Link>

          <SectionTitle>Atividades e rotina</SectionTitle>
          <div className="grid grid-cols-2 gap-2">
            <Mini icon={<Dumbbell className="h-5 w-5" />} label="Treinos" value={String(data.complementary.workouts)} href="/app/historico" />
            <Mini icon={<Footprints className="h-5 w-5" />} label="Corridas" value={`${data.complementary.runs} · ${fmtDecimal(data.complementary.distanceKm, 1)} km`} href="/app/corrida" />
            <Mini icon={<Utensils className="h-5 w-5" />} label="Refeições registradas" value={String(data.complementary.mealLogs)} href="/app/alimentacao" />
            <Mini
              icon={<Droplet className="h-5 w-5" />}
              label="Hidratação média"
              value={data.complementary.hydrationAvgMl !== null ? `${data.complementary.hydrationAvgMl} mL/dia` : "Sem registros"}
              href="/app/hidratacao"
            />
          </div>
          <Card className="space-y-2">
            <p className="flex items-center gap-2 text-[16px] font-bold text-[#F3F5F1]">
              <Heart className="h-5 w-5 text-[#CDEF7F]" aria-hidden="true" /> Bem-estar (check-in)
            </p>
            <LineChart
              ariaLabel="Bem-estar no período"
              min={1}
              max={5}
              formatValue={(v) => `${v}/5`}
              points={data.complementary.wellbeing.map((w) => ({ date: w.date, value: w.value, label: fmtDateBr(w.date) }))}
            />
          </Card>
          <Card className="flex items-start gap-3">
            <Scale className="h-5 w-5 shrink-0 text-[#A7ADA7]" aria-hidden="true" />
            <p className="text-[13px] text-[#A7ADA7]">
              Cada valor mostra sua data e origem. Mudanças corporais têm várias causas: o app não as atribui ao medicamento.
            </p>
          </Card>
        </>
      ) : null}
      <DisclaimerFooter />
    </SaudeShell>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="rounded-2xl border border-[#2C322E] bg-[#191D1B] p-3">
      <p className="text-[12px] text-[#A7ADA7]">{label}</p>
      <p className="mt-0.5 break-words text-[17px] font-bold tabular-nums text-[#F3F5F1]">{value}</p>
      <p className="text-[11px] text-[#A7ADA7]">{sub}</p>
    </div>
  );
}

function Mini({ icon, label, value, href }: { icon: React.ReactNode; label: string; value: string; href: string }) {
  return (
    <Link href={href} className="flex min-h-[84px] flex-col justify-between rounded-2xl border border-[#2C322E] bg-[#191D1B] p-3">
      <span className="flex items-center gap-2 text-[13px] text-[#A7ADA7]">
        <span className="text-[#CDEF7F]" aria-hidden="true">
          {icon}
        </span>
        {label}
      </span>
      <span className="break-words text-[16px] font-bold text-[#F3F5F1]">{value}</span>
    </Link>
  );
}
