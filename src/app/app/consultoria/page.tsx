"use client";
import {useEffect,useState} from "react";
import { StudentShell } from "@/components/layout/StudentShell";
type Invoice={id:string;amountCents:number;paidAmountCents:number;status:string;dueDate:string;contract:{plan:{name:string;paymentUrl:string|null;pixKey:string|null}}};
export default function Consultoria(){
  const [rows,setRows]=useState<Invoice[]>([]);
  const [msg,setMsg]=useState("Carregando…");
  useEffect(()=>{fetch("/api/consulting/invoices").then(r=>r.json()).then(d=>{
    setRows(d.invoices??[]);setMsg(d.error??(d.invoices?.length?"":"Nenhuma mensalidade vinculada."));
  }).catch(()=>setMsg("Confira a conexão."))},[]);
  return <StudentShell><main className="space-y-4 p-5 pb-32">
    <h1 className="text-xl font-semibold">Minha consultoria</h1>
    <p role="status">{msg}</p>
    {rows.map(i=><article key={i.id} className="space-y-3 rounded-2xl bg-neutral-900 p-4 text-sm">
      <h2>{i.contract.plan.name} · {i.dueDate.slice(0,10).split("-").reverse().join("/")}</h2>
      {["CANCELLED","PAID"].includes(i.status)?(i.status==="PAID"?"Pago":"Cancelado"):<>
        <p>Saldo {((i.amountCents-i.paidAmountCents)/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}</p>
        {i.contract.plan.pixKey&&<p className="break-all">Pix · {i.contract.plan.pixKey}</p>}
        {i.contract.plan.paymentUrl?.startsWith("https://")&&<a target="_blank" rel="noreferrer" className="text-[#CDFA48]" href={i.contract.plan.paymentUrl}>Abrir pagamento externo</a>}
        <form onSubmit={async e=>{
          e.preventDefault();
          const proofUrl=new FormData(e.currentTarget).get("proof");
          try{const res=await fetch("/api/consulting/invoices",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({invoiceId:i.id,proofUrl})});
          setMsg(res.ok?"Comprovante enviado para conferência.":(await res.json()).error)}catch{setMsg("Confira a conexão.")}
        }}>
          <label>Link privado do comprovante<input type="url" required name="proof" placeholder="https://" className="my-2 w-full rounded-lg bg-neutral-800 p-3"/></label>
          <button className="text-[#CDFA48]">Enviar ao profissional</button>
        </form>
      </>}
    </article>)}
  </main></StudentShell>
}
