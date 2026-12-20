"use client";

import { use, useEffect, useState, useRef } from "react";
import { CalendarDays, ClipboardList, Shield, Users } from "lucide-react";

interface ClinicDashboardData {
  myRole: string;
  privacyNotice: string;
  kpis: {
    activeProfessionals: number;
    activePatients: number;
    scheduledAppointments: number;
    completedLast30Days: number;
    noShowLast30Days: number;
    noShowRatePct: number;
    pendingFollowUpTasks: number;
  };
}

interface PatientRow {
  id: string;
  status: string;
  student: { id: string; user: { id: string; name: string; email: string } };
}

interface ApptRow {
  id: string;
  appointmentType: string;
  startsAt: string;
  endsAt: string;
  status: string;
  student: { user: { name: string } };
  professional: { name: string };
}

type Org={name:string;businessDocument:string|null;servicesOffered:string[];openingHoursJson?:{resumo?:string};units:{name:string;id:string}[];members:{role:string;user:{name:string;id:string}}[]};
type View={
  allowedCategories:string[];
  notes:{id:string;body:string;visibility:string;author:{name:string};editable:boolean;updatedAt:string}[];
  multidisciplinaryPlans:{id:string;title:string;sharedObjective:string;tasks:{
    id:string;title:string;status:string;assignee?:{name:string};dueDate?:string;editable:boolean;createdAt:string;
    history:{id:string;at:string;author?:string;status:string}[]
  }[]}[];
  shareGrants:{id:string;purpose:string;grantee:{name:string}}[];
};
const taskLabels:Record<string,string>={PENDING:"Pendente",IN_PROGRESS:"Em andamento",COMPLETED:"Concluída",CANCELLED:"Cancelada"};
type EventRow={id:string;at:string;title:string;source:string;visibility:string};
const statuses:Record<string,string>={SCHEDULED:"Agendado",CONFIRMED:"Confirmado",COMPLETED:"Concluído",NO_SHOW:"Ausência",CANCELLED:"Cancelado"};
const dateInput=(d:Date)=>new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,10);

