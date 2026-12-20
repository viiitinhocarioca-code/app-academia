"use client";
import Image from "next/image";
import {useState,useEffect,useCallback} from "react";
import {TrainerShell} from "@/components/layout/TrainerShell";
import type {ProgramDayDraft} from "@/modules/programs/service";
type Row={id:string;name:string};
type Program=Row & {description:string;scope:string;version:number;validationStatus:string;daysJson:ProgramDayDraft[];requiredEquipment:string[];mine:boolean;favorite:boolean;restrictionsJson?:{limits?:string};organizationId?:string;category:string;goal:string;level:string;modality:string;environmentType:string;estimatedMinutes:number;frequencyPerWeek:number;plannedWeeks:number;divisionType:string;referencesText?:string};
const fields={name:"Nome",description:"Descrição",goal:"Objetivo",category:"Categoria",level:"Nível",modality:"Modalidade",environmentType:"Ambiente",divisionType:"Divisão",frequencyPerWeek:"Dias por semana",estimatedMinutes:"Minutos por sessão",plannedWeeks:"Semanas",referencesText:"Fontes"};
const day=()=>({label:"",name:"",exercises:[]});
const split=(v:unknown)=>String(v??"").split(",").map(s=>s.trim()).filter(Boolean);
export default function Library({catalog,students,organizations,admin}:{catalog:{id:string;namePt:string}[];students:(Row&{limitations:string|null;equipment:string[]})[];organizations:Row[];admin:boolean}){
 const [programs,setPrograms]=useState<Program[]>([]),[base,setBase]=useState<Program>(),[days,setDays]=useState<ProgramDayDraft[]>([day()]),[msg,setMsg]=useState("Carregando biblioteca…"),[busy,setBusy]=useState(false);
 const [matches,setMatches]=useState<{program:Program;matchReasons:string[];incompatibilities:string[]}[]>([]);
 const run=useCallback(async function request(url="/api/programs",method="GET",body?:unknown){
  setBusy(true);
  try{
   const res=await fetch(url,{method,headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
   const data=await res.json();
   if(!res.ok) throw Error(data.error);
   if(data.recommendations){setMatches(data.recommendations);setMsg(data.recommendations.length?"Revise as incompatibilidades antes de escolher.":"Nenhum modelo validado encontrado.")}
   else if(data.programs){setPrograms(data.programs);setMsg(data.programs.length?"":"Nenhum programa encontrado.")}
   else {await request();setMsg(data.createdPlans?"Rascunhos individuais criados. Revise cada ficha antes da publicação.":"Alteração salva.");}
  }catch(e){setMsg(e instanceof Error?e.message:"Erro de conexão.")}
  finally{setBusy(false)}
 },[]);
 useEffect(()=>{void run()},[run]);
 function edit(fn:(copy:ProgramDayDraft[])=>void){const c=structuredClone(days);fn(c);setDays(c)}
 return <TrainerShell title="Programas de treino" subtitle="Biblioteca e prescrição individual">
 <div className="relative mb-4 overflow-hidden rounded-2xl">
 <Image alt="" width={2172} height={724} src="/programas-forca.png" className="h-32 w-full object-cover sm:h-44"/>
 <p className="absolute left-5 top-1/2 max-w-[45%] -translate-y-1/2 text-xl font-semibold text-white">Biblioteca de programas</p></div>
 <fieldset disabled={busy} className="space-y-4 text-sm [&_input]:bg-neutral-800 [&_input]:p-2 [&_input]:rounded-lg [&_select]:bg-neutral-800 [&_select]:p-2 [&_button]:text-[#CDFA48] [&_button]:p-2 [&_button]:rounded-lg [&_button]:bg-white/5 [&_details]:rounded-xl [&_details]:bg-neutral-900 [&_details]:p-4 [&_summary]:cursor-pointer">
 <p role="status">{msg}</p>{admin&&<a href="/admin/programas">Fila de revisão oficial</a>}
 <details id="editor" open={!!base}><summary>{base?"Nova versão de "+base.name:"Criar programa"}</summary>
 <form key={base?.id} className="space-y-3" onSubmit={e=>{
 e.preventDefault();const f=Object.fromEntries(new FormData(e.currentTarget));
 void run("/api/programs","POST",{...f,baseId:base?.id,organizationId:f.organizationId||null,restrictionsJson:{limits:f.limits},estimatedMinutes:+f.estimatedMinutes,frequencyPerWeek:+f.frequencyPerWeek,plannedWeeks:+f.plannedWeeks,daysJson:days.map((d,i)=>({...d,label:String.fromCharCode(65+i)}))})
 }}>
 <div className="grid gap-2 sm:grid-cols-3">{Object.entries(fields).map(([k,label])=><label key={k}>{label}<input className="block w-full" type={["frequencyPerWeek","estimatedMinutes","plannedWeeks"].includes(k)?"number":"text"} name={k} required={k!=="referencesText"} list={k==="category"?"categories":undefined} defaultValue={String(base?.[k as keyof Program]??"")}/></label>)}
 <datalist id="categories">{["Iniciantes","Intermediários","Avançados","Hipertrofia","Condicionamento","Controle de peso","Fortalecimento","Retorno","Baixo impacto","Musculação feminina","Musculação masculina","Funcional","Corrida","5 km","Outras distâncias","Casa","Hotel","Equipamentos limitados"].map(c=><option key={c}>{c}</option>)}</datalist>
 <label>Restrições<input name="limits" defaultValue={base?.restrictionsJson?.limits}/></label>
 <select name="scope" aria-label="Visibilidade"><option value="PRIVATE">Privado</option><option value="ORGANIZATION">Equipe</option></select>
 <select name="organizationId" aria-label="Organização"><option value="">Sem equipe</option>{organizations.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select></div>
 <datalist id="catalog">{catalog.map(ex=><option key={ex.id} value={ex.namePt}>{ex.id}</option>)}</datalist>
 {days.map((d,i)=><div key={i} className="border-t border-white/10 py-3 space-y-2">
 <input placeholder="Nome da ficha" required value={d.name} onChange={e=>edit(c=>c[i].name=e.target.value)}/>
 {i>0&&<button type="button" onClick={()=>edit(c=>c.splice(i-1,0,...c.splice(i,1)))}>Subir ficha</button>}
 <button type="button" onClick={()=>edit(c=>c.push(structuredClone(d)))}>Copiar</button>
 {days.length>1&&<button type="button" onClick={()=>edit(c=>c.splice(i,1))}>Excluir ficha</button>}
 {d.exercises.map((x,j)=><div className="grid gap-2 sm:grid-cols-4" key={j}>
 <label>Exercício<input className="w-full" list="catalog" required value={x.namePt} onChange={e=>edit(c=>{const namePt=e.target.value;const found=catalog.filter(a=>a.namePt===namePt);Object.assign(c[i].exercises[j],{namePt,exerciseId:found.length===1?found[0].id:null})})}/></label>
 {(["sets","repsRange","restSeconds","trainingMethod","notes"] as const).map((k,h)=><label key={k}>{["Séries","Repetições","Descanso (s)","Método","Orientações"][h]}<input className="w-full" required={h<4} type={h===0||h===2?"number":"text"} value={x[k]??""} onChange={e=>edit(c=>Object.assign(c[i].exercises[j],{[k]:h===0||h===2?+e.target.value:e.target.value}))}/></label>)}
 <button type="button" onClick={()=>edit(c=>c[i].exercises.splice(j,1))}>Remover exercício</button></div>)}
 <button type="button" onClick={()=>edit(c=>c[i].exercises.push({namePt:"",sets:1,repsRange:"",restSeconds:0,trainingMethod:"TRADITIONAL"}))}>Adicionar exercício</button></div>)}
 <button type="button" onClick={()=>edit(c=>c.push(day()))}>Nova ficha</button> <button>Salvar versão</button>
 {base&&<button type="button" onClick={()=>{setBase(undefined);setDays([day()])}}>Limpar</button>}
 </form></details>
 <details><summary>Assistente de compatibilidade</summary><form className="flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.currentTarget));void run("/api/programs/recommend","POST",{...f,frequencyPerWeek:+f.frequencyPerWeek,maxMinutesPerSession:+f.maxMinutesPerSession,availableEquipment:split(f.availableEquipment),restrictions:split(f.restrictions)})}}>
 {Object.entries({goal:"Objetivo",level:"Nível",modality:"Modalidade",environmentType:"Ambiente",frequencyPerWeek:"Dias por semana",maxMinutesPerSession:"Minutos disponíveis",availableEquipment:"Equipamentos por vírgula",restrictions:"Restrições por vírgula"}).map(([k,v])=><input key={k} name={k} placeholder={v} required={["frequencyPerWeek","maxMinutesPerSession"].includes(k)}/>)}<button>Comparar</button></form>
 {matches.map(m=><p key={m.program.id}>{m.program.name} · {m.matchReasons.join(" ")} <span className="text-amber-300">{m.incompatibilities.join(" ")}</span></p>)}</details>
 <form onSubmit={e=>{e.preventDefault();void run("/api/programs?search="+encodeURIComponent(String(new FormData(e.currentTarget).get("q"))))}}><input name="q" placeholder="Nome ou objetivo"/><button>Pesquisar</button></form>
 {programs.map(p=><details key={p.id}><summary>{p.favorite?"★ ":""}{p.name} · v{p.version} · {p.validationStatus} · {p.frequencyPerWeek}x/sem · {p.estimatedMinutes} min</summary>
 <p>{p.description} · {p.requiredEquipment.join(", ")} · {p.restrictionsJson?.limits}</p>
 {p.daysJson.map((d,i)=><p key={i}>{d.name} · {d.exercises.map(x=>x.namePt+" "+x.sets+"×"+x.repsRange+" "+x.trainingMethod+" "+(x.notes??"")).join(", ")}</p>)}
 {Object.entries({DUPLICATE:"Duplicar",FAVORITE:p.favorite?"Desfavoritar":"Favoritar",...(p.mine?{ARCHIVE:"Arquivar"}:{}),...(p.mine&&p.scope!=="OFFICIAL"&&p.validationStatus==="DRAFT"?{VALIDATE:"Revisei e aprovo"}:{})}).map(([action,label])=><button key={action} onClick={()=>run("/api/programs","PATCH",{action,programId:p.id})}>{label}</button>)}
 {p.mine&&p.scope==="PRIVATE"&&p.validationStatus==="VALIDATED"&&<details>
 <summary>Propor para a biblioteca oficial</summary>
 <p>Confira se a ficha está livre de dados pessoais. A equipe receberá uma cópia para revisão e poderá publicá-la na biblioteca global. O original permanecerá privado.</p>
 <p>Fontes — {p.referencesText||"Edite a versão para incluir as referências."}</p>
 {p.referencesText&&<button onClick={()=>run("/api/programs","PATCH",{action:"SUBMIT",programId:p.id})}>Confirmo a revisão técnica e autorizo publicação</button>}
 </details>}
 {p.mine&&<button onClick={()=>{setBase(p);setDays(p.daysJson);document.getElementById("editor")?.scrollIntoView()}}>Editar versão</button>}
 <form onSubmit={e=>{e.preventDefault();void run("/api/programs/"+p.id+"/apply","POST",{studentIds:new FormData(e.currentTarget).getAll("studentIds"),publishImmediately:false})}}>
 {students.map(s=><label key={s.id} className="block py-2"><input type="checkbox" name="studentIds" value={s.id}/> {s.name} · {s.limitations||"Conferir restrições"} · Equipamentos sem confirmação — {p.requiredEquipment.filter(x=>!s.equipment.includes(x)).join(", ")||"nenhum"}</label>)}
 {students.length>0&&<button>Criar rascunhos individuais para revisão</button>}</form></details>)}
 </fieldset></TrainerShell>
}