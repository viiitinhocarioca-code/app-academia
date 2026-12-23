"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Box, CalendarDays, ChevronRight, Droplet, FileText, Pill } from "lucide-react";
import {
  api,
  ApiError,
  Card,
  Chip,
  DisclaimerFooter,
  ErrorState,
  LoadingState,
  Notice,
  PrimaryButton,
  SaudeShell,
  SecondaryButton,
  SelectInput,
  TextArea,
  TextInput,
  UnitInput,
  fmtDecimal,
  parseDecimal,
  todayLocal,
  useResource,
} from "@/components/saude/ui";
import { SITE_CODES, SITE_LABEL, type SiteCode } from "@/modules/saude/contracts";
import type { ApplicationDTO, TreatmentDTO } from "@/modules/saude/service";

interface InventoryDTO {
  lots: Array<{
    id: string;
    treatmentId: string | null;
    medicationName: string;
    lotNumber: string | null;
    expiresOn: string | null;
    balance: number;
    stockUnit: string;
  }>;
}

function newMutationId(): string {
  return `app-${crypto.randomUUID()}`;
}

export default function RegistrarAplicacaoPage() {
  return (
    <Suspense fallback={null}>
      <Content />
    </Suspense>
  );
}

function Step({ icon, title, children, last }: { icon: React.ReactNode; title: string; children: React.ReactNode; last?: boolean }) {
  return (
    <section className="grid grid-cols-[2.75rem_minmax(0,1fr)] gap-x-3">
      <div className="relative flex flex-col items-center">
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#CDEF7F]/10 text-[#CDEF7F]" aria-hidden="true">
          {icon}
        </span>
        {!last && <span aria-hidden="true" className="mt-1 w-px flex-1 bg-[#2C322E]" />}
      </div>
      <div className="min-w-0 space-y-2 pb-4">
        <h2 className="pt-2 text-[18px] font-bold text-[#F3F5F1]">{title}</h2>
        {children}
      </div>
    </section>
  );
}

