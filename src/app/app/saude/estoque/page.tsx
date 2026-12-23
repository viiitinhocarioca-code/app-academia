"use client";

import Link from "next/link";
import { useState } from "react";
import { Box, ChevronDown } from "lucide-react";
import {
  api,
  ApiError,
  Card,
  DisclaimerFooter,
  ErrorState,
  LoadingState,
  MascotCard,
  Notice,
  PrimaryButton,
  SaudeShell,
  SecondaryButton,
  SectionTitle,
  SelectInput,
  TextArea,
  TextInput,
  UnitInput,
  fmtDateBr,
  fmtDecimal,
  fmtMoney,
  parseDecimal,
  todayLocal,
  useResource,
} from "@/components/saude/ui";
import { MOVEMENT_LABEL, type MovementType } from "@/modules/saude/contracts";
import type { TreatmentDTO } from "@/modules/saude/service";

interface Lot {
  id: string;
  treatmentId: string | null;
  medicationName: string;
  presentation: string | null;
  stockUnit: string;
  quantityPurchased: number;
  balance: number;
  boxes: number | null;
  devices: number | null;
  lotNumber: string | null;
  expiresOn: string | null;
  purchasedOn: string | null;
  pricePaid: number | null;
  store: string | null;
  notes: string | null;
  movements: Array<{ id: string; type: string; quantity: number; reason: string | null; createdAt: string }>;
}
interface Inventory {
  lots: Lot[];
  alerts: Array<{ kind: string; lotId?: string; message: string }>;
  lowStockThreshold: number;
}

export default function EstoquePage() {
  const inv = useResource<Inventory>("estoque");
  const [adding, setAdding] = useState(false);
  const [openLot, setOpenLot] = useState<string | null>(null);

  const totals = new Map<string, { unit: string; name: string; qty: number }>();
  for (const l of inv.data?.lots ?? []) {
    const key = `${l.medicationName}|${l.stockUnit}`;
    const cur = totals.get(key) ?? { unit: l.stockUnit, name: l.medicationName, qty: 0 };
    cur.qty += Math.max(0, l.balance);
    totals.set(key, cur);
  }
  const purchases = (inv.data?.lots ?? [])
    .filter((l) => l.purchasedOn || l.pricePaid !== null)
    .sort((a, b) => (b.purchasedOn ?? "").localeCompare(a.purchasedOn ?? ""));

  return (
    <SaudeShell title="Meu estoque" subtitle="Medicamentos e compras registradas" active="inicio">
      <MascotCard title="Seu estoque em dia" text="Acompanhe quantidades e validade dos lotes." />

      {inv.loading && !inv.data ? (
        <LoadingState />
      ) : inv.error ? (
        <ErrorState error={inv.error} onRetry={inv.reload} />
      ) : (
        <>
          {inv.data!.alerts.map((a, i) => (
            <Notice key={`${a.kind}-${i}`} tone={a.kind === "EXPIRED" ? "error" : "warning"}>
              {a.message}
            </Notice>
          ))}

          <SectionTitle>Estoque atual</SectionTitle>
          {totals.size === 0 ? (
            <Notice>Nenhum item no estoque. Registre uma compra para acompanhar quantidades e validade.</Notice>
          ) : (
            Array.from(totals.values()).map((t) => (
              <Card key={`${t.name}-${t.unit}`} className="space-y-1">
                <p className="flex items-center gap-2 text-[17px] font-bold text-[#F3F5F1]">
                  <Box className="h-6 w-6 text-[#CDEF7F]" aria-hidden="true" />
                  <span className="break-words">{t.name}</span>
                </p>
                <div className="flex items-end justify-between gap-2">
                  <p className="text-[32px] font-bold leading-none text-[#CDEF7F]">
                    {fmtDecimal(t.qty, 2)} {t.unit}
                  </p>
                  <span className="text-[14px] text-[#A7ADA7]">Disponíveis</span>
                </div>
              </Card>
            ))
          )}

          {inv.data!.lots.length > 0 && (
            <>
              <SectionTitle>Lotes disponíveis</SectionTitle>
              <ul className="space-y-2">
                {inv.data!.lots.map((l) => (
                  <li key={l.id} className="rounded-2xl border border-[#2C322E] bg-[#191D1B]">
                    <button
                      type="button"
                      aria-expanded={openLot === l.id}
                      onClick={() => setOpenLot((o) => (o === l.id ? null : l.id))}
                      className="flex min-h-[64px] w-full items-center gap-3 p-3.5 text-left"
                    >
                      <Box className="h-6 w-6 shrink-0 text-[#CDEF7F]" aria-hidden="true" />
                      <span className="min-w-0 flex-1">
                        <span className="block break-words text-[16px] font-bold text-[#F3F5F1]">
                          {l.lotNumber ? `Lote ${l.lotNumber}` : l.medicationName}
                        </span>
                        <span className="block text-[14px] text-[#A7ADA7]">
                          {l.expiresOn
                            ? `Validade: ${fmtDateBr(l.expiresOn, { day: "2-digit", month: "2-digit", year: "numeric" })} · `
                            : ""}
                          {fmtDecimal(l.balance, 2)} {l.stockUnit}
                        </span>
                      </span>
                      <ChevronDown
                        className={`h-5 w-5 shrink-0 text-[#A7ADA7] transition-transform ${openLot === l.id ? "rotate-180" : ""}`}
                        aria-hidden="true"
                      />
                    </button>
                    {openLot === l.id && <LotDetail lot={l} onChanged={inv.reload} />}
                  </li>
                ))}
              </ul>
            </>
          )}

          {purchases.length > 0 && (
            <>
              <SectionTitle>Compras registradas</SectionTitle>
              <ol className="space-y-2">
                {purchases.map((l) => (
                  <li key={`p-${l.id}`} className="flex items-center justify-between gap-3 rounded-2xl border border-[#2C322E] bg-[#191D1B] p-3.5">
                    <span className="min-w-0">
                      <span className="block text-[16px] font-bold text-[#F3F5F1]">
                        {fmtDecimal(l.quantityPurchased, 2)} {l.stockUnit}
                      </span>
                      <span className="block text-[13px] text-[#A7ADA7]">
                        {l.purchasedOn ? fmtDateBr(l.purchasedOn, { day: "2-digit", month: "short", year: "numeric" }) : "Data não informada"}
                        {l.store ? ` · ${l.store}` : ""}
                      </span>
                    </span>
                    <span className="shrink-0 text-[16px] font-bold text-[#F3F5F1]">
                      {l.pricePaid !== null ? fmtMoney(l.pricePaid) : "—"}
                    </span>
                  </li>
                ))}
              </ol>
              <p className="text-[12px] text-[#A7ADA7]">
                Para levar uma compra às despesas, use Despesas de saúde e confirme o lançamento (evita duplicidade).
              </p>
            </>
          )}

          <Link
            href="/app/saude/perfil#lembretes"
            className="block rounded-2xl border border-[#2C322E] bg-[#191D1B] p-4 text-[14px] text-[#A7ADA7]"
          >
            <span className="block text-[16px] font-bold text-[#F3F5F1]">Lembrete de estoque</span>
            Avisar quando restar {inv.data!.lowStockThreshold} ou menos. Ajustar ›
          </Link>

          {adding ? (
            <NewLotForm
              onDone={() => {
                setAdding(false);
                void inv.reload();
              }}
              onCancel={() => setAdding(false)}
            />
          ) : (
            <PrimaryButton onClick={() => setAdding(true)}>+ Adicionar ao estoque</PrimaryButton>
          )}
        </>
      )}
      <DisclaimerFooter>O saldo segue as movimentações registradas. O app não estima doses restantes.</DisclaimerFooter>
    </SaudeShell>
  );
}

