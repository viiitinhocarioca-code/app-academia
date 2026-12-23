"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import {
  api,
  Card,
  DisclaimerFooter,
  ErrorState,
  LoadingState,
  Notice,
  PrimaryButton,
  SaudeShell,
  SectionTitle,
  SelectInput,
  TextArea,
  TextInput,
  UnitInput,
  fmtDateBr,
  fmtMoney,
  parseDecimal,
  todayLocal,
  useResource,
} from "@/components/saude/ui";
import { EXPENSE_CATEGORIES, PAYMENT_METHODS, type ExpenseCategory } from "@/modules/saude/contracts";
import type { ExpenseDTO } from "@/modules/saude/management";

interface Expenses {
  year: number;
  items: ExpenseDTO[];
  yearTotal: number;
  monthly: Array<{ month: string; total: number }>;
  byCategory: Array<{ category: string; total: number }>;
  pendingInventoryPurchases: Array<{ lotId: string; description: string; amount: number; paidOn: string | null; store: string | null }>;
}

const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

export default function DespesasPage() {
  const today = todayLocal();
  const [year, setYear] = useState(Number(today.slice(0, 4)));
  const [month, setMonth] = useState(Number(today.slice(5, 7)));
  const { data, error, loading, reload } = useResource<Expenses>(`despesas?ano=${year}`);
  const [adding, setAdding] = useState(false);

  const monthKey = `${year}-${String(month).padStart(2, "0")}`;
  const monthTotal = data?.monthly.find((m) => m.month === monthKey)?.total ?? 0;
  const prevTotal = data?.monthly.find((m) => m.month === `${year}-${String(month - 1).padStart(2, "0")}`)?.total ?? null;
  const maxMonth = Math.max(1, ...(data?.monthly.map((m) => m.total) ?? [1]));
  const monthItems = (data?.items ?? []).filter((i) => i.paidOn.startsWith(monthKey));

  async function importLot(lotId: string) {
    if (!window.confirm("Lançar esta compra do estoque como despesa?")) return;
    await api("despesa-estoque", { method: "POST", json: { lotId } });
    await reload();
  }
  async function remove(id: string) {
    if (!window.confirm("Excluir esta despesa?")) return;
    await api(`despesas?id=${id}`, { method: "DELETE" });
    await reload();
  }

  return (
    <SaudeShell title="Despesas de saúde" subtitle="Seus gastos organizados" back="/app/saude/relatorio" active="inicio">
      <div className="grid grid-cols-2 gap-3">
        <SelectInput label="Ano" value={String(year)} onChange={(v) => setYear(Number(v))} options={[0, 1, 2, 3].map((d) => ({ value: String(Number(today.slice(0, 4)) - d), label: String(Number(today.slice(0, 4)) - d) }))} />
        <SelectInput label="Mês" value={String(month)} onChange={(v) => setMonth(Number(v))} options={MONTHS.map((m, i) => ({ value: String(i + 1), label: m }))} />
      </div>

      {loading && !data ? (
        <LoadingState />
      ) : error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : data ? (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Card>
              <p className="text-[13px] text-[#A7ADA7]">Total do mês</p>
              <p className="text-[22px] font-bold text-[#CDEF7F]">{fmtMoney(monthTotal)}</p>
              {prevTotal !== null && (
                <p className="text-[12px] text-[#A7ADA7]">
                  Mês anterior: {fmtMoney(prevTotal)}
                </p>
              )}
            </Card>
            <Card>
              <p className="text-[13px] text-[#A7ADA7]">Total do ano</p>
              <p className="text-[22px] font-bold text-[#F3F5F1]">{fmtMoney(data.yearTotal)}</p>
            </Card>
          </div>

          <Card className="space-y-2">
            <p className="text-[15px] font-bold text-[#F3F5F1]">Por mês</p>
            <div className="flex h-28 items-end gap-1" role="img" aria-label="Despesas por mês">
              {data.monthly.map((m, i) => (
                <button
                  key={m.month}
                  type="button"
                  onClick={() => setMonth(i + 1)}
                  aria-label={`${MONTHS[i]}: ${fmtMoney(m.total)}`}
                  className="flex min-w-0 flex-1 flex-col items-center justify-end gap-1"
                >
                  <span className={`w-full rounded-sm ${i + 1 === month ? "bg-[#CDEF7F]" : "bg-[#3A413C]"}`} style={{ height: `${m.total > 0 ? Math.max(4, (m.total / maxMonth) * 88) : 2}px` }} />
                  <span className="text-[10px] text-[#A7ADA7]">{MONTHS[i]}</span>
                </button>
              ))}
            </div>
          </Card>

          {data.byCategory.length > 0 && (
            <Card className="space-y-2">
              <p className="text-[15px] font-bold text-[#F3F5F1]">Por categoria ({year})</p>
              {data.byCategory.map((c) => (
                <div key={c.category} className="space-y-1">
                  <div className="flex justify-between text-[13px]">
                    <span className="text-[#F3F5F1]">{EXPENSE_CATEGORIES[c.category as ExpenseCategory] ?? c.category}</span>
                    <span className="text-[#A7ADA7]">{fmtMoney(c.total)}</span>
                  </div>
                  <div className="h-2 rounded-full bg-[#2C322E]">
                    <div className="h-2 rounded-full bg-[#CDEF7F]" style={{ width: `${(c.total / data.yearTotal) * 100}%` }} />
                  </div>
                </div>
              ))}
            </Card>
          )}

          {data.pendingInventoryPurchases.length > 0 && (
            <Card className="space-y-2">
              <p className="text-[15px] font-bold text-[#F3F5F1]">Compras do estoque</p>
              <p className="text-[13px] text-[#A7ADA7]">Confirme para lançar como despesa. Cada compra entra uma única vez.</p>
              {data.pendingInventoryPurchases.map((p) => (
                <div key={p.lotId} className="flex items-center justify-between gap-3 border-t border-[#2C322E] pt-2">
                  <span className="min-w-0 text-[14px] text-[#F3F5F1]">
                    <span className="block break-words">{p.description}</span>
                    <span className="text-[12px] text-[#A7ADA7]">{fmtMoney(p.amount)}</span>
                  </span>
                  <button type="button" onClick={() => importLot(p.lotId)} className="min-h-[44px] shrink-0 rounded-full border border-[#CDEF7F] px-3 text-[13px] font-semibold text-[#CDEF7F]">
                    Lançar
                  </button>
                </div>
              ))}
            </Card>
          )}

          {adding ? (
            <ExpenseForm onDone={() => { setAdding(false); void reload(); }} onCancel={() => setAdding(false)} />
          ) : (
            <PrimaryButton onClick={() => setAdding(true)}>
              <Plus className="mr-1 h-5 w-5" aria-hidden="true" /> Nova despesa
            </PrimaryButton>
          )}

          <SectionTitle>Despesas de {MONTHS[month - 1]}</SectionTitle>
          {monthItems.length === 0 ? (
            <Notice>Nenhuma despesa neste mês.</Notice>
          ) : (
            <ul className="space-y-2">
              {monthItems.map((e) => (
                <li key={e.id} className="flex items-center gap-3 rounded-2xl border border-[#2C322E] bg-[#191D1B] p-3.5">
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-[15px] font-bold text-[#F3F5F1]">{e.description}</p>
                    <p className="text-[12px] text-[#A7ADA7]">
                      {fmtDateBr(e.paidOn)} · {EXPENSE_CATEGORIES[e.category as ExpenseCategory] ?? e.category}
                      {e.sourceType === "INVENTORY_LOT" ? " · do estoque" : ""}
                    </p>
                  </div>
                  <span className="shrink-0 text-[15px] font-bold text-[#F3F5F1]">{fmtMoney(e.amount)}</span>
                  <button type="button" onClick={() => remove(e.id)} aria-label="Excluir despesa" className="inline-flex h-11 w-11 items-center justify-center text-[#A7ADA7]">
                    <Trash2 className="h-5 w-5" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : null}
      <DisclaimerFooter>Controle pessoal. O app não vende medicamentos.</DisclaimerFooter>
    </SaudeShell>
  );
}

function ExpenseForm({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<ExpenseCategory>("CONSULTATION");
  const [amount, setAmount] = useState("");
  const [paidOn, setPaidOn] = useState(todayLocal());
  const [method, setMethod] = useState("");
  const [store, setStore] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function save() {
    const value = parseDecimal(amount);
    if (value === null || Number.isNaN(value) || value <= 0) return setError("Informe o valor.");
    setSaving(true);
    setError(null);
    try {
      await api("despesas", {
        method: "POST",
        json: { description: description.trim(), category, amount: value, paidOn, paymentMethod: method || null, store: store.trim() || null, receiptDocumentId: null, notes: notes.trim() || null },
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
      <h3 className="text-[17px] font-bold text-[#F3F5F1]">Nova despesa</h3>
      <TextInput label="Descrição" value={description} onChange={(e) => setDescription(e.target.value)} />
      <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
        <SelectInput label="Categoria" value={category} onChange={(v) => setCategory(v as ExpenseCategory)} options={Object.entries(EXPENSE_CATEGORIES).map(([value, label]) => ({ value, label }))} />
        <UnitInput label="Valor" unit="R$" value={amount} onChange={setAmount} />
      </div>
      <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
        <TextInput label="Data" type="date" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />
        <SelectInput label="Pagamento" value={method} onChange={setMethod} options={[{ value: "", label: "Não informado" }, ...Object.entries(PAYMENT_METHODS).map(([value, label]) => ({ value, label }))]} />
      </div>
      <TextInput label="Estabelecimento (opcional)" value={store} onChange={(e) => setStore(e.target.value)} />
      <TextArea label="Observações" optional value={notes} onChange={(e) => setNotes(e.target.value)} />
      <p className="text-[12px] text-[#A7ADA7]">O comprovante pode ser guardado no Cofre de saúde (categoria Comprovantes).</p>
      {error && <Notice tone="error">{error}</Notice>}
      <PrimaryButton onClick={save} loading={saving}>Salvar despesa</PrimaryButton>
      <button type="button" onClick={onCancel} className="min-h-[44px] w-full text-[15px] font-semibold text-[#A7ADA7]">Cancelar</button>
    </Card>
  );
}