function Content() {
  const router = useRouter();
  const search = useSearchParams();
  const editId = search.get("id");
  const treatments = useResource<{ items: TreatmentDTO[] }>("tratamentos");
  const inventory = useResource<InventoryDTO>("estoque");
  const existing = useResource<{ item: ApplicationDTO }>(editId ? `aplicacoes?id=${encodeURIComponent(editId)}` : null);

  const [treatmentId, setTreatmentId] = useState(search.get("tratamento") ?? "");
  const [dose, setDose] = useState("");
  const [volume, setVolume] = useState("");
  const [date, setDate] = useState(todayLocal());
  const [time, setTime] = useState("");
  const [site, setSite] = useState<SiteCode>("NOT_INFORMED");
  const [siteNotes, setSiteNotes] = useState("");
  const [showSites, setShowSites] = useState(false);
  const [lot, setLot] = useState("");
  const [expires, setExpires] = useState("");
  const [notes, setNotes] = useState("");
  const [useStock, setUseStock] = useState(false);
  const [stockLotId, setStockLotId] = useState("");
  const [stockQty, setStockQty] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  // Gerado no primeiro envio e mantido em novas tentativas: evita registro duplicado.
  const mutationId = useRef<string | null>(null);

  const usable = useMemo(
    () => (treatments.data?.items ?? []).filter((t) => t.status !== "ENDED" || t.id === treatmentId),
    [treatments.data, treatmentId],
  );
  const selected = usable.find((t) => t.id === treatmentId) ?? null;

  useEffect(() => {
    if (!treatmentId && usable.length > 0) {
      const id = window.setTimeout(() => setTreatmentId(usable[0].id), 0);
      return () => window.clearTimeout(id);
    }
  }, [usable, treatmentId]);

  // Modo edição: carrega o registro existente uma vez.
  const loadedEdit = useRef(false);
  useEffect(() => {
    const a = existing.data?.item;
    if (!a || loadedEdit.current) return;
    loadedEdit.current = true;
    const id = window.setTimeout(() => {
      setTreatmentId(a.treatmentId);
      setDose(a.doseMg !== null ? String(a.doseMg).replace(".", ",") : "");
      setVolume(a.volumeMl !== null ? String(a.volumeMl).replace(".", ",") : "");
      setDate(a.localDate);
      setTime(a.localTime ?? "");
      setSite((a.site as SiteCode) ?? "NOT_INFORMED");
      setSiteNotes(a.siteNotes ?? "");
      setLot(a.lotNumber ?? "");
      setExpires(a.expiresOn ?? "");
      setNotes(a.notes ?? "");
    }, 0);
    return () => window.clearTimeout(id);
  }, [existing.data]);

  const lotsForTreatment = (inventory.data?.lots ?? []).filter(
    (l) => !l.treatmentId || l.treatmentId === treatmentId,
  );
  const stockLot = lotsForTreatment.find((l) => l.id === stockLotId) ?? null;

  async function save() {
    setError(null);
    setWarnings([]);
    const doseMg = parseDecimal(dose);
    const volumeMl = parseDecimal(volume);
    if (Number.isNaN(doseMg) || Number.isNaN(volumeMl)) {
      setError("Confira os números de dose e volume.");
      return;
    }
    if (!treatmentId) {
      setError("Selecione o tratamento.");
      return;
    }
    setSaving(true);
    try {
      const fields = {
        localDate: date,
        localTime: time || null,
        doseMg,
        volumeMl,
        site,
        siteNotes: siteNotes.trim() || null,
        lotNumber: lot.trim() || null,
        expiresOn: expires || null,
        notes: notes.trim() || null,
      };
      if (editId) {
        await api(`aplicacoes?id=${encodeURIComponent(editId)}`, { method: "PATCH", json: fields });
        router.push(`/app/saude/tratamento?id=${treatmentId}#aplicacoes`);
        return;
      }
      let stock: { lotId: string; quantity: number } | null = null;
      if (useStock) {
        const q = parseDecimal(stockQty);
        if (!stockLotId || q === null || Number.isNaN(q) || q <= 0) {
          throw new ApiError("Para baixar do estoque, escolha o lote e informe a quantidade usada.", 400);
        }
        stock = { lotId: stockLotId, quantity: q };
      }
      const res = await api<{ application: ApplicationDTO; warnings: string[] }>("aplicacoes", {
        method: "POST",
        json: { treatmentId, ...fields, stock, clientMutationId: (mutationId.current ??= newMutationId()) },
      });
      if (res.warnings.length > 0) {
        setWarnings(res.warnings);
        mutationId.current = null;
      } else {
        router.push(`/app/saude/tratamento?id=${treatmentId}#aplicacoes`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível salvar.");
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!editId || !window.confirm("Excluir este registro? A exclusão fica no histórico de alterações.")) return;
    setSaving(true);
    try {
      await api(`aplicacoes?id=${encodeURIComponent(editId)}`, { method: "DELETE" });
      router.push(`/app/saude/tratamento?id=${treatmentId}#aplicacoes`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível excluir.");
      setSaving(false);
    }
  }

  const title = editId ? "Corrigir aplicação" : "Registrar aplicação";

  if ((treatments.loading && !treatments.data) || (editId && existing.loading && !existing.data)) {
    return (
      <SaudeShell title={title} active="inicio">
        <LoadingState />
      </SaudeShell>
    );
  }
  if (treatments.error || existing.error) {
    return (
      <SaudeShell title={title} active="inicio">
        <ErrorState error={(treatments.error ?? existing.error)!} onRetry={() => { treatments.reload(); existing.reload(); }} />
      </SaudeShell>
    );
  }
  if (usable.length === 0) {
    return (
      <SaudeShell title={title} active="inicio">
        <Notice>Cadastre um tratamento antes de registrar aplicações.</Notice>
        <Link
          href="/app/saude/tratamento?novo=1"
          className="flex min-h-[52px] items-center justify-center rounded-full bg-[#CDEF7F] font-bold text-[#101211]"
        >
          Cadastrar tratamento
        </Link>
      </SaudeShell>
    );
  }

  const v = selected?.currentVersion ?? null;

  if (warnings.length > 0) {
    return (
      <SaudeShell title={title} active="inicio">
        <Notice tone="success">Aplicação registrada.</Notice>
        {warnings.map((w) => (
          <Notice key={w} tone="warning">
            {w}
          </Notice>
        ))}
        <PrimaryButton onClick={() => router.push(`/app/saude/tratamento?id=${treatmentId}#aplicacoes`)}>
          Ver aplicações
        </PrimaryButton>
      </SaudeShell>
    );
  }

  return (
    <SaudeShell title={title} active="inicio" back={selected ? `/app/saude/tratamento?id=${selected.id}` : "/app/saude"}>
      <div>
        <Step icon={<Pill className="h-5 w-5" />} title="Medicamento e prescrição">
          {usable.length > 1 && !editId ? (
            <SelectInput
              label="Tratamento"
              value={treatmentId}
              onChange={setTreatmentId}
              options={usable.map((t) => ({ value: t.id, label: t.medicationName }))}
            />
          ) : null}
          {selected && (
            <Card className="space-y-1">
              <p className="break-words text-[20px] font-bold text-[#F3F5F1]">
                {[selected.medicationName, selected.activeIngredient].filter(Boolean).join(" · ")}
              </p>
              {selected.presentation && <p className="text-[14px] text-[#A7ADA7]">{selected.presentation}</p>}
              <Link
                href={`/app/saude/tratamento?id=${selected.id}`}
                className="inline-flex min-h-[44px] items-center gap-1 text-[15px] font-semibold text-[#CDEF7F]"
              >
                Ver receita vinculada <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Card>
          )}
        </Step>

        <Step icon={<Droplet className="h-5 w-5" />} title="Dose e volume registrados">
          <Card className="space-y-3">
            <div className="flex items-center justify-between gap-3 border-b border-[#2C322E] pb-3 text-[14px]">
              <span className="text-[#A7ADA7]">Dose prescrita</span>
              <span className="font-bold text-[#F3F5F1]">
                {v?.prescribedDoseMg !== null && v?.prescribedDoseMg !== undefined
                  ? `${fmtDecimal(v.prescribedDoseMg)} mg`
                  : "Conforme receita"}
              </span>
            </div>
            <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
              <UnitInput label="Dose aplicada" unit="mg" value={dose} onChange={setDose} />
              <UnitInput label="Volume (se aplicável)" unit="mL" value={volume} onChange={setVolume} />
            </div>
            <p className="text-[12px] text-[#A7ADA7]">mg e mL são registrados separadamente; o app não converte um no outro.</p>
          </Card>
        </Step>

        <Step icon={<CalendarDays className="h-5 w-5" />} title="Quando e onde">
          <Card className="space-y-3">
            <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
              <TextInput label="Data" type="date" value={date} max={todayLocal()} onChange={(e) => setDate(e.target.value)} />
              <TextInput label="Horário" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
            </div>
            <button
              type="button"
              onClick={() => setShowSites((s) => !s)}
              aria-expanded={showSites}
              className="flex min-h-[48px] w-full items-center justify-between gap-3 border-t border-[#2C322E] pt-3 text-left"
            >
              <span className="text-[15px] font-bold text-[#F3F5F1]">Local registrado</span>
              <span className="flex items-center gap-1 text-[14px] text-[#A7ADA7]">
                {site === "NOT_INFORMED" ? "Selecionar" : SITE_LABEL[site]}
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </span>
            </button>
            {showSites && (
              <div className="space-y-2">
                <div className="flex flex-wrap gap-2">
                  {SITE_CODES.map((code) => (
                    <Chip key={code} selected={site === code} onClick={() => setSite(code)}>
                      {SITE_LABEL[code]}
                    </Chip>
                  ))}
                </div>
                <TextInput label="Observação do local (opcional)" value={siteNotes} onChange={(e) => setSiteNotes(e.target.value)} />
                <p className="text-[12px] text-[#A7ADA7]">
                  Registro histórico do local usado. O app não indica onde aplicar: siga a bula e a orientação profissional.{" "}
                  <Link href="/app/saude/mapa" className="font-semibold text-[#CDEF7F]">
                    Ver mapa corporal
                  </Link>
                </p>
              </div>
            )}
          </Card>
        </Step>

        <Step icon={<Box className="h-5 w-5" />} title="Lote e validade" last>
          <Card className="space-y-3">
            <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
              <TextInput label="Lote" value={lot} onChange={(e) => setLot(e.target.value)} placeholder="Opcional" />
              <TextInput label="Validade" type="date" value={expires} onChange={(e) => setExpires(e.target.value)} />
            </div>
            {!editId && lotsForTreatment.length > 0 && (
              <div className="space-y-3 border-t border-[#2C322E] pt-3">
                <label className="flex min-h-[44px] items-center gap-3 text-[15px] text-[#F3F5F1]">
                  <input
                    type="checkbox"
                    checked={useStock}
                    onChange={(e) => setUseStock(e.target.checked)}
                    className="h-5 w-5 accent-[#CDEF7F]"
                  />
                  Baixar do meu estoque
                </label>
                {useStock && (
                  <>
                    <SelectInput
                      label="Lote do estoque"
                      value={stockLotId}
                      onChange={(id) => {
                        setStockLotId(id);
                        const l = lotsForTreatment.find((x) => x.id === id);
                        if (l?.lotNumber && !lot) setLot(l.lotNumber);
                        if (l?.expiresOn && !expires) setExpires(l.expiresOn);
                      }}
                      options={[
                        { value: "", label: "Selecione" },
                        ...lotsForTreatment.map((l) => ({
                          value: l.id,
                          label: `${l.medicationName}${l.lotNumber ? ` · ${l.lotNumber}` : ""} · saldo ${fmtDecimal(l.balance, 2)} ${l.stockUnit}`,
                        })),
                      ]}
                    />
                    <UnitInput
                      label="Quantidade usada"
                      unit={stockLot?.stockUnit ?? "un."}
                      value={stockQty}
                      onChange={setStockQty}
                      hint="Informe o que saiu do estoque. O app não presume uma unidade por aplicação."
                    />
                  </>
                )}
              </div>
            )}
          </Card>
        </Step>
      </div>

      <Card className="space-y-2">
        <div className="flex items-center gap-2 text-[#CDEF7F]">
          <FileText className="h-5 w-5" aria-hidden="true" />
          <span className="text-[16px] font-bold text-[#F3F5F1]">Observações</span>
        </div>
        <TextArea label="Observação" optional value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Adicionar observação" />
      </Card>

      {error && <Notice tone="error">{error}</Notice>}
      <PrimaryButton onClick={save} loading={saving}>
        {editId ? "Salvar correção" : "Salvar registro"}
      </PrimaryButton>
      {editId && (
        <SecondaryButton className="w-full" onClick={remove} disabled={saving}>
          Excluir registro
        </SecondaryButton>
      )}
      <DisclaimerFooter>Registre apenas o que foi efetivamente aplicado.</DisclaimerFooter>
    </SaudeShell>
  );
}
