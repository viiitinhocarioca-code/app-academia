"use client";

import { useState } from "react";
import { Check, FileDown, Receipt, Share2, Trash2 } from "lucide-react";
import {
  api,
  ApiError,
  Card,
  Chip,
  DisclaimerFooter,
  ErrorState,
  LinkCard,
  Notice,
  PrimaryButton,
  SaudeShell,
  SectionTitle,
  SecondaryButton,
  Skeleton,
  TextInput,
  addDays,
  todayLocal,
  useResource,
} from "@/components/saude/ui";
import { REPORT_CATEGORIES, REPORT_CATEGORY_KEYS, type ReportCategory } from "@/modules/saude/contracts";
import type { HealthReportData } from "@/modules/saude/management";

const PERIODS = [
  { days: 7, label: "7 dias" },
  { days: 15, label: "15 dias" },
  { days: 30, label: "30 dias" },
  { days: 90, label: "90 dias" },
  { days: 180, label: "180 dias" },
  { days: 365, label: "365 dias" },
] as const;

export default function RelatorioPage() {
  const today = todayLocal();
  const [days, setDays] = useState<number | "custom">(30);
  const [from, setFrom] = useState(addDays(today, -29));
  const [to, setTo] = useState(today);
  const [cats, setCats] = useState<ReportCategory[]>(REPORT_CATEGORY_KEYS.filter((c) => c !== "FEMALE_HEALTH"));
  const [preview, setPreview] = useState<HealthReportData | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const range = days === "custom" ? { from, to } : { from: addDays(today, -(days - 1)), to: today };

  async function generate() {
    setBusy(true);
    setError(null);
    try {
      setPreview(await api<HealthReportData>("relatorio", { method: "POST", json: { ...range, categories: cats } }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível gerar.");
    } finally {
      setBusy(false);
    }
  }

  async function pdf(share: boolean) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/student/saude/relatorio-pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...range, categories: cats }),
      });
      if (!res.ok) throw new ApiError("Não foi possível gerar o PDF.", res.status);
      const blob = await res.blob();
      const file = new File([blob], `relatorio-saude-${range.from}-a-${range.to}.pdf`, { type: "application/pdf" });
      if (share && typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: "Relatório para consulta" });
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = file.name;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") setError(e instanceof Error ? e.message : "Erro ao exportar.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <SaudeShell title="Relatório para consulta" subtitle="Organize seus registros" active="inicio">
      <LinkCard href="/app/saude/despesas" icon={<Receipt className="h-6 w-6" />} title="Despesas de saúde" subtitle="Gastos com medicamentos, consultas e mais" />

      <SectionTitle>Período</SectionTitle>
      <div className="flex flex-wrap gap-2">
        {PERIODS.map((p) => (
          <Chip key={p.days} selected={days === p.days} onClick={() => { setDays(p.days); setPreview(null); }}>
            {p.label}
          </Chip>
        ))}
        <Chip selected={days === "custom"} onClick={() => { setDays("custom"); setPreview(null); }}>
          Personalizado
        </Chip>
      </div>
      {days === "custom" && (
        <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
          <TextInput label="De" type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
          <TextInput label="Até" type="date" value={to} max={today} onChange={(e) => setTo(e.target.value)} />
        </div>
      )}

      <SectionTitle>Conteúdo</SectionTitle>
      <div className="flex flex-wrap gap-2">
        {REPORT_CATEGORY_KEYS.map((c) => (
          <Chip key={c} selected={cats.includes(c)} onClick={() => { setCats((s) => (s.includes(c) ? s.filter((x) => x !== c) : [...s, c])); setPreview(null); }}>
            {REPORT_CATEGORIES[c]}
          </Chip>
        ))}
      </div>

      <Questions />

      {error && <Notice tone="error">{error}</Notice>}
      <PrimaryButton onClick={generate} loading={busy} disabled={cats.length === 0}>
        Visualizar relatório
      </PrimaryButton>

      {preview && (
        <Card className="space-y-3">
          <div>
            <p className="text-[18px] font-bold text-[#F3F5F1]">Prévia</p>
            <p className="text-[13px] text-[#A7ADA7]">
              {preview.patient} · {preview.from} a {preview.to} · gerado em {preview.generatedOn}
            </p>
          </div>
          {preview.sections.map((s) => (
            <section key={s.key} className="space-y-1 border-t border-[#2C322E] pt-2">
              <h3 className="text-[15px] font-bold text-[#F3F5F1]">{s.title}</h3>
              {s.lines.length === 0 ? (
                <p className="text-[13px] text-[#A7ADA7]">{s.missing ?? "Sem dados."}</p>
              ) : (
                <ul className="space-y-0.5 text-[13px] text-[#C9CEC8]">
                  {s.lines.slice(0, 40).map((l, i) => (
                    <li key={i} className="break-words">
                      {l}
                    </li>
                  ))}
                  {s.lines.length > 40 && <li className="text-[#A7ADA7]">+ {s.lines.length - 40} linhas no PDF</li>}
                </ul>
              )}
            </section>
          ))}
          <div className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-2">
            <SecondaryButton onClick={() => pdf(false)} disabled={busy}>
              <FileDown className="mr-2 h-5 w-5" aria-hidden="true" /> Baixar PDF
            </SecondaryButton>
            <SecondaryButton onClick={() => pdf(true)} disabled={busy}>
              <Share2 className="mr-2 h-5 w-5" aria-hidden="true" /> Compartilhar
            </SecondaryButton>
          </div>
          <p className="text-[12px] text-[#A7ADA7]">
            Você escolhe com quem compartilhar o arquivo. Resumo automático por IA não está disponível neste app.
          </p>
        </Card>
      )}
      <DisclaimerFooter>O relatório reúne registros informados por você. Não contém diagnóstico nem recomendação.</DisclaimerFooter>
    </SaudeShell>
  );
}

