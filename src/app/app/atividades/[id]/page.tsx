"use client";

import { useRouter } from "next/navigation";
import { use, useCallback, useEffect, useState } from "react";
import { EyeOff, MapPin, Trash2 } from "lucide-react";
import { StudentShell } from "@/components/layout/StudentShell";
import { ActivityHeader } from "@/components/student/atividades/ActivityHeader";
import { ModalityIcon } from "@/components/student/atividades/modalities";
import { formatActivityWhen } from "@/components/student/atividades/ActivityCard";
import {
  ACTIVITY_MODALITIES,
  SOURCE_LABELS,
  formatActivityDistance,
  formatActivityDuration,
  modalityLabel,
  type ActivityDTO,
  type ActivitySource,
} from "@/modules/activities/contracts";

const ZONE_LABELS = ["Z1 leve", "Z2", "Z3", "Z4", "Z5 máxima"];
const ZONE_COLORS = ["#6B7F5A", "#8FB06A", "#CDEF7F", "#F2C46D", "#F08A6B"];

function formatPace(sec: number | null): string | null {
  if (!sec) return null;
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")} /km`;
}

/** Rota desenhada a partir dos pontos (sem mapa de terceiros, sem chave de API). */
function RouteSvg({ points }: { points: Array<[number, number, number | null, number]> }) {
  const lats = points.map((p) => p[0]);
  const lons = points.map((p) => p[1]);
  const [minLat, maxLat, minLon, maxLon] = [Math.min(...lats), Math.max(...lats), Math.min(...lons), Math.max(...lons)];
  const w = 320;
  const h = 200;
  const pad = 12;
  const spanLat = maxLat - minLat || 1e-6;
  const spanLon = maxLon - minLon || 1e-6;
  const scale = Math.min((w - pad * 2) / spanLon, (h - pad * 2) / spanLat);
  // Centraliza o traçado na área disponível
  const offX = (w - spanLon * scale) / 2;
  const offY = (h - spanLat * scale) / 2;
  const path = points
    .map((p, i) => {
      const x = offX + (p[1] - minLon) * scale;
      const y = h - offY - (p[0] - minLat) * scale;
      return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-auto w-full rounded-[14px] bg-[#101211]" role="img" aria-label="Traçado da rota">
      <path d={path} fill="none" stroke="#CDEF7F" strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export default function ActivityDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const [a, setA] = useState<ActivityDTO | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch(`/api/student/atividades/${id}`, { cache: "no-store" });
    const json = await res.json();
    if (!res.ok) setError(json?.error ?? "Atividade não encontrada.");
    else setA(json.activity);
  }, [id]);

  useEffect(() => {
    // Carga inicial assíncrona (setState só após o fetch), mesmo padrão das outras telas
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const patch = async (data: Record<string, unknown>) => {
    setSaving(true);
    try {
      const res = await fetch(`/api/student/atividades/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const json = await res.json();
      if (res.ok) setA(json.activity);
      else setError(json?.error ?? "Não foi possível salvar.");
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!window.confirm("Excluir esta atividade?")) return;
    setSaving(true);
    const res = await fetch(`/api/student/atividades/${id}`, { method: "DELETE" });
    if (res.ok) router.push("/app/treinos?tab=atividades");
    else setSaving(false);
  };

  const unlink = async () => {
    setSaving(true);
    const res = await fetch(`/api/student/atividades/${id}/desvincular`, { method: "POST" });
    const json = await res.json();
    if (res.ok) setA(json.activity);
    setSaving(false);
  };

  const metrics = a
    ? ([
        ["Distância", a.distanceM ? formatActivityDistance(a.distanceM) : null],
        ["Tempo total", formatActivityDuration(a.durationSeconds)],
        ["Tempo em movimento", a.movingSeconds ? formatActivityDuration(a.movingSeconds) : null],
        [
          "Calorias",
          a.calories != null ? `${a.calories.toLocaleString("pt-BR")} kcal${a.caloriesSource === "MANUAL" ? " (informado por você)" : ""}` : null,
        ],
        ["FC média", a.avgHr ? `${a.avgHr} bpm` : null],
        ["FC máxima", a.maxHr ? `${a.maxHr} bpm` : null],
        ["Velocidade média", a.avgSpeedKmh ? `${a.avgSpeedKmh.toLocaleString("pt-BR")} km/h` : null],
        ["Ritmo médio", formatPace(a.avgPaceSecPerKm)],
        ["Elevação", a.elevationGainM ? `${Math.round(a.elevationGainM)} m` : null],
        ["Cadência média", a.avgCadence ? `${a.avgCadence}` : null],
        ["Potência média", a.avgPowerW ? `${a.avgPowerW} W` : null],
        ["Esforço", a.rpe ? `${a.rpe}/10` : null],
      ] as Array<[string, string | null]>).filter(([, v]) => v && v !== "—")
    : [];

  const zonesTotal = a?.hrZonesJson?.reduce((s, z) => s + z, 0) ?? 0;

  return (
    <StudentShell
      hideBottomNav
      surfaceClassName="bg-[#101211]"
      header={
        <ActivityHeader
          title={a ? a.title || modalityLabel(a.modality) : "Atividade"}
          subtitle={a ? `${formatActivityWhen(a.startedAt)} · ${SOURCE_LABELS[a.source as ActivitySource] ?? a.source}` : undefined}
        />
      }
    >
      {error ? (
        <p role="alert" className="rounded-[14px] border border-red-400/30 bg-red-400/10 px-4 py-3 text-[13px] text-red-300">
          {error}
        </p>
      ) : !a ? (
        <div className="h-[220px] animate-pulse rounded-[18px] bg-[#191D1B]" aria-busy="true" />
      ) : (
        <div className="space-y-4">
          {a.status === "LINKED" && (
            <div className="rounded-[14px] border border-[#CDEF7F]/30 bg-[#1A1E16] p-3 text-[13px] text-[#F3F5F1]">
              Estes dados do relógio foram juntados a um treino feito no app.
              <button type="button" onClick={() => void unlink()} disabled={saving} className="ml-1 font-semibold text-[#CDEF7F] underline">
                Separar
              </button>
            </div>
          )}
          {a.status === "DUPLICATE" && (
            <div className="rounded-[14px] border border-[#2C322E] bg-[#191D1B] p-3 text-[13px] text-[#F3F5F1]">
              Esta atividade é uma cópia de outra fonte e está oculta da lista.
              <button type="button" onClick={() => void unlink()} disabled={saving} className="ml-1 font-semibold text-[#CDEF7F] underline">
                Não é a mesma
              </button>
            </div>
          )}

          <section className="rounded-[18px] border border-[#2C322E] bg-[#191D1B] p-4">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-[#CDEF7F]/10 text-[#CDEF7F]">
                <ModalityIcon modality={a.modality} />
              </span>
              <p className="text-[16px] font-bold text-[#F3F5F1]">{modalityLabel(a.modality)}</p>
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-x-3 gap-y-3">
              {metrics.map(([label, value]) => (
                <div key={label} className="min-w-0">
                  <dt className="text-[11px] text-[#A7ADA7]">{label}</dt>
                  <dd className="text-[15px] font-bold text-[#F3F5F1]">{value}</dd>
                </div>
              ))}
            </dl>
          </section>

          {a.hrZonesJson && zonesTotal > 0 && (
            <section className="rounded-[18px] border border-[#2C322E] bg-[#191D1B] p-4">
              <h2 className="text-[14px] font-bold text-[#F3F5F1]">Zonas de frequência cardíaca</h2>
              <p className="text-[11px] text-[#A7ADA7]">Pelo percentual da FC máxima desta atividade.</p>
              <ul className="mt-3 space-y-2">
                {a.hrZonesJson.map((sec, i) => (
                  <li key={ZONE_LABELS[i]} className="grid grid-cols-[72px_1fr_56px] items-center gap-2 text-[12px]">
                    <span className="text-[#A7ADA7]">{ZONE_LABELS[i]}</span>
                    <span className="h-2.5 overflow-hidden rounded-full bg-[#101211]">
                      <span className="block h-full rounded-full" style={{ width: `${(sec / zonesTotal) * 100}%`, background: ZONE_COLORS[i] }} />
                    </span>
                    <span className="text-right text-[#F3F5F1]">{formatActivityDuration(sec)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {a.routeJson && a.routeJson.length > 1 && (
            <section className="rounded-[18px] border border-[#2C322E] bg-[#191D1B] p-4">
              <h2 className="mb-3 text-[14px] font-bold text-[#F3F5F1]">Rota</h2>
              <RouteSvg points={a.routeJson} />
            </section>
          )}

          {a.lapsJson && a.lapsJson.length > 1 && (
            <section className="rounded-[18px] border border-[#2C322E] bg-[#191D1B] p-4">
              <h2 className="text-[14px] font-bold text-[#F3F5F1]">Voltas</h2>
              <table className="mt-2 w-full text-left text-[12px]">
                <thead className="text-[#A7ADA7]">
                  <tr>
                    <th className="py-1 font-medium">#</th>
                    <th className="py-1 font-medium">Tempo</th>
                    <th className="py-1 font-medium">Distância</th>
                    <th className="py-1 font-medium">FC</th>
                  </tr>
                </thead>
                <tbody className="text-[#F3F5F1]">
                  {a.lapsJson.map((l, i) => (
                    <tr key={i} className="border-t border-[#2C322E]">
                      <td className="py-1.5">{i + 1}</td>
                      <td className="py-1.5">{formatActivityDuration(l.durationSeconds)}</td>
                      <td className="py-1.5">{formatActivityDistance(l.distanceM)}</td>
                      <td className="py-1.5">{l.avgHr ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          {a.notes && (
            <section className="rounded-[18px] border border-[#2C322E] bg-[#191D1B] p-4 text-[13px] text-[#F3F5F1]">
              <h2 className="mb-1 text-[14px] font-bold">Observação</h2>
              {a.notes}
            </section>
          )}

          <section className="space-y-2 rounded-[18px] border border-[#2C322E] bg-[#191D1B] p-4">
            <label className="block space-y-1.5">
              <span className="text-[13px] font-semibold text-[#F3F5F1]">Corrigir modalidade</span>
              <select
                value={a.modality}
                disabled={saving}
                onChange={(e) => void patch({ modality: e.target.value })}
                className="min-h-[46px] w-full rounded-[12px] border border-[#2C322E] bg-[#101211] px-3 text-[14px] text-[#F3F5F1]"
              >
                {ACTIVITY_MODALITIES.map((m) => (
                  <option key={m.key} value={m.key}>
                    {m.label}
                  </option>
                ))}
              </select>
            </label>

            {!a.ownerOnly && (
              <label className="flex min-h-[44px] items-center justify-between gap-3 text-[13px] text-[#F3F5F1]">
                <span className="flex items-center gap-2">
                  <EyeOff className="h-4 w-4 text-[#A7ADA7]" aria-hidden="true" />
                  Ocultar dos profissionais
                </span>
                <input
                  type="checkbox"
                  checked={a.hiddenFromProfessional}
                  disabled={saving}
                  onChange={(e) => void patch({ hiddenFromProfessional: e.target.checked })}
                  className="h-5 w-5 accent-[#CDEF7F]"
                />
              </label>
            )}
            {!a.ownerOnly && a.routeJson && (
              <label className="flex min-h-[44px] items-center justify-between gap-3 text-[13px] text-[#F3F5F1]">
                <span className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-[#A7ADA7]" aria-hidden="true" />
                  Mostrar a rota ao personal
                </span>
                <input
                  type="checkbox"
                  checked={a.routeSharedWithProfessional}
                  disabled={saving}
                  onChange={(e) => void patch({ routeSharedWithProfessional: e.target.checked })}
                  className="h-5 w-5 accent-[#CDEF7F]"
                />
              </label>
            )}
            {a.ownerOnly && (
              <p className="text-[12px] text-[#A7ADA7]">
                Dados do Strava ficam visíveis só para você, por regra do Strava.
              </p>
            )}

            <button
              type="button"
              onClick={() => void remove()}
              disabled={saving}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[12px] border border-red-400/30 text-[13px] font-semibold text-red-300 disabled:opacity-60"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              Excluir atividade
            </button>
          </section>
        </div>
      )}
    </StudentShell>
  );
}