export default function ClinicHubPage({
  params,
}: {
  params: Promise<{ orgId: string }>;
}) {
  const { orgId } = use(params);
  const [tab, setTab] = useState<"dashboard" | "patients" | "calendar">("dashboard");
  const [dash, setDash] = useState<ClinicDashboardData | null>(null);
  const [patients, setPatients] = useState<PatientRow[]>([]);
  const [appointments, setAppointments] = useState<ApptRow[]>([]);
  const [err, setErr] = useState<string | null>(null);

  const [org,setOrg]=useState<Org>();
  const [refresh,reload]=useState(0);
  const [pending,setPending]=useState(false);
  const [day,setDay]=useState(()=>dateInput(new Date()));
  const [range,setRange]=useState("week");
  const [pro,setPro]=useState("");
  const booking = useRef<HTMLFormElement>(null);
  const [unit,setUnit]=useState("");
  const [selected,select]=useState("");
  const [view,setView]=useState<View>();
  const [events,setEvents]=useState<EventRow[]>([]);
  const root="/api/clinic/"+orgId+"/";
  const orgUrl="/api/organizations/"+orgId+"/";
  const managers=["MANAGER","OWNER"].includes(dash?.myRole??"");
  const professionals=org?.members.filter(m=>["TRAINER","NUTRITIONIST"].includes(m.role)).map(m=><option key={m.user.id} value={m.user.id}>{m.user.name} · {m.role}</option>);
  const units=org?.units.map(u=><option key={u.id} value={u.id}>{u.name}</option>);
  async function mutate(path:string,data:object,method="POST",base=root){
    setPending(true);setErr(null);
    try{
      const r=await fetch(base+path,{method,headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});
      if(!r.ok)throw new Error((await r.json()).error);
      setView(undefined);reload(x=>x+1);
    }catch(e){setErr(e instanceof Error?e.message:"Falha ao salvar.")}
    finally{setPending(false)}
  }
  useEffect(()=>{
    if(!selected)return;
    let active=true;
    const url=root+"patients/"+selected;
    Promise.all([fetch(url).then(r=>r.json()),fetch(url+"/timeline").then(r=>r.json())]).then(([data,t])=>{
      if(!active)return;
      if(data.error||t.error)setErr(data.error||t.error);
      else{setView(data);setEvents(t.timeline)}
    }).catch(()=>{if(active)setErr("Falha ao abrir prontuário.")});
    return ()=>{active=false};
  },[selected,refresh,root]);
  useEffect(() => {
    let active=true;
    const from=new Date(day+"T00:00:00");
    if(range==="month")from.setDate(1);
    if(range==="week")from.setDate(from.getDate()-(from.getDay()+6)%7);
    const to=new Date(from);
    if(range==="month")to.setMonth(to.getMonth()+1);
    else to.setDate(to.getDate()+(range==="week"?7:1));
    const query=new URLSearchParams({unitId:unit,professionalUserId:pro,from:from.toISOString(),to:new Date(+to-1).toISOString()});
    Promise.all([
      fetch(`/api/clinic/${orgId}/dashboard`).then((r) => r.json()),
      fetch(`/api/clinic/${orgId}/patients`).then((r) => r.json()),
      fetch(`/api/clinic/${orgId}/appointments?${query}`).then((r) => r.json()),
      fetch("/api/organizations/"+orgId).then(r=>r.json()),
    ])
      .then(([d, p, a,o]) => {
        if(!active)return;
        setOrg(o.organization);if(a.error||p.error||o.error)setErr(a.error||p.error||o.error);
        if (d.error) setErr(d.error);
        else setDash(d);
        setPatients(p.patients ?? []);
        setAppointments(a.appointments ?? []);
      })
      .catch(() => setErr("Erro ao carregar painel da clínica."));
    return ()=>{active=false};
  }, [orgId,refresh,day,range,unit,pro]);

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 [&_form]:flex [&_form]:flex-wrap [&_form]:gap-2 [&_input]:min-w-0 [&_input]:max-w-full [&_input]:rounded-lg [&_input]:bg-neutral-800 [&_input]:p-3 [&_select]:max-w-full [&_select]:rounded-lg [&_select]:bg-neutral-800 [&_select]:p-3 [&_section_button]:rounded-lg [&_section_button]:bg-[#CDFA48] [&_section_button]:px-3 [&_section_button]:py-2 [&_section_button]:text-black [&_summary]:cursor-pointer [&_summary]:py-3 [&_summary]:text-[#CDFA48] text-[#F5F5F5]">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{org?.name??"Clínica Multidisciplinar"}</h1>
          <p className="text-xs text-[#A1A1AA]">
            Seu papel nesta unidade: <strong className="text-[#CDFA48]">{dash?.myRole ?? "—"}</strong>
          </p>
        </div>
        <div className="flex gap-2">
          {[
            { k: "dashboard", label: "Dashboard", Icon: ClipboardList },
            { k: "patients", label: "Pacientes", Icon: Users },
            { k: "calendar", label: "Agenda", Icon: CalendarDays },
          ].map((item) => (
            <button
              key={item.k}
              type="button"
              onClick={() => {select("");setView(undefined);setErr(null);setTab(item.k as typeof tab)}}
              className={`flex min-h-[40px] items-center gap-2 rounded-xl px-4 text-xs font-semibold ${
                tab === item.k ? "bg-[#CDFA48] text-[#090909]" : "bg-[#171717] text-[#F5F5F5]"
              }`}
            >
              <item.Icon className="h-4 w-4" />
              {item.label}
            </button>
          ))}
        </div>
      </header>

      {pending&&<p role="status">Salvando…</p>}
      {tab==="dashboard"&&managers&&org&&<section className="rounded-xl bg-[#171717] p-4 text-sm">
        <details><summary>Cadastro institucional</summary>
        <form action={f=>mutate("dashboard",{clinicType:f.get("type"),businessDocument:f.get("document"),servicesOffered:String(f.get("services")).split(","),openingHoursJson:{...org.openingHoursJson,resumo:f.get("hours")}},"PATCH")}>
          <select name="type" aria-label="Tipo"><option value="CLINIC">Clínica</option><option value="GYM">Academia</option><option value="STUDIO">Estúdio</option><option value="NUTRITION_CENTER">Nutrição</option><option value="HYBRID">Integrada</option></select>
          <input name="document" defaultValue={org.businessDocument??""} placeholder="Documento comercial"/>
          <input name="services" defaultValue={org.servicesOffered.join(", ")} placeholder="Serviços separados por vírgula"/>
          <input name="hours" defaultValue={org.openingHoursJson?.resumo} placeholder="Horários"/>
          <button disabled={pending}>Salvar cadastro</button>
        </form></details>
        <details><summary>Unidades e equipe</summary>
        <form action={f=>mutate("units",Object.fromEntries(f),"POST",orgUrl)}>
          <input required name="name" placeholder="Nome da unidade"/><input name="address" placeholder="Endereço"/><input name="phone" placeholder="Telefone"/>
          <button disabled={pending}>Criar unidade</button>
        </form>
        <form className="my-4" action={f=>mutate("members",{...Object.fromEntries(f),unitId:f.get("unitId")||null},"POST",orgUrl)}>
          <input required type="email" name="email" placeholder="E-mail cadastrado"/>
          <select name="role" aria-label="Papel"><option value="RECEPTIONIST">Recepção</option><option value="TRAINER">Personal</option><option value="NUTRITIONIST">Nutricionista</option><option value="MANAGER">Gestor</option></select>
          <select name="unitId" aria-label="Unidade"><option value="">Sem unidade</option>{units}</select>
          <button disabled={pending}>Vincular ou atualizar</button>
        </form>
        {org.members.map(m=><p key={m.user.id} className="my-2">{m.user.name} · {m.role} {m.role!=="OWNER"&&<button disabled={pending} onClick={()=>{if(confirm("Desligar "+m.user.name+" e revogar acessos?"))void mutate("members",{userId:m.user.id},"DELETE",orgUrl)}}>Desligar</button>}</p>)}
        </details>
      </section>}
      {err && <div className="rounded-xl bg-red-500/10 p-4 text-sm text-red-400">{err}</div>}

      {dash?.privacyNotice && (
        <div className="flex items-start gap-2 rounded-xl border border-white/10 bg-[#171717] p-3 text-xs text-[#A1A1AA]">
          <Shield className="mt-0.5 h-4 w-4 shrink-0 text-[#CDFA48]" />
          <span>{dash.privacyNotice}</span>
        </div>
      )}

      {tab === "dashboard" && dash && (
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: "Profissionais ativos", val: dash.kpis.activeProfessionals },
            { label: "Pacientes ativos", val: dash.kpis.activePatients },
            { label: "Consultas futuras", val: dash.kpis.scheduledAppointments },
            { label: "Taxa de ausência (30d)", val: `${dash.kpis.noShowRatePct}%` },
            { label: "Atendimentos concluídos", val: dash.kpis.completedLast30Days },
            { label: "Ausências (30d)", val: dash.kpis.noShowLast30Days },
            { label: "Tarefas pendentes", val: dash.kpis.pendingFollowUpTasks },
          ].map((kpi) => (
            <div key={kpi.label} className="rounded-2xl border border-white/10 bg-[#171717] p-5">
              <div className="text-xs text-[#A1A1AA]">{kpi.label}</div>
              <div className="mt-2 text-2xl font-bold text-[#CDFA48]">{kpi.val}</div>
            </div>
          ))}
        </section>
      )}

      {tab === "patients" && (
        <section className="rounded-2xl border border-white/10 bg-[#171717] p-5 space-y-3">
          <h2 className="font-semibold">Pacientes cadastrados ({patients.length})</h2>
          <form action={f=>mutate("patients",Object.fromEntries(f))}><input name="studentId" required placeholder="ID do aluno cadastrado"/><button disabled={pending}>Vincular paciente</button></form>
          {patients.length === 0 ? (
            <p className="text-xs text-[#A1A1AA]">Nenhum paciente vinculado à clínica ainda.</p>
          ) : (
            patients.map((p) => (
              <div key={p.id} className="flex items-center justify-between rounded-xl bg-[#242424] p-3 text-sm">
                <div>
                  <div className="font-semibold">{p.student.user.name}</div>
                  <div className="text-xs text-[#A1A1AA]">{p.student.user.email}</div>
                </div>
                {dash&&dash.myRole!=="RECEPTIONIST"&&<button onClick={()=>{setView(undefined);setErr(null);select(selected===p.student.id?"":p.student.id)}}>{selected===p.student.id?"Fechar":"Acompanhar"}</button>}
              </div>
            ))
          )}
          {view&&selected&&<article className="space-y-3 text-sm">
            <h3 className="text-lg font-semibold">{patients.find(p=>p.student.id===selected)?.student.user.name}</h3>
            <p>Permissões clínicas · {view.allowedCategories.join(", ")||"Apenas anotações autorizadas"}</p>
            <details open><summary>Linha do tempo ({events.length})</summary>
              {events.map(e=><p key={e.id} className="border-b border-white/10 py-2">{new Date(e.at).toLocaleString("pt-BR")} · {e.title}<small className="block text-neutral-400">{e.source} · {e.visibility}</small></p>)}
            </details>
            <details><summary>Anotações ({view.notes.length})</summary>
              {view.notes.map(n=><article key={n.id+n.updatedAt} className="my-3 break-words">
                <p>{n.author.name} · {n.visibility} — {n.body}</p>
                {n.editable&&<details><summary>Editar texto</summary>
                  <form action={f=>mutate("notes",{noteId:n.id,updatedAt:n.updatedAt,body:f.get("body")},"PATCH")}>
                    <textarea required aria-label="Texto da anotação" name="body" minLength={2} maxLength={3000} className="w-full rounded-lg bg-neutral-800 p-3" defaultValue={n.body}/>
                    <button disabled={pending}>Salvar sem mudar destinatários</button>
                  </form>
                </details>}
              </article>)}
              <form action={f=>mutate("notes",{studentId:selected,body:f.get("body"),category:"CLINICAL",visibility:f.get("visibility"),purpose:f.get("purpose"),recipientUserIds:f.get("recipient")?[f.get("recipient")]:[]})}>
                <input name="body" required minLength={2} placeholder="Anotação"/>
                <select name="visibility" aria-label="Visibilidade"><option value="PRIVATE">Privada</option><option value="SELECTED_PROFESSIONALS">Profissional selecionado</option><option value="PATIENT">Paciente</option></select>
                <select name="recipient" aria-label="Destinatário"><option value="">Sem profissional adicional</option>{professionals}</select>
                <input name="purpose" placeholder="Finalidade da partilha"/>
                <button disabled={pending}>Registrar</button>
              </form>
            </details>
            <details><summary>Plano de acompanhamento</summary>
              {view.multidisciplinaryPlans.map(p=><div key={p.id}><strong>{p.title}</strong> · {p.sharedObjective}
                {p.tasks.map(t=><article key={t.id} className="my-3 rounded-lg border border-white/10 p-3">
                  <p>{t.title} · {t.assignee?.name??"Autor do plano"} · {taskLabels[t.status]}</p>
                  {t.dueDate&&<p>Prazo {new Date(t.dueDate).toLocaleDateString("pt-BR",{timeZone:"UTC"})}</p>}
                  {t.editable&&<form key={t.status} className="mt-2" action={f=>mutate("plans",{taskId:t.id,status:f.get("status")},"PATCH")}>
                    <select name="status" aria-label="Situação da tarefa" defaultValue={t.status}>{Object.entries(taskLabels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
                    <button disabled={pending}>Atualizar tarefa</button>
                  </form>}
                  <details><summary>Histórico</summary>
                    {t.history.map(h=><p key={h.id}>{new Date(h.at).toLocaleString("pt-BR")} · {h.author} · {taskLabels[h.status]}</p>)}
                    <p>{new Date(t.createdAt).toLocaleString("pt-BR")} · Tarefa criada</p>
                  </details>
                </article>)}
              </div>)}
              <form className="mt-3" action={f=>mutate("plans",{studentId:selected,title:f.get("title"),sharedObjective:f.get("objective"),tasks:[{title:f.get("task"),domain:f.get("domain"),assigneeUserId:f.get("assignee")||null,dueDate:f.get("dueDate")||null}]})}>
                <input name="title" required minLength={3} placeholder="Nome do plano"/><input name="objective" required minLength={5} placeholder="Objetivo comum"/><input name="task" required placeholder="Tarefa"/>
                <select name="domain" aria-label="Área"><option value="GENERAL">Geral</option><option value="TRAINING">Treino</option><option value="RUNNING">Corrida</option><option value="NUTRITION">Nutrição</option></select>
                <select name="assignee" aria-label="Responsável"><option value="">Eu</option>{professionals}</select>
                <input type="date" name="dueDate" aria-label="Prazo"/><button disabled={pending}>Criar plano</button>
              </form>
            </details>
            <details><summary>Autorizações concedidas</summary>
              {view.shareGrants.map(g=><p key={g.id}>{g.grantee.name} · {g.purpose} <button disabled={pending} onClick={()=>void mutate("shares",{grantId:g.id},"DELETE")}>Revogar</button></p>)}
              {["TRAINER","NUTRITIONIST"].includes(dash?.myRole??"")&&<form action={f=>mutate("shares",{studentId:selected,granteeUserId:f.get("recipient"),categories:[f.get("category")],purpose:f.get("purpose")})}>
                <select name="recipient" required aria-label="Destinatário">{professionals}</select>
                <select name="category" required aria-label="Categoria">{view.allowedCategories.map(c=><option key={c}>{c}</option>)}</select>
                <input name="purpose" required minLength={5} placeholder="Finalidade"/><button disabled={pending}>Autorizar acesso</button>
              </form>}
            </details>
          </article>}
        </section>
      )}

      {tab === "calendar" && (
        <section className="rounded-2xl border border-white/10 bg-[#171717] p-5 space-y-3">
          <h2 className="font-semibold">Agenda Compartilhada ({appointments.length})</h2>
          <div className="flex flex-wrap gap-2 text-sm">
            <input type="date" aria-label="Data de referência" value={day} onChange={e=>setDay(e.target.value||dateInput(new Date()))}/>
            <select aria-label="Período" value={range} onChange={e=>setRange(e.target.value)}><option value="day">Dia</option><option value="week">Semana</option><option value="month">Mês</option></select>
            <select aria-label="Profissional" value={pro} onChange={e=>setPro(e.target.value)}><option value="">Todos os profissionais</option>{professionals}</select>
            <select aria-label="Unidade" value={unit} onChange={e=>setUnit(e.target.value)}><option value="">Todas as unidades</option>{units}</select>
          </div>
          {pro?<Availability key={pro+day+refresh} api={root+"availability"} pro={pro} day={day} pick={slot=>{
            const form=booking.current;
            if(!form)return;
            form.parentElement?.setAttribute("open","");
            const values={professionalUserId:pro,unitId:unit,startsAt:localTime(slot.startsAt),endsAt:localTime(slot.endsAt)};
            for(const [name,value] of Object.entries(values)){
              const el=form.elements.namedItem(name);
              if(el instanceof HTMLInputElement || el instanceof HTMLSelectElement)el.value=value;
            }
            form.querySelector("select")?.focus();
          }}/>:<p className="text-xs text-neutral-400">Filtre um profissional para consultar horários livres.</p>}
          <details className="text-sm"><summary>Novo agendamento</summary>
            <form ref={booking} action={f=>{const d=interval(f);setDay(String(f.get("startsAt")).slice(0,10));return mutate("appointments",{...Object.fromEntries(f),unitId:f.get("unitId")||null,...d})}}>
              <select required name="studentId" aria-label="Paciente"><option value="">Escolha o paciente</option>{patients.map(p=><option key={p.id} value={p.student.id}>{p.student.user.name}</option>)}</select>
              <select required name="professionalUserId" aria-label="Profissional"><option value="">Escolha o profissional</option>{professionals}</select>
              <select name="unitId" aria-label="Unidade"><option value="">Sem unidade</option>{units}</select>
              <select name="appointmentType" aria-label="Tipo de atendimento"><option value="CONSULTATION">Consulta</option><option value="ASSESSMENT">Avaliação</option><option value="PERSONAL_SESSION">Sessão presencial</option><option value="FOLLOW_UP">Retorno</option></select>
              <Times/><button disabled={pending}>Agendar</button>
            </form>
          </details>
          {appointments.length === 0 ? (
            <p className="text-xs text-[#A1A1AA]">Nenhum agendamento registrado.</p>
          ) : (
            appointments.map((a) => (
              <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#242424] p-3 text-xs">
                <div>
                  <div className="font-semibold text-[#F5F5F5]">
                    {a.student.user.name} — {a.appointmentType}
                  </div>
                  <div className="text-[#A1A1AA]">
                    Prof.: {a.professional.name} • {new Date(a.startsAt).toLocaleString("pt-BR")}
                  </div>
                </div>
                <span className="rounded-lg bg-[#CDFA48]/15 px-2.5 py-1 font-semibold text-[#CDFA48]">
                  {statuses[a.status]??a.status}
                </span>
                {["SCHEDULED","CONFIRMED"].includes(a.status)&&<details className="w-full">
                  <summary>Gerenciar atendimento</summary>
                  <div className="flex flex-wrap gap-2">{Object.entries({CONFIRMED:"Confirmar",COMPLETED:"Compareceu",NO_SHOW:"Faltou",CANCELLED:"Cancelar"}).map(([status,label])=><button key={status} disabled={pending} onClick={()=>{if(confirm(label+" · "+a.student.user.name+"?"))void mutate("appointments",{appointmentId:a.id,status},"PATCH")}}>{label}</button>)}</div>
                  <form className="mt-3" action={f=>mutate("appointments",{appointmentId:a.id,status:"RESCHEDULED",...interval(f)},"PATCH")}><Times/><button disabled={pending}>Reagendar</button></form>
                </details>}
              </div>
            ))
          )}
        </section>
      )}
    </div>
  );
}

