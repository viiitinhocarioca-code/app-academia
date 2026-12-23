"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { CalendarDays, CheckCircle2 } from "lucide-react";
import {
  api,
  Card,
  DisclaimerFooter,
  ErrorState,
  LoadingState,
  Notice,
  PrimaryButton,
  SaudeShell,
  Segmented,
  SectionTitle,
  TextArea,
  fmtDateBr,
  useResource,
} from "@/components/saude/ui";
import { SITE_LABEL, type SiteCode } from "@/modules/saude/contracts";

interface SiteRow {
  id: string;
  localDate: string;
  localTime: string | null;
  site: string;
  siteNotes: string | null;
  siteLabel: string;
}

/**
 * Regiões sobrepostas ao mascote OFICIAL (public/mascots/mascots-official.jpg, vista frontal).
 * Lado do corpo do aluno: "esquerdo" aparece à direita de quem olha.
 * As regiões servem só para REGISTRO; não indicam locais válidos de aplicação.
 */
const WINDOW = { male: { left: 300 }, female: { left: 760 } } as const;
const REGIONS: Record<"male" | "female", Partial<Record<SiteCode, { x: number; y: number }>>> = {
  male: {
    ABDOMEN_RIGHT: { x: 43, y: 41 },
    ABDOMEN_LEFT: { x: 57, y: 41 },
    THIGH_RIGHT: { x: 38, y: 66 },
    THIGH_LEFT: { x: 63, y: 66 },
    ARM_RIGHT: { x: 20, y: 34 },
    ARM_LEFT: { x: 80, y: 34 },
  },
  female: {
    ABDOMEN_RIGHT: { x: 36, y: 44 },
    ABDOMEN_LEFT: { x: 48, y: 44 },
    THIGH_RIGHT: { x: 31, y: 67 },
    THIGH_LEFT: { x: 53, y: 67 },
    ARM_RIGHT: { x: 16, y: 38 },
    ARM_LEFT: { x: 64, y: 38 },
  },
};

export default function MapaPage() {
  return (
    <Suspense fallback={null}>
      <Content />
    </Suspense>
  );
}

