"use client";

import { useState } from "react";
import { FileText, Lock, Plus, Trash2 } from "lucide-react";
import { LineChart } from "@/components/saude/charts";
import {
  api,
  Card,
  DisclaimerFooter,
  ErrorState,
  LinkCard,
  LoadingState,
  Notice,
  PrimaryButton,
  SaudeShell,
  SectionTitle,
  SelectInput,
  TextArea,
  TextInput,
  fmtDateBr,
  parseDecimal,
  todayLocal,
  useResource,
} from "@/components/saude/ui";
import { EXAM_CATEGORIES, EXAM_INDICATORS, type ExamCategory, type ExamIndicator } from "@/modules/saude/contracts";
import type { ExamDTO, HealthDocumentDTO } from "@/modules/saude/management";

export default function ExamesPage() {
  const [category, setCategory] = useState<ExamCategory | "">("");
  const exams = useResource<{ items: ExamDTO[] }>(`exames${category ? `?categoria=${category}` : ""}`);
  const [editing, setEditing] = useState<ExamDTO | "new" | null>(null);
  const [chart, setChart] = useState<{ code: string; name: string; custom?: string } | null>(null);

  return (
    <SaudeShell title="Meus exames" subtitle="Resultados e documentos" active="inicio">
      <LinkCard href="/app/saude/cofre" icon={<Lock className="h-6 w-6" />} title="Cofre de saúde" subtitle="Receitas, laudos e documentos" />

      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Categorias">
        {([["", "Todos"], ...Object.entries(EXAM_CATEGORIES)] as Array<[string, string]>).map(([k, label]) => (
          <button
            key={k || "all"}
            type="button"
            role="tab"
            aria-selected={category === k}
            onClick={() => setCategory(k as ExamCategory | "")}
            className={`min-h-[44px] shrink-0 rounded-full border px-4 text-[14px] font-semibold ${
              category === k ? "border-[#CDEF7F] bg-[#CDEF7F] text-[#101211]" : "border-[#2C322E] bg-[#191D1B] text-[#F3F5F1]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {editing ? (
        <ExamForm
          exam={editing === "new" ? null : editing}
          onDone={() => {
            setEditing(null);
            void exams.reload();
          }}
          onCancel={() => setEditing(null)}
        />
      ) : (
        <PrimaryButton onClick={() => setEditing("new")}>
          <Plus className="mr-1 h-5 w-5" aria-hidden="true" /> Cadastrar exame
        </PrimaryButton>
      )}

      {chart && <SeriesCard indicator={chart} onClose={() => setChart(null)} />}

      <SectionTitle>Histórico</SectionTitle>
      {exams.loading && !exams.data ? (
        <LoadingState />
      ) : exams.error ? (
        <ErrorState error={exams.error} onRetry={exams.reload} />
      ) : exams.data && exams.data.items.length === 0 ? (
        <Notice>Nenhum exame cadastrado.</Notice>
      ) : (
        <ul className="space-y-2">
          {exams.data?.items.map((e) => (
            <li key={e.id}>
              <Card className="space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="break-words text-[17px] font-bold text-[#F3F5F1]">{e.name}</p>
                    <p className="text-[13px] text-[#A7ADA7]">
                      {fmtDateBr(e.performedOn, { day: "2-digit", month: "short", year: "numeric" })}
                      {e.laboratory ? ` · ${e.laboratory}` : ""} · {EXAM_CATEGORIES[e.category as ExamCategory] ?? e.category}
                    </p>
                  </div>
                  <button type="button" onClick={() => setEditing(e)} className="min-h-[44px] shrink-0 text-[14px] font-semibold text-[#CDEF7F]">
                    Editar
                  </button>
                </div>
                {e.results.length > 0 && (
                  <ul className="divide-y divide-[#2C322E] rounded-xl bg-[#101211]">
                    {e.results.map((r) => (
                      <li key={r.id}>
                        <button
                          type="button"
                          disabled={r.valueNumeric === null}
                          onClick={() => setChart({ code: r.indicatorCode, name: r.name, custom: r.indicatorCode === "CUSTOM" ? r.name : undefined })}
                          className="flex min-h-[48px] w-full items-center justify-between gap-3 px-3 text-left disabled:cursor-default"
                        >
                          <span className="min-w-0">
                            <span className="block break-words text-[14px] font-semibold text-[#F3F5F1]">{r.name}</span>
                            {r.referenceText && <span className="block text-[12px] text-[#A7ADA7]">Ref. do laboratório: {r.referenceText}</span>}
                          </span>
                          <span className="shrink-0 text-[15px] font-bold text-[#F3F5F1]">
                            {r.valueNumeric !== null ? r.valueNumeric.toLocaleString("pt-BR") : r.valueText} {r.unit}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {e.documentId && (
                  <p className="flex items-center gap-1 text-[12px] text-[#A7ADA7]">
                    <FileText className="h-4 w-4" aria-hidden="true" /> Documento original no cofre
                  </p>
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}
      <DisclaimerFooter>
        Os resultados aparecem como informados, com a referência do laboratório. O app não interpreta exames nem faz diagnóstico.
      </DisclaimerFooter>
    </SaudeShell>
  );
}

function SeriesCard({ indicator, onClose }: { indicator: { code: string; name: string; custom?: string }; onClose: () => void }) {
  const q = `exame-serie?indicador=${indicator.code}${indicator.custom ? `&nome=${encodeURIComponent(indicator.custom)}` : ""}`;
  const { data, error, loading, reload } = useResource<{ series: Array<{ unit: string; points: Array<{ date: string; value: number; laboratory: string | null }> }> }>(q);
  return (
    <Card className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-[17px] font-bold text-[#F3F5F1]">{indicator.name}</h3>
        <button type="button" onClick={onClose} className="min-h-[44px] text-[14px] text-[#A7ADA7]">
          Fechar
        </button>
      </div>
      {loading && !data ? (
        <LoadingState />
      ) : error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : (
        data?.series.map((s) => (
          <div key={s.unit} className="space-y-1">
            <p className="text-[13px] text-[#A7ADA7]">Unidade: {s.unit || "não informada"}</p>
            <LineChart
              ariaLabel={`${indicator.name} em ${s.unit}`}
              unit={s.unit}
              points={s.points.map((p) => ({ date: p.date, value: p.value, label: `${fmtDateBr(p.date)}${p.laboratory ? ` · ${p.laboratory}` : ""}` }))}
            />
          </div>
        ))
      )}
      {data && data.series.length > 1 && <Notice>Resultados com unidades diferentes ficam em gráficos separados.</Notice>}
    </Card>
  );
}

interface ResultRow {
  indicatorCode: ExamIndicator;
  customName: string;
  value: string;
  unit: string;
  referenceText: string;
}

function ExamForm({ exam, onDone, onCancel }: { exam: ExamDTO | null; onDone: () => void; onCancel: () => void }) {
  const docs = useResource<{ items: HealthDocumentDTO[] }>("documentos?categoria=EXAM");
  const [name, setName] = useState(exam?.name ?? "");
  const [category, setCategory] = useState<ExamCategory>((exam?.category as ExamCategory) ?? "LAB");
  const [date, setDate] = useState(exam?.performedOn ?? todayLocal());
  const [lab, setLab] = useState(exam?.laboratory ?? "");
  const [requestedBy, setRequestedBy] = useState(exam?.requestedBy ?? "");
  const [notes, setNotes] = useState(exam?.notes ?? "");
  const [documentId, setDocumentId] = useState(exam?.documentId ?? "");
  const [rows, setRows] = useState<ResultRow[]>(
    exam?.results.map((r) => ({
      indicatorCode: r.indicatorCode as ExamIndicator,
      customName: r.indicatorCode === "CUSTOM" ? r.name : "",
      value: r.valueNumeric !== null ? String(r.valueNumeric).replace(".", ",") : r.valueText ?? "",
      unit: r.unit ?? "",
      referenceText: r.referenceText ?? "",
    })) ?? [],
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function setRow(i: number, patch: Partial<ResultRow>) {
    setRows((rs) => rs.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  }

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const results = rows.map((r) => {
        const n = parseDecimal(r.value);
        return {
          indicatorCode: r.indicatorCode,
          customName: r.indicatorCode === "CUSTOM" ? r.customName.trim() : null,
          valueNumeric: n !== null && !Number.isNaN(n) ? n : null,
          valueText: n === null || Number.isNaN(n) ? r.value.trim() || null : null,
          unit: r.unit.trim() || null,
          referenceText: r.referenceText.trim() || null,
        };
      });
      const json = {
        name: name.trim(),
        category,
        performedOn: date,
        laboratory: lab.trim() || null,
        requestedBy: requestedBy.trim() || null,
        notes: notes.trim() || null,
        documentId: documentId || null,
        results,
      };
      if (exam) await api(`exames?id=${exam.id}`, { method: "PATCH", json });
      else await api("exames", { method: "POST", json });
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível salvar.");
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!exam || !window.confirm("Excluir este exame? Fica registrado no histórico de alterações.")) return;
    setSaving(true);
    try {
      await api(`exames?id=${exam.id}`, { method: "DELETE" });
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível excluir.");
      setSaving(false);
    }
  }

  return (
    <Card className="space-y-3">
      <h3 className="text-[17px] font-bold text-[#F3F5F1]">{exam ? "Editar exame" : "Novo exame"}</h3>
      <TextInput label="Nome do exame" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Hemograma, perfil lipídico" />
      <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
        <SelectInput
          label="Categoria"
          value={category}
          onChange={(v) => setCategory(v as ExamCategory)}
          options={Object.entries(EXAM_CATEGORIES).map(([value, label]) => ({ value, label }))}
        />
        <TextInput label="Data da realização" type="date" value={date} max={todayLocal()} onChange={(e) => setDate(e.target.value)} />
      </div>
      <TextInput label="Laboratório (opcional)" value={lab} onChange={(e) => setLab(e.target.value)} />
      <TextInput label="Profissional solicitante (opcional)" value={requestedBy} onChange={(e) => setRequestedBy(e.target.value)} />
      <SelectInput
        label="Documento original (do cofre)"
        value={documentId}
        onChange={setDocumentId}
        options={[{ value: "", label: "Nenhum" }, ...(docs.data?.items ?? []).map((d) => ({ value: d.id, label: d.title }))]}
      />

      <p className="text-[15px] font-bold text-[#F3F5F1]">Resultados</p>
      {rows.map((r, i) => (
        <div key={i} className="space-y-2 rounded-xl border border-[#2C322E] p-3">
          <div className="flex items-end gap-2">
            <div className="min-w-0 flex-1">
              <SelectInput
                label="Indicador"
                value={r.indicatorCode}
                onChange={(v) => setRow(i, { indicatorCode: v as ExamIndicator, unit: r.unit || EXAM_INDICATORS[v as ExamIndicator].unit })}
                options={Object.entries(EXAM_INDICATORS).map(([value, d]) => ({ value, label: d.name }))}
              />
            </div>
            <button
              type="button"
              onClick={() => setRows((rs) => rs.filter((_, idx) => idx !== i))}
              aria-label="Remover indicador"
              className="inline-flex h-12 w-12 items-center justify-center rounded-xl border border-[#2C322E] text-[#A7ADA7]"
            >
              <Trash2 className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
          {r.indicatorCode === "CUSTOM" && (
            <TextInput label="Nome do indicador" value={r.customName} onChange={(e) => setRow(i, { customName: e.target.value })} />
          )}
          <div className="grid grid-cols-2 gap-2">
            <TextInput label="Resultado" value={r.value} onChange={(e) => setRow(i, { value: e.target.value })} inputMode="decimal" />
            <TextInput label="Unidade (do laudo)" value={r.unit} onChange={(e) => setRow(i, { unit: e.target.value })} />
          </div>
          <TextInput label="Referência do laboratório" value={r.referenceText} onChange={(e) => setRow(i, { referenceText: e.target.value })} placeholder="Como consta no laudo" />
        </div>
      ))}
      <button
        type="button"
        onClick={() => setRows((rs) => [...rs, { indicatorCode: "GLUCOSE", customName: "", value: "", unit: EXAM_INDICATORS.GLUCOSE.unit, referenceText: "" }])}
        className="min-h-[44px] w-full rounded-full border border-dashed border-[#2C322E] text-[14px] font-semibold text-[#CDEF7F]"
      >
        + Adicionar indicador
      </button>
      <TextArea label="Observações" optional value={notes} onChange={(e) => setNotes(e.target.value)} />
      {error && <Notice tone="error">{error}</Notice>}
      <PrimaryButton onClick={save} loading={saving}>
        Salvar exame
      </PrimaryButton>
      {exam && (
        <button type="button" onClick={remove} className="min-h-[44px] w-full text-[15px] font-semibold text-red-300">
          Excluir exame
        </button>
      )}
      <button type="button" onClick={onCancel} className="min-h-[44px] w-full text-[15px] font-semibold text-[#A7ADA7]">
        Cancelar
      </button>
    </Card>
  );
}
