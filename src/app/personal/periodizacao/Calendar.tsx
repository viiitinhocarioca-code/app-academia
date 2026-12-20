"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {CalendarRange, Send } from "lucide-react";

interface PeriodPlan {
  id: string;
  name: string;
  goal: string | null;
  startsAt: string;
  endsAt: string;
  studentId: string;
  notes: string | null;
  student: { user: { name: string } };
  blocks: Array<{ id: string; daysOfWeek: number[]; workoutPlanId:string|null; goal:string|null; notes:string|null; title: string; phaseType: string; startsAt: string; endsAt: string }>;
}

type Student={id:string;name:string;plans:{id:string;name:string;status:string;scheduledPublishAt:string|null;approvedForScheduledPublish:boolean}[]};
const blank=()=>({title:"",phaseType:"ADAPTATION",startsAt:"",endsAt:"",goal:"",notes:"",daysOfWeek:[] as number[],workoutPlanId:""});
export default function Calendar({students}:{students:Student[]}) {
  const [studentId,select]=useState(students[0]?.id??"");
  const [blocks,setBlocks]=useState([blank()]);
  const [editing,setEditing]=useState<PeriodPlan>();
  function fill(p?:PeriodPlan){
    setEditing(p);
    if(p)select(p.studentId);
    setBlocks(p?.blocks.length ? p.blocks.map(b=>({
      title:b.title,phaseType:b.phaseType,startsAt:b.startsAt.slice(0,10),endsAt:b.endsAt.slice(0,10),
      daysOfWeek:b.daysOfWeek,workoutPlanId:b.workoutPlanId??"",goal:b.goal??"",notes:b.notes??""
    })):[blank()]);
    document.getElementById("cycle")?.scrollIntoView();
  }
  const [busy,setBusy]=useState(false);
  const router=useRouter();
  const workouts=students.find(s=>s.id===studentId)?.plans??[];
  function change(i:number,values:Partial<ReturnType<typeof blank>>){
    setBlocks(blocks.map((b,j)=>i===j?{...b,...values}:b));
  }
  async function save(method:string,body:unknown){
    setBusy(true);
    try{
      const res=await fetch("/api/periodization",{method,body:JSON.stringify(body),headers:{"Content-Type":"application/json"}});
      if(!res.ok)throw Error((await res.json()).error);
      setMsg(method==="PATCH"?"Agendamento atualizado.":"Planejamento salvo na rotina.");
      if(method==="POST")fill();
      await loadPlans();
      router.refresh();
    }catch(e){setMsg(e instanceof Error?e.message:"Falha de conexão.")}
    finally{setBusy(false)}
  }
  const [plans, setPlans] = useState<PeriodPlan[]>([]);
  const [msg, setMsg] = useState<string | null>(null);

  async function loadPlans() {
    const res = await fetch("/api/periodization");
    if (res.ok) {
      const d = await res.json();
      setPlans(d.plans ?? []);
    }
  }

  useEffect(() => {
    loadPlans();
  }, []);

  async function publishDue() {
    const res = await fetch("/api/periodization/publish-due", { method: "POST" });
    if (res.ok) {
      const d = await res.json();
      setMsg(`${d.count} ficha(s) previamente aprovada(s) publicada(s).`);
      loadPlans();
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 text-[#F5F5F5]">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Periodização & Publicação Programada</h1>
          <p className="text-sm text-[#A1A1AA]">
            Blocos sincronizados automaticamente com a aba Minha Rotina dos alunos.
          </p>
        </div>
        <button
          type="button"
          onClick={publishDue}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#CDFA48] px-4 text-xs font-bold text-[#090909]"
        >
          <Send className="h-4 w-4" /> Publicar fichas vencidas aprovadas
        </button>
      </header>

      {msg && (
        <div className="rounded-xl border border-[#CDFA48]/40 bg-[#CDFA48]/10 px-4 py-3 text-xs text-[#CDFA48]">
          {msg}
        </div>
      )}

      <fieldset disabled={busy} className="space-y-3 text-sm [&_input]:p-2 [&_input]:rounded-lg [&_input]:bg-neutral-800 [&_select]:bg-neutral-800 [&_select]:p-2 [&_button]:p-2 [&_button]:text-[#CDFA48]">
        <label>Aluno <select value={studentId} onChange={e=>{select(e.target.value);fill()}}>
          {students.map(s=><option value={s.id} key={s.id}>{s.name}</option>)}
        </select></label>
        {!studentId?<p>Vincule um aluno ativo primeiro.</p>:<>
        {editing&&<p className="text-amber-200">As alterações valem a partir de amanhã no fuso do aluno. A versão anterior será arquivada. <button type="button" onClick={()=>fill()}>Cancelar revisão</button></p>}
        <form id="cycle" key={editing?.id??studentId} className="space-y-3" onSubmit={e=>{
          e.preventDefault();
          const values=Object.fromEntries(new FormData(e.currentTarget));
          void save("POST",{...values,replacesId:editing?.id,notes:editing?.notes,studentId,blocks:blocks.map(b=>({...b,workoutPlanId:b.workoutPlanId||null}))});
        }}>
          <div className="flex flex-wrap gap-2">
            <input name="name" defaultValue={editing?.name} placeholder="Nome do ciclo" minLength={2} required/>
            <input name="goal" defaultValue={editing?.goal??""} placeholder="Meta do ciclo"/>
            <label>Início <input name="startsAt" defaultValue={editing?.startsAt.slice(0,10)} type="date" required/></label>
            <label>Fim <input name="endsAt" defaultValue={editing?.endsAt.slice(0,10)} type="date" required/></label>
          </div>
          {blocks.map((b,i)=><div key={i} className="flex flex-wrap gap-2 rounded-xl bg-neutral-900 p-3" draggable
            onDragStart={e=>e.dataTransfer.setData("text/plain",String(i))}
            onDragOver={e=>e.preventDefault()} onDrop={e=>{
              e.preventDefault();
              const from=Number(e.dataTransfer.getData("text/plain"));
              if(!blocks[from])return;
              const copy=[...blocks]; copy.splice(i,0,...copy.splice(from,1));setBlocks(copy);
            }}>
            <strong>Bloco {i+1}</strong>
            <input placeholder="Título" required minLength={2} value={b.title} onChange={e=>change(i,{title:e.target.value})}/>
            <select aria-label="Fase" value={b.phaseType} onChange={e=>change(i,{phaseType:e.target.value})}>
              {Object.entries({ADAPTATION:"Adaptação",DEVELOPMENT:"Desenvolvimento",RECOVERY:"Recuperação",ASSESSMENT:"Avaliação",CUSTOM:"Personalizada"}).map(([k,v])=><option key={k} value={k}>{v}</option>)}
            </select>
            <select aria-label="Ficha" value={b.workoutPlanId} onChange={e=>change(i,{workoutPlanId:e.target.value})}>
              <option value="">Sem ficha vinculada</option>{workouts.map(p=><option key={p.id} value={p.id}>{p.name} · {p.status}</option>)}
            </select>
            <label>De <input type="date" required value={b.startsAt} onChange={e=>change(i,{startsAt:e.target.value})}/></label>
            <label>Até <input type="date" required value={b.endsAt} onChange={e=>change(i,{endsAt:e.target.value})}/></label>
            <input placeholder="Meta" value={b.goal} onChange={e=>change(i,{goal:e.target.value})}/>
            <input placeholder="Orientação ao aluno" value={b.notes} onChange={e=>change(i,{notes:e.target.value})}/>
            <div className="flex flex-wrap gap-2 w-full">Repetir
              {["Dom","Seg","Ter","Qua","Qui","Sex","Sáb"].map((name,j)=><label key={j}>
                <input type="checkbox" checked={b.daysOfWeek.includes(j)} onChange={e=>change(i,{daysOfWeek:e.target.checked?[...b.daysOfWeek,j]:b.daysOfWeek.filter(d=>d!==j)})}/> {name}
              </label>)}
              {!b.daysOfWeek.length&&"Somente no início"}
            </div>
            {i>0&&<button type="button" onClick={()=>{const copy=[...blocks];copy.splice(i-1,0,...copy.splice(i,1));setBlocks(copy)}}>Subir</button>}
            <button type="button" onClick={()=>setBlocks([...blocks,{...b,startsAt:"",endsAt:""}])}>Copiar período</button>
            {blocks.length>1&&<button type="button" onClick={()=>setBlocks(blocks.filter((_,j)=>j!==i))}>Remover</button>}
          </div>)}
          <button type="button" onClick={()=>setBlocks([...blocks,blank()])}>Adicionar bloco</button>
          <button>Salvar ciclo</button>
        </form>
        {workouts.filter(p=>p.status==="DRAFT").map(p=><form key={p.id} className="flex flex-wrap gap-2 items-center" onSubmit={e=>{
          e.preventDefault();const f=new FormData(e.currentTarget);
          void save("PATCH",{planId:p.id,scheduledPublishAt:new Date(String(f.get("when"))).toISOString(),approvedForScheduledPublish:f.has("approve")});
        }}>
          <Link href={"/personal/fichas/"+p.id+"/editar"} className="underline">Revisar {p.name}</Link>
          {p.scheduledPublishAt&&<span>{p.approvedForScheduledPublish?"Aprovada":"Suspensa"} · {new Date(p.scheduledPublishAt).toLocaleString("pt-BR")}</span>}
          <input type="datetime-local" aria-label="Data de liberação" name="when" required/>
          <label><input name="approve" type="checkbox"/> Aprovo a publicação</label>
          <button>Atualizar agendamento</button>
        </form>)}
        </>}
      </fieldset>

      {plans.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-[#171717] p-8 text-center text-sm text-[#A1A1AA]">
          <CalendarRange className="mx-auto mb-3 h-8 w-8 text-[#CDFA48]" />
          Nenhuma periodização criada ainda.
        </div>
      ) : (
        <div className="space-y-4">
          {plans.map((p) => (
            <div key={p.id} className="rounded-2xl border border-white/10 bg-[#171717] p-5 space-y-3">
              <div>
                <h2 className="font-semibold">{p.name}</h2>
                <button className="text-sm text-[#CDFA48] py-2" disabled={busy} onClick={()=>fill(p)}>Revisar atividades futuras</button>
                <p className="text-xs text-[#A1A1AA]">
                  Aluno: {p.student.user.name} • {p.startsAt.slice(0, 10)} → {p.endsAt.slice(0, 10)}
                </p>
              </div>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {p.blocks.map((b) => (
                  <div key={b.id} className="rounded-xl bg-[#242424] p-3 text-xs">
                    <div className="font-semibold text-[#CDFA48]">{b.phaseType}</div>
                    <div className="mt-1 font-medium">{b.title}</div>
                    <div className="text-[#A1A1AA]">
                      {b.startsAt.slice(0, 10)} → {b.endsAt.slice(0, 10)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}