function Content() {
  const search = useSearchParams();
  const { data, error, loading, reload } = useResource<{ items: SiteRow[] }>("locais");
  const features = useResource<{ MODEL_3D: boolean }>("recursos");
  const [variant, setVariant] = useState<"male" | "female">("male");
  const [view, setView] = useState<"front" | "back">("front");
  const [appId, setAppId] = useState<string | null>(search.get("id"));
  const [site, setSite] = useState<SiteCode>("NOT_INFORMED");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const current = data?.items.find((r) => r.id === appId) ?? data?.items[0] ?? null;

  useEffect(() => {
    if (!current) return;
    const id = window.setTimeout(() => {
      setAppId(current.id);
      setSite((current.site as SiteCode) ?? "NOT_INFORMED");
      setNotes(current.siteNotes ?? "");
    }, 0);
    return () => window.clearTimeout(id);
  }, [current]);

  async function save() {
    if (!current) return;
    setSaving(true);
    setMsg(null);
    try {
      await api(`aplicacoes?id=${encodeURIComponent(current.id)}`, {
        method: "PATCH",
        json: { site, siteNotes: notes.trim() || null },
      });
      setMsg({ tone: "success", text: "Local registrado atualizado." });
      await reload();
    } catch (e) {
      setMsg({ tone: "error", text: e instanceof Error ? e.message : "Não foi possível salvar." });
    } finally {
      setSaving(false);
    }
  }

  const win = WINDOW[variant];
  return (
    <SaudeShell title="Mapa corporal" subtitle="Local da aplicação" active="inicio">
      {loading && !data ? (
        <LoadingState />
      ) : error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : !current ? (
        <Notice>Registre uma aplicação para marcar o local no mapa.</Notice>
      ) : (
        <>
          <Card className="flex items-center gap-3">
            <CalendarDays className="h-6 w-6 text-[#CDEF7F]" aria-hidden="true" />
            <label className="min-w-0 flex-1">
              <span className="sr-only">Registro</span>
              <select
                value={current.id}
                onChange={(e) => setAppId(e.target.value)}
                className="min-h-[44px] w-full bg-transparent text-[17px] font-bold text-[#F3F5F1] focus:outline-none"
              >
                {data!.items.map((r) => (
                  <option key={r.id} value={r.id} className="bg-[#191D1B]">
                    Registro · {fmtDateBr(r.localDate, { day: "2-digit", month: "short", year: "numeric" })}
                  </option>
                ))}
              </select>
            </label>
          </Card>

          <p className="text-[15px] text-[#A7ADA7]">Escolha a representação</p>
          <Segmented label="Representação" value={variant} onChange={setVariant} options={[{ value: "male", label: "Masculino" }, { value: "female", label: "Feminino" }]} />
          <Segmented label="Vista" value={view} onChange={setView} options={[{ value: "front", label: "Frente" }, { value: "back", label: "Costas" }]} />

          <Card className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-[15px] font-bold text-[#F3F5F1]">{view === "front" ? "Frente" : "Costas"}</p>
              {site !== "NOT_INFORMED" && (
                <span className="flex items-center gap-1.5 text-[13px] text-[#CDEF7F]">
                  <span className="h-2 w-2 rounded-full bg-[#CDEF7F]" aria-hidden="true" /> Local informado
                </span>
              )}
            </div>
            {view === "back" ? (
              <Notice>
                A vista de costas ainda não tem arte oficial do mascote. Use a lista abaixo para registrar o local.
              </Notice>
            ) : (
              <div className="relative mx-auto aspect-[450/1024] w-full max-w-[240px] overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/mascots/mascots-official.jpg"
                  alt={`Mascote oficial ${variant === "male" ? "masculino" : "feminino"}, vista frontal`}
                  draggable={false}
                  className="pointer-events-none absolute top-0 h-full max-w-none select-none"
                  style={{ width: `${(1536 / 450) * 100}%`, left: `${-(win.left / 450) * 100}%` }}
                />
                {(Object.entries(REGIONS[variant]) as Array<[SiteCode, { x: number; y: number }]>).map(([code, pos]) => {
                  const on = site === code;
                  return (
                    <button
                      key={code}
                      type="button"
                      aria-pressed={on}
                      aria-label={SITE_LABEL[code]}
                      onClick={() => setSite(code)}
                      className="absolute flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full"
                      style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
                    >
                      <span
                        className={`block rounded-full border-2 ${
                          on
                            ? "h-7 w-7 border-[#101211] bg-[#CDEF7F] shadow-[0_0_0_3px_#CDEF7F]"
                            : "h-4 w-4 border-white/80 bg-black/30"
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            )}
            <div className="flex flex-wrap gap-2 pt-1">
              {(Object.keys(SITE_LABEL) as SiteCode[]).map((code) => (
                <button
                  key={code}
                  type="button"
                  aria-pressed={site === code}
                  onClick={() => setSite(code)}
                  className={`min-h-[40px] rounded-full border px-3 text-[13px] ${
                    site === code ? "border-[#CDEF7F] text-[#CDEF7F]" : "border-[#2C322E] text-[#A7ADA7]"
                  }`}
                >
                  {SITE_LABEL[code]}
                </button>
              ))}
            </div>
          </Card>
          <p className="text-center text-[14px] text-[#A7ADA7]">Selecione o local que você registrou.</p>
          {features.data && !features.data.MODEL_3D && (
            <p className="text-center text-[12px] text-[#A7ADA7]">Visualização 3D com rotação e zoom: aguardando os modelos oficiais do mascote. Até lá, a representação 2D oficial segue ativa.</p>
          )}

          <Card className="space-y-1">
            <p className="flex items-center gap-2 text-[16px] font-bold text-[#F3F5F1]">
              <CheckCircle2 className="h-5 w-5 text-[#CDEF7F]" aria-hidden="true" /> Local registrado
            </p>
            <p className="text-[20px] font-bold text-[#F3F5F1]">{SITE_LABEL[site]}</p>
          </Card>

          <SectionTitle>Histórico de locais</SectionTitle>
          <ul className="divide-y divide-[#2C322E] rounded-2xl border border-[#2C322E] bg-[#191D1B]">
            {data!.items.slice(0, 10).map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  onClick={() => setAppId(r.id)}
                  className="flex min-h-[56px] w-full items-center justify-between gap-3 px-4 text-left"
                >
                  <span className="flex items-center gap-2 text-[15px] font-semibold text-[#F3F5F1]">
                    <CalendarDays className="h-5 w-5 text-[#A7ADA7]" aria-hidden="true" />
                    {fmtDateBr(r.localDate)}
                  </span>
                  <span className="text-[15px] text-[#A7ADA7]">{r.siteLabel}</span>
                </button>
              </li>
            ))}
          </ul>

          <TextArea label="Observações" optional value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Adicionar observação" />
          {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
          <PrimaryButton onClick={save} loading={saving}>
            Salvar local registrado
          </PrimaryButton>
        </>
      )}
      <DisclaimerFooter>O mapa não orienta a aplicação. Siga a bula e a orientação profissional.</DisclaimerFooter>
    </SaudeShell>
  );
}
