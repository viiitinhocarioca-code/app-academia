"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Plus, RefreshCw, Upload, Watch } from "lucide-react";
import {
  SOURCE_LABELS,
  formatActivityDistance,
  formatActivityDuration,
  formatCalories,
  type ActivityDTO,
  type ActivitySource,
} from "@/modules/activities/contracts";
import { ActivityCard } from "./ActivityCard";

type ListResponse = {
  items: ActivityDTO[];
  nextCursor: string | null;
  weekSummary: { count: number; durationSeconds: number; distanceM: number; calories: number };
};

type FetchSource = { provider: ActivitySource; state: "SYNCED" | "AUTOMATIC" | "NOT_CONNECTED" | "ERROR"; imported: number; message?: string };

function describeFetch(sources: FetchSource[]): string {
  if (sources.every((s) => s.state === "NOT_CONNECTED")) {
    return "Nenhum relógio conectado. Conecte em Dispositivos ou importe um arquivo.";
  }
  const parts: string[] = [];
  const imported = sources.reduce((n, s) => n + s.imported, 0);
  const synced = sources.filter((s) => s.state === "SYNCED");
  if (synced.length) parts.push(imported > 0 ? `${imported} atividade(s) nova(s) do Strava.` : "Strava em dia: nada novo.");
  const auto = sources.filter((s) => s.state === "AUTOMATIC").map((s) => SOURCE_LABELS[s.provider]);
  if (auto.length) parts.push(`${auto.join(" e ")}: chega automaticamente depois que o relógio sincroniza.`);
  const errors = sources.filter((s) => s.state === "ERROR");
  for (const e of errors) parts.push(`${SOURCE_LABELS[e.provider]}: ${e.message ?? "falha ao sincronizar."}`);
  return parts.join(" ");
}

