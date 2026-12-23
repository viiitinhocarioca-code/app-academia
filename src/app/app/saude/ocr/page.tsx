"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Card, DisclaimerFooter, Notice, PrimaryButton, SaudeShell, SelectInput, TextInput, api, todayLocal } from "@/components/saude/ui";
import { EXAM_INDICATORS, type ExamIndicator } from "@/modules/saude/contracts";

interface ExamDraft { name: string | null; performedOn: string | null; laboratory: string | null; results: Array<{ name: string; value: string | null; unit: string | null; reference: string | null; indicatorCode: ExamIndicator; lowConfidence: boolean }> }
interface RxDraft { date: string | null; prescriber: string | null; medications: Array<{ name: string; text: string; lowConfidence: boolean }> }

export default function OcrPage() {
  return (
    <Suspense fallback={null}>
      <Content />
    </Suspense>
  );
}

function Content() {
  const search = useSearchParams();
  const documentId = search.get("doc") ?? "";
  const [kind, setKind] = useState<"EXAM" | "PRESCRIPTION">(search.get("tipo") === "PRESCRIPTION" ? "PRESCRIPTION" : "EXAM");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exam, setExam] = useState<ExamDraft | null>(null);
  const [rx, setRx] = useState<RxDraft | null>(null);
  const [saved, setSaved] = useState(false);

  async function extract() {
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ kind: string; draft: ExamDraft | RxDraft }>("ocr", { method: "POST", json: { documentId, kind } });
      if (r.kind === "EXAM") setExam(r.draft as ExamDraft);
      else setRx(r.draft as RxDraft);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function confirmExam() {
    if (!exam) return;
    setBusy(true);
    setError(null);
    try {
      await api("exame-ocr-confirmar", {
        method: "POST",
        json: {
          name: exam.name || "Exame",
          category: "LAB",
          performedOn: exam.performedOn ?? todayLocal(),
          laboratory: exam.laboratory,
          requestedBy: null,
          notes: "Dados conferidos pelo usuário a partir do documento original.",
          documentId,
          results: exam.results.map((r) => {
            const n = Number((r.value ?? "").replace(",", "."));
            return { indicatorCode: r.indicatorCode, customName: r.indicatorCode === "CUSTOM" ? r.name : null, valueNumeric: r.value && Number.isFinite(n) ? n : null, valueText: r.value && !Number.isFinite(n) ? r.value : null, unit: r.unit, referenceText: r.reference };
          }).filter((r) => r.valueNumeric !== null || r.valueText),
        },
      });
      setSaved(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const set = (i: number, patch: Partial<ExamDraft["results"][number]>) => setExam((x) => (x ? { ...x, results: x.results.map((r, idx) => (idx === i ? { ...r, ...patch, lowConfidence: false } : r)) } : x));

  return (
    <SaudeShell title="Ler documento" subtitle="Extração assistida com revisão" active="inicio" back="/app/saude/cofre">
      {!documentId ? <Notice>Abra um documento no Cofre e escolha “Ler com IA”.</Notice> : !exam && !rx ? (
        <Card className="space-y-3">
          <SelectInput label="Tipo de documento" value={kind} onChange={(v) => setKind(v as "EXAM" | "PRESCRIPTION")} options={[{ value: "EXAM", label: "Exame" }, { value: "PRESCRIPTION", label: "Receita" }]} />
          <Notice>O documento será enviado ao provedor de IA configurado, somente com a sua autorização. O original continua no cofre.</Notice>
          <PrimaryButton onClick={extract} loading={busy}>Extrair dados</PrimaryButton>
        </Card>
      ) : null}
      {exam && !saved && (
        <Card className="space-y-3">
          <p className="text-[16px] font-bold text-[#F3F5F1]">Confira antes de salvar</p>
          <TextInput label="Nome do exame" value={exam.name ?? ""} onChange={(e) => setExam({ ...exam, name: e.target.value })} />
          <div className="grid grid-cols-2 gap-2">
            <TextInput label="Data" type="date" value={exam.performedOn ?? ""} onChange={(e) => setExam({ ...exam, performedOn: e.target.value })} />
            <TextInput label="Laboratório" value={exam.laboratory ?? ""} onChange={(e) => setExam({ ...exam, laboratory: e.target.value })} />
          </div>
          {exam.results.map((r, i) => (
            <div key={i} className={`space-y-2 rounded-xl border p-3 ${r.lowConfidence ? "border-amber-400/60 bg-amber-400/5" : "border-[#2C322E]"}`}>
              {r.lowConfidence && <p className="text-[12px] font-semibold text-amber-200">Baixa confiança: confira com o documento</p>}
              <SelectInput label={`Indicador (lido: ${r.name})`} value={r.indicatorCode} onChange={(v) => set(i, { indicatorCode: v as ExamIndicator })} options={Object.entries(EXAM_INDICATORS).map(([value, d]) => ({ value, label: d.name }))} />
              <div className="grid grid-cols-2 gap-2">
                <TextInput label="Resultado" value={r.value ?? ""} onChange={(e) => set(i, { value: e.target.value })} />
                <TextInput label="Unidade" value={r.unit ?? ""} onChange={(e) => set(i, { unit: e.target.value })} />
              </div>
              <TextInput label="Referência do laboratório" value={r.reference ?? ""} onChange={(e) => set(i, { reference: e.target.value })} />
            </div>
          ))}
          <PrimaryButton onClick={confirmExam} loading={busy}>Salvar exame conferido</PrimaryButton>
        </Card>
      )}
      {saved && <Notice tone="success">Exame salvo como “conferido por você”. O documento original segue no cofre.</Notice>}
      {rx && (
        <Card className="space-y-2">
          <p className="text-[16px] font-bold text-[#F3F5F1]">Texto lido da receita</p>
          <p className="text-[13px] text-[#A7ADA7]">{rx.date ? `Data: ${rx.date}` : "Data não identificada"}{rx.prescriber ? ` · ${rx.prescriber}` : ""}</p>
          {rx.medications.map((m, i) => (
            <div key={i} className={`rounded-xl border p-3 ${m.lowConfidence ? "border-amber-400/60" : "border-[#2C322E]"}`}>
              <p className="font-semibold text-[#F3F5F1]">{m.name}</p>
              <p className="text-[13px] text-[#A7ADA7]">{m.text}</p>
            </div>
          ))}
          <Notice tone="warning">Este texto não cria tratamento, não vira prescrição validada e não gera agenda. Se quiser, cadastre o tratamento manualmente conferindo com a receita.</Notice>
        </Card>
      )}
      {error && <Notice tone="error">{error}</Notice>}
      <DisclaimerFooter>Extração automática pode errar. Nada é salvo sem a sua conferência.</DisclaimerFooter>
    </SaudeShell>
  );
}