function Questions() {
  const list = useResource<{ items: Array<{ id: string; text: string; resolved: boolean }> }>("perguntas");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  async function add() {
    if (text.trim().length < 3) return;
    setBusy(true);
    try {
      await api("perguntas", { method: "POST", json: { text } });
      setText("");
      await list.reload();
    } finally {
      setBusy(false);
    }
  }
  async function patch(id: string, body: { resolved?: boolean; remove?: boolean }) {
    await api(`perguntas?id=${id}`, { method: "PATCH", json: body });
    await list.reload();
  }
  return (
    <>
      <SectionTitle>Perguntas para a consulta</SectionTitle>
      <Card className="space-y-2">
        <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1">
            <TextInput label="Nova pergunta" value={text} onChange={(e) => setText(e.target.value)} placeholder="O que quer perguntar ao profissional?" />
          </div>
          <button type="button" onClick={add} disabled={busy} className="min-h-[48px] rounded-xl bg-[#CDEF7F] px-4 font-bold text-[#101211] disabled:opacity-50">
            Adicionar
          </button>
        </div>
        {list.loading && !list.data ? (
          <Skeleton className="h-12" />
        ) : list.error ? (
          <ErrorState error={list.error} onRetry={list.reload} />
        ) : (
          <ul className="divide-y divide-[#2C322E]">
            {list.data?.items.map((q) => (
              <li key={q.id} className="flex items-center gap-2 py-2">
                <button
                  type="button"
                  aria-pressed={q.resolved}
                  aria-label={q.resolved ? "Marcar como pendente" : "Marcar como respondida"}
                  onClick={() => patch(q.id, { resolved: !q.resolved })}
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border ${q.resolved ? "border-[#CDEF7F] text-[#CDEF7F]" : "border-[#2C322E] text-transparent"}`}
                >
                  <Check className="h-5 w-5" aria-hidden="true" />
                </button>
                <span className={`min-w-0 flex-1 break-words text-[14px] ${q.resolved ? "text-[#A7ADA7] line-through" : "text-[#F3F5F1]"}`}>{q.text}</span>
                <button type="button" onClick={() => patch(q.id, { remove: true })} aria-label="Excluir pergunta" className="inline-flex h-11 w-11 items-center justify-center text-[#A7ADA7]">
                  <Trash2 className="h-5 w-5" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