function LotDetail({ lot, onChanged }: { lot: Lot; onChanged: () => void }) {
  const [type, setType] = useState<"ADJUSTMENT" | "DISCARD" | "CORRECTION">("ADJUSTMENT");
  const [qty, setQty] = useState("");
  const [direction, setDirection] = useState<"out" | "in">("out");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setError(null);
    const q = parseDecimal(qty);
    if (q === null || Number.isNaN(q) || q <= 0) {
      setError("Informe a quantidade.");
      return;
    }
    setSaving(true);
    try {
      await api("estoque-movimento", {
        method: "POST",
        json: {
          lotId: lot.id,
          type,
          quantity: type === "DISCARD" || direction === "out" ? -q : q,
          reason: reason.trim(),
        },
      });
      setQty("");
      setReason("");
      onChanged();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Não foi possível registrar.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-3 border-t border-[#2C322E] p-3.5">
      <dl className="grid grid-cols-2 gap-2 text-[13px]">
        <dt className="text-[#A7ADA7]">Medicamento</dt>
        <dd className="break-words text-[#F3F5F1]">{lot.medicationName}</dd>
        {lot.presentation && (
          <>
            <dt className="text-[#A7ADA7]">Apresentação</dt>
            <dd className="break-words text-[#F3F5F1]">{lot.presentation}</dd>
          </>
        )}
        <dt className="text-[#A7ADA7]">Comprado</dt>
        <dd className="text-[#F3F5F1]">
          {fmtDecimal(lot.quantityPurchased, 2)} {lot.stockUnit}
        </dd>
      </dl>
      <div>
        <p className="mb-1 text-[14px] font-semibold text-[#F3F5F1]">Movimentações</p>
        <ul className="space-y-1 text-[13px] text-[#A7ADA7]">
          {lot.movements.map((m) => (
            <li key={m.id}>
              {new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit" }).format(new Date(m.createdAt))} ·{" "}
              {MOVEMENT_LABEL[m.type as MovementType] ?? m.type} · {m.quantity > 0 ? "+" : ""}
              {fmtDecimal(m.quantity, 2)} {lot.stockUnit}
              {m.reason ? ` · ${m.reason}` : ""}
            </li>
          ))}
        </ul>
      </div>
      <SelectInput
        label="Registrar movimentação"
        value={type}
        onChange={(v) => setType(v as typeof type)}
        options={[
          { value: "ADJUSTMENT", label: "Ajuste de estoque" },
          { value: "DISCARD", label: "Descarte" },
          { value: "CORRECTION", label: "Correção" },
        ]}
      />
      {type !== "DISCARD" && (
        <SelectInput
          label="Sentido"
          value={direction}
          onChange={(v) => setDirection(v as "in" | "out")}
          options={[
            { value: "out", label: "Saída" },
            { value: "in", label: "Entrada" },
          ]}
        />
      )}
      <UnitInput label="Quantidade" unit={lot.stockUnit} value={qty} onChange={setQty} />
      <TextInput label="Motivo" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ex.: conferência do estoque" />
      {error && <Notice tone="error">{error}</Notice>}
      <SecondaryButton className="w-full" onClick={save} disabled={saving}>
        {saving ? "Salvando…" : "Registrar movimentação"}
      </SecondaryButton>
    </div>
  );
}

function NewLotForm({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const treatments = useResource<{ items: TreatmentDTO[] }>("tratamentos");
  const [treatmentId, setTreatmentId] = useState("");
  const [name, setName] = useState("");
  const [presentation, setPresentation] = useState("");
  const [unit, setUnit] = useState("caixa");
  const [qty, setQty] = useState("");
  const [boxes, setBoxes] = useState("");
  const [devices, setDevices] = useState("");
  const [lotNumber, setLotNumber] = useState("");
  const [expires, setExpires] = useState("");
  const [purchasedOn, setPurchasedOn] = useState(todayLocal());
  const [price, setPrice] = useState("");
  const [store, setStore] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setError(null);
    const q = parseDecimal(qty);
    const p = parseDecimal(price);
    if (q === null || Number.isNaN(q) || q <= 0) return setError("Informe a quantidade adquirida.");
    if (Number.isNaN(p)) return setError("Confira o valor pago.");
    const t = treatments.data?.items.find((x) => x.id === treatmentId);
    setSaving(true);
    try {
      await api("estoque", {
        method: "POST",
        json: {
          treatmentId: treatmentId || null,
          medicationName: (name.trim() || t?.medicationName || "").trim(),
          presentation: presentation.trim() || t?.presentation || null,
          stockUnit: unit.trim() || "unidade",
          quantityPurchased: q,
          boxes: boxes ? Number(boxes) : null,
          devices: devices ? Number(devices) : null,
          lotNumber: lotNumber.trim() || null,
          expiresOn: expires || null,
          purchasedOn: purchasedOn || null,
          pricePaid: p,
          store: store.trim() || null,
          notes: notes.trim() || null,
        },
      });
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível salvar.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="space-y-3">
      <h3 className="text-[17px] font-bold text-[#F3F5F1]">Adicionar ao estoque</h3>
      <SelectInput
        label="Tratamento (opcional)"
        value={treatmentId}
        onChange={setTreatmentId}
        options={[
          { value: "", label: "Sem vínculo" },
          ...(treatments.data?.items ?? []).map((t) => ({ value: t.id, label: t.medicationName })),
        ]}
      />
      <TextInput label="Medicamento" value={name} onChange={(e) => setName(e.target.value)} placeholder="Usa o do tratamento se vazio" />
      <TextInput label="Apresentação" value={presentation} onChange={(e) => setPresentation(e.target.value)} />
      <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
        <TextInput label="Unidade de estoque" value={unit} onChange={(e) => setUnit(e.target.value)} hint="Ex.: caixa, caneta, frasco" />
        <UnitInput label="Quantidade adquirida" unit={unit || "un."} value={qty} onChange={setQty} />
      </div>
      <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
        <TextInput label="Caixas (opcional)" inputMode="numeric" value={boxes} onChange={(e) => setBoxes(e.target.value.replace(/\D/g, ""))} />
        <TextInput label="Dispositivos (opcional)" inputMode="numeric" value={devices} onChange={(e) => setDevices(e.target.value.replace(/\D/g, ""))} />
      </div>
      <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
        <TextInput label="Lote" value={lotNumber} onChange={(e) => setLotNumber(e.target.value)} />
        <TextInput label="Validade" type="date" value={expires} onChange={(e) => setExpires(e.target.value)} />
      </div>
      <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
        <TextInput label="Data da compra" type="date" value={purchasedOn} onChange={(e) => setPurchasedOn(e.target.value)} />
        <UnitInput label="Valor pago" unit="R$" value={price} onChange={setPrice} placeholder="Opcional" />
      </div>
      <TextInput label="Estabelecimento (opcional)" value={store} onChange={(e) => setStore(e.target.value)} />
      <TextArea label="Observações" optional value={notes} onChange={(e) => setNotes(e.target.value)} />
      <p className="text-[12px] text-[#A7ADA7]">O comprovante pode ser guardado no Cofre de saúde.</p>
      {error && <Notice tone="error">{error}</Notice>}
      <PrimaryButton onClick={save} loading={saving}>
        Salvar compra
      </PrimaryButton>
      <button type="button" onClick={onCancel} className="min-h-[44px] w-full text-[15px] font-semibold text-[#A7ADA7]">
        Cancelar
      </button>
    </Card>
  );
}