function Times(){
  return <><label>Início <input required type="datetime-local" name="startsAt"/></label><label>Fim <input required type="datetime-local" name="endsAt"/></label></>
}
type Slot = {startsAt:string;endsAt:string};
function localTime(iso:string){
  const date=new Date(iso);
  return dateInput(date)+"T"+date.toTimeString().slice(0,5);
}
function Availability({api,day,pro,pick}:{api:string;day:string;pro:string;pick:(slot:Slot)=>void}){
  const [slots,setSlots]=useState<Slot[]>();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  async function search(f:FormData){
    setBusy(true);setError("");setSlots(undefined);
    try{
      const query=new URLSearchParams({
        professional:pro,duration:String(f.get("duration")),
        from:new Date(day+"T"+f.get("from")).toISOString(),
        to:new Date(day+"T"+f.get("to")).toISOString(),
      });
      const result=await fetch(api+"?"+query);
      const data=await result.json();
      if(!result.ok)throw new Error(data.error);
      setSlots(data.slots);
    }catch(e){setError(e instanceof Error?e.message:"Erro ao consultar horários.")}
    finally{setBusy(false)}
  }
  return <details className="text-sm">
    <summary>Consultar horários livres em {day.split("-").reverse().join("/")}</summary>
    <p className="mb-3 text-xs text-neutral-400">Informe a janela de atendimento no horário local. A consulta verifica conflitos nas agendas clínica e nutricional. Confirme o expediente com o profissional.</p>
    <form onSubmit={e=>{e.preventDefault();void search(new FormData(e.currentTarget))}} onChange={()=>setSlots(undefined)}>
      <label>Das <input required type="time" name="from" disabled={busy}/></label>
      <label>até <input required type="time" name="to" disabled={busy}/></label>
      <label>Minutos <input required type="number" min={15} max={180} name="duration" defaultValue={45} disabled={busy}/></label>
      <button disabled={busy}>{busy?"Consultando…":"Consultar"}</button>
    </form>
    {error&&<p role="alert">{error}</p>}
    {slots?.length===0&&<p>Nenhum horário livre para essa duração.</p>}
    <div className="mt-3 flex flex-wrap gap-2">
      {slots?.map(s=><button key={s.startsAt} onClick={()=>pick(s)}>{localTime(s.startsAt).slice(-5)} – {localTime(s.endsAt).slice(-5)}</button>)}
    </div>
  </details>;
}
function interval(f:FormData){
  return {startsAt:new Date(String(f.get("startsAt"))).toISOString(),endsAt:new Date(String(f.get("endsAt"))).toISOString()}
}