/** Aba Treinos → Atividades: resumo da semana, busca no relógio, registro manual e importação. */
export function ActivitiesPanel() {
  const [data, setData] = useState<ListResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<"fetch" | "import" | "more" | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/student/atividades", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error ?? "Não foi possível carregar as atividades.");
      setError(null);
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao carregar.");
    }
  }, []);

  useEffect(() => {
    // Carga inicial assíncrona (setState só após o fetch), mesmo padrão das outras telas
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const fetchFromWatch = async () => {
    setBusy("fetch");
    setNotice(null);
    try {
      const res = await fetch("/api/student/atividades/buscar", { method: "POST" });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error ?? "Não foi possível buscar agora.");
      setNotice(describeFetch(json.sources));
      await load();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Não foi possível buscar agora.");
    } finally {
      setBusy(null);
    }
  };

  const importFile = async (file: File) => {
    setBusy("import");
    setNotice(null);
    try {
      const form = new FormData();
      form.append("arquivo", file);
      const res = await fetch("/api/student/atividades/importar", { method: "POST", body: form });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error ?? "Não foi possível importar o arquivo.");
      setNotice(
        json.outcome === "UPDATED"
          ? "Este arquivo já tinha sido importado. Dados atualizados."
          : json.outcome === "DUPLICATE"
            ? "Essa atividade já existia por outra fonte. Mantivemos uma só."
            : json.outcome === "LINKED"
              ? "Os dados do relógio foram juntados ao seu treino do app."
              : "Atividade importada.",
      );
      await load();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Não foi possível importar o arquivo.");
    } finally {
      setBusy(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const loadMore = async () => {
    if (!data?.nextCursor) return;
    setBusy("more");
    try {
      const res = await fetch(`/api/student/atividades?cursor=${encodeURIComponent(data.nextCursor)}`, { cache: "no-store" });
      const json = (await res.json()) as ListResponse;
      if (res.ok) setData({ ...json, items: [...data.items, ...json.items] });
    } finally {
      setBusy(null);
    }
  };

  const w = data?.weekSummary;

  return (
    <div className="space-y-4">
      <section aria-label="Resumo da semana" className="rounded-[18px] border border-[#2C322E] bg-[#191D1B] p-4">
        <p className="text-[12px] font-semibold text-[#A7ADA7]">Esta semana</p>
        <p className="mt-1 text-[15px] font-bold text-[#F3F5F1]">
          {w
            ? [
                `${w.count} atividade${w.count === 1 ? "" : "s"}`,
                w.durationSeconds ? formatActivityDuration(w.durationSeconds) : null,
                w.distanceM ? formatActivityDistance(w.distanceM) : null,
                w.calories ? formatCalories(w.calories) : null,
              ]
                .filter(Boolean)
                .join(" · ")
            : "—"}
        </p>
        <button
          type="button"
          onClick={() => void fetchFromWatch()}
          disabled={busy !== null}
          className="mt-3 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-[14px] bg-[#CDEF7F] px-4 text-[14px] font-bold text-[#101211] disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${busy === "fetch" ? "animate-spin" : ""}`} aria-hidden="true" />
          {busy === "fetch" ? "Buscando..." : "Buscar do relógio"}
        </button>
        {notice && (
          <p role="status" className="mt-2 text-[12px] leading-relaxed text-[#A7ADA7]">
            {notice}
          </p>
        )}
      </section>

      <div className="grid grid-cols-2 gap-2">
        <Link
          href="/app/atividades/nova"
          className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-[14px] border border-[#2C322E] bg-[#191D1B] px-3 text-[13px] font-semibold text-[#F3F5F1]"
        >
          <Plus className="h-4 w-4 text-[#CDEF7F]" aria-hidden="true" />
          Registrar manualmente
        </Link>
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={busy !== null}
          className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-[14px] border border-[#2C322E] bg-[#191D1B] px-3 text-[13px] font-semibold text-[#F3F5F1] disabled:opacity-60"
        >
          <Upload className="h-4 w-4 text-[#CDEF7F]" aria-hidden="true" />
          {busy === "import" ? "Importando..." : "Importar arquivo"}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".fit,.gpx,.tcx,application/gpx+xml,application/vnd.garmin.tcx+xml,application/octet-stream"
          className="hidden"
          aria-label="Arquivo do treino (.fit, .gpx ou .tcx)"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void importFile(f);
          }}
        />
      </div>

      <Link
        href="/app/saude/dispositivos"
        className="flex items-center gap-2 text-[12px] font-semibold text-[#CDEF7F]"
      >
        <Watch className="h-4 w-4" aria-hidden="true" />
        Conectar relógio ou app
      </Link>

      {error ? (
        <p role="alert" className="rounded-[14px] border border-red-400/30 bg-red-400/10 px-4 py-3 text-[13px] text-red-300">
          {error}
        </p>
      ) : !data ? (
        <div className="space-y-3" aria-busy="true" aria-label="Carregando atividades">
          <div className="h-[86px] animate-pulse rounded-[16px] bg-[#191D1B]" />
          <div className="h-[86px] animate-pulse rounded-[16px] bg-[#191D1B]" />
        </div>
      ) : data.items.length === 0 ? (
        <div className="rounded-[16px] border border-dashed border-[#2C322E] p-5 text-center">
          <p className="text-[14px] font-semibold text-[#F3F5F1]">Nenhuma atividade ainda</p>
          <p className="mt-1 text-[12px] text-[#A7ADA7]">
            Bike, natação, Hyrox, caminhada, esportes: registre à mão, importe o arquivo do relógio ou conecte um app.
          </p>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {data.items.map((a) => (
            <li key={a.id}>
              <ActivityCard activity={a} />
            </li>
          ))}
        </ul>
      )}

      {data?.nextCursor && (
        <button
          type="button"
          onClick={() => void loadMore()}
          disabled={busy !== null}
          className="min-h-[44px] w-full rounded-[14px] border border-[#2C322E] text-[13px] font-semibold text-[#F3F5F1] disabled:opacity-60"
        >
          {busy === "more" ? "Carregando..." : "Ver mais"}
        </button>
      )}
    </div>
  );
}
