"use client";

import {TrainerShell} from "@/components/layout/TrainerShell";
import {NutritionistShell} from "@/components/layout/NutritionistShell";
import {usePathname} from "next/navigation";
import { useEffect, useState } from "react";
import { Download, Plus, Wallet } from "lucide-react";

interface ConsultingSummary {
  totalReceivableCents: number;
  receivedManualCents: number;
  receivedExternalCents: number;
  totalReceivedCents: number;
  pendingCount: number;
  overdueCount: number;
  upcomingRenewals: number;
}

interface InvRow {
  id: string;
  dueDate: string;
  amountCents: number;
  paidAmountCents: number;
  status: string;
  paymentSource: string;
  receiptProofUrl:string|null;
  notes:string|null;
  contract: { plan: { name: string }; student: { name: string } };
}

function brl(cents: number) {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export default function ConsultoriaFinanceiroPage() {
  const nutrition=usePathname().startsWith("/nutri");
  const Shell=nutrition?NutritionistShell:TrainerShell;
  const [options,setOptions]=useState<{plans:{id:string;name:string;amountCents:number}[];students:{id:string;name:string}[];contact?:{whatsappEnabled:boolean;whatsappNumber:string|null}}>();
  const [filter,setFilter]=useState(""),[month,setMonth]=useState("");
  const [busy,setBusy]=useState(false);
  const [summary, setSummary] = useState<ConsultingSummary | null>(null);
  const [invoices, setInvoices] = useState<InvRow[]>([]);
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  async function loadAll() {
    const plans=await fetch("/api/consulting/plans");
    if(plans.ok)setOptions(await plans.json());
    const res = await fetch("/api/consulting/dashboard");
    if(!res.ok)setMsg("Não foi possível carregar as mensalidades.");
    if (res.ok) {
      const d = await res.json();
      setSummary(d.summary);
      setInvoices(d.invoices ?? []);
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadAll().catch(()=>setMsg("Confira sua conexão."));
  }, []);

  async function save(path:string,method:string,payload:object){
    if(busy)return;
    setBusy(true);
    try{
      const r=await fetch("/api/consulting/"+path,{method,headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
      if(!r.ok)return setMsg((await r.json()).error);
      setMsg("Alterações salvas.");
      if(path==="plans"&&method==="POST"){setName("");setAmount("")}
      await loadAll();
    }catch{setMsg("Confira a conexão antes de tentar novamente.")}
    finally{setBusy(false)}
  }
  const visible=invoices.filter(i=>i.contract.student.name.toLowerCase().includes(filter.toLowerCase())&&i.dueDate.startsWith(month));
  return (<Shell title="Consultoria">
    <fieldset disabled={busy} className="mx-auto [&_select]:bg-neutral-800 [&_input]:bg-neutral-800 [&_input]:p-2 [&_select]:p-2 [&_input]:rounded-lg [&_select]:rounded-lg max-w-5xl space-y-6 px-4 py-6 text-[#F5F5F5]">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Financeiro da Consultoria</h1>
          <p className="text-xs text-[#A1A1AA]">
            Controle separado da assinatura SaaS — sem intermediação dos valores dos alunos.
          </p>
        </div>
        <a
          href="/api/consulting/dashboard?format=csv"
          className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#242424] px-4 text-xs font-semibold hover:bg-white/10"
        >
          <Download className="h-4 w-4 text-[#CDFA48]" /> Exportar CSV
        </a>
      </header>

      {msg && (
        <div className="rounded-xl border border-[#CDFA48]/40 bg-[#CDFA48]/10 px-4 py-3 text-xs text-[#CDFA48]">
          {msg}
        </div>
      )}

      {summary && (
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-white/10 bg-[#171717] p-5">
            <div className="text-xs text-[#A1A1AA]">A receber</div>
            <div className="mt-2 text-2xl font-bold">{brl(summary.totalReceivableCents)}</div>
          </div>
          <div className="rounded-2xl border border-white/10 bg-[#171717] p-5">
            <div className="text-xs text-[#A1A1AA]">Recebido (manual)</div>
            <div className="mt-2 text-2xl font-bold text-[#CDFA48]">{brl(summary.receivedManualCents)}</div>
          </div>
          <div className="rounded-2xl border border-white/10 bg-[#171717] p-5">
            <div className="text-xs text-[#A1A1AA]">Vencidas</div>
            <div className="mt-2 text-2xl font-bold text-red-400">{summary.overdueCount}</div>
          </div>
          <div className="rounded-2xl border border-white/10 bg-[#171717] p-5">
            <div className="text-xs text-[#A1A1AA]">Renovações (7 dias)</div>
            <div className="mt-2 text-2xl font-bold">{summary.upcomingRenewals}</div>
          </div>
        </section>
      )}

      <section className="rounded-2xl border border-white/10 bg-[#171717] p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Wallet className="h-5 w-5 text-[#CDFA48]" />
          <h2 className="font-semibold">Novo Plano de Consultoria</h2>
        </div>
        <form className="grid gap-3 text-sm sm:grid-cols-2" onSubmit={e=>{
          e.preventDefault();
          const data=Object.fromEntries(new FormData(e.currentTarget));
          void save("plans","POST",{...data,name,amountCents:Math.round(Number(amount.replace(",","."))*100),sessionsCount:Number(data.sessionsCount)||null});
        }}>
          <select aria-label="Modalidade" name="modality" defaultValue={nutrition?"NUTRITION":"ONLINE_TRAINING"}>
            <option value="ONLINE_TRAINING">Treino online</option><option value="NUTRITION">Nutrição</option><option value="IN_PERSON">Presencial</option><option value="COMBINED">Combinado</option>
          </select>
          <select aria-label="Periodicidade" name="billingCycle"><option value="MONTHLY">Mensal</option><option value="QUARTERLY">Trimestral</option><option value="SEMIANNUAL">Semestral</option><option value="ANNUAL">Anual</option><option value="SINGLE">Avulso</option></select>
          <input placeholder="Descrição" name="description"/><input placeholder="Sessões" type="number" min="1" name="sessionsCount"/>
          <input placeholder="Condições de renovação" name="renewalTerms"/><input placeholder="Chave Pix" name="pixKey"/>
          <input placeholder="Link de pagamento https://" name="paymentUrl" type="url"/>
          <input
            required minLength={2} value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex.: Consultoria Online Mensal"
            className="flex-1 rounded-xl border border-white/10 bg-[#242424] px-3 py-2.5 text-sm"
          />
          <input
            required inputMode="decimal" value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="Valor R$"
            className="w-full rounded-xl border border-white/10 bg-[#242424] px-3 py-2.5 text-sm sm:w-36"
          />
          <button
            type="submit"
            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#CDFA48] px-5 text-sm font-bold text-[#090909]"
          >
            <Plus className="h-4 w-4" /> Criar
          </button>
        </form>
      </section>
      {options&&<section className="space-y-4 rounded-2xl bg-neutral-900 p-5 text-sm">
        <h2>Vincular serviço e programar mensalidades</h2>
        <form className="grid gap-3 sm:grid-cols-2" onSubmit={e=>{
          e.preventDefault();const d=new FormData(e.currentTarget);
          void save("contracts","POST",{planId:d.get("planId"),studentUserId:d.get("student"),invoiceCount:Number(d.get("count")),renewalReminderDays:d.get("renewal")?Number(d.get("renewal")):undefined,startsOn:d.get("start"),dueDayOfMonth:Number(d.get("day")),notes:d.get("notes"),reminderDays:String(d.get("days")).split(",").filter(x=>x.trim()).map(Number)});
        }}>
          <select name="planId" required aria-label="Plano"><option value="">Selecione o serviço</option>{options.plans.map(p=><option key={p.id} value={p.id}>{p.name} · {brl(p.amountCents)}</option>)}</select>
          <select name="student" required aria-label="Aluno"><option value="">Selecione o aluno ou paciente</option>{options.students.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>
          <label>Início <input name="start" type="date" required/></label><label>Dia de vencimento <input name="day" type="number" min="1" max="28" required/></label>
          <label>Cobranças programadas (1 para avulso) <input type="number" name="count" required min="1" max="24" defaultValue="1"/></label>
          <label>Aviso antes da renovação, em dias <input type="number" name="renewal" min="0" max="30" placeholder="Opcional"/></label>
          <label>Lembretes em dias relativos ao vencimento (antes, no dia, depois)<input name="days" defaultValue="-3,0,3" className="w-full"/></label>
          <input name="notes" placeholder="Observações do contrato"/>
          <button className="rounded-lg bg-[#CDFA48] p-3 text-black">Vincular e gerar cobrança</button>
        </form>
        {options.contact&&<form className="flex flex-wrap items-center gap-3 border-t border-white/10 pt-4" onSubmit={e=>{
          e.preventDefault();const d=new FormData(e.currentTarget);
          void save("plans","PATCH",{whatsappEnabled:d.has("enabled"),whatsappNumber:String(d.get("phone")).replace(/\D/g,"")||null});
        }}>
          <label><input type="checkbox" name="enabled" defaultChecked={options.contact.whatsappEnabled}/> Autorizar WhatsApp dos alunos</label>
          <input name="phone" type="tel" defaultValue={options.contact.whatsappNumber??""} placeholder="Número com DDD"/>
          <button className="text-[#CDFA48]">Salvar contato</button>
        </form>}
      </section>}
      <section className="space-y-3 rounded-2xl bg-neutral-900 p-5">
        <input placeholder="Buscar aluno" value={filter} onChange={e=>setFilter(e.target.value)}/> <input aria-label="Mês de vencimento" type="month" value={month} onChange={e=>setMonth(e.target.value)}/>
        {summary&&<p className="text-sm">Pendentes no total · {summary.pendingCount} · Confirmado por integração · {brl(summary.receivedExternalCents)}</p>}
        <h2 className="font-semibold">Mensalidades ({visible.length})</h2>
        {visible.length === 0 ? (
          <p className="text-xs text-[#A1A1AA]">Nenhuma mensalidade vinculada ainda.</p>
        ) : (
          visible.map((i) => (
            <div key={i.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#242424] p-3 text-xs">
              <div>
                <div className="font-semibold text-[#F5F5F5]">
                  {i.contract.student.name} — {i.contract.plan.name}
                </div>
                <div className="text-[#A1A1AA]">
                  {brl(i.amountCents)} • Vence {i.dueDate.slice(0, 10)} • {i.status} · Recebido {brl(i.paidAmountCents)} ({i.paymentSource})
                </div>
              </div>
              {i.receiptProofUrl?.startsWith("https://")&&<a className="underline" rel="noreferrer" target="_blank" href={i.receiptProofUrl}>Conferir comprovante externo</a>}
              {!["CANCELLED","PAID"].includes(i.status)&&<form className="flex flex-wrap gap-2" onSubmit={e=>{
                e.preventDefault();const d=new FormData(e.currentTarget);
                const status=d.get("status");
                if(!confirm("Confirmar alteração desta mensalidade?"))return;
                void save("invoices","PATCH",{invoiceId:i.id,status,notifyStudent:d.has("notify"),paymentSource:"MANUAL",notes:d.get("notes"),paidAmountCents:status==="PARTIALLY_PAID"?Math.round(Number(d.get("amount"))*100):undefined});
              }}>
                <select name="status" aria-label="Estado"><option value="PAID">Pago integralmente</option><option value="PARTIALLY_PAID">Parcial</option><option value="PENDING">Pendente</option><option value="CANCELLED">Cancelar</option></select>
                <input name="amount" type="number" min="0" step="0.01" placeholder="Total parcial (R$)"/>
                <input name="notes" defaultValue={i.notes??""} placeholder="Observações"/>
                <label><input type="checkbox" defaultChecked name="notify"/> Avisar ao quitar</label>
                <button className="rounded-lg bg-[#CDFA48] p-2 text-black">Registrar</button>
              </form>}
            </div>
          ))
        )}
      </section>
    </fieldset></Shell>
  );
}
