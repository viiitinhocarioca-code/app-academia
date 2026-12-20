"use client";
import Link from "next/link";
import {useState} from "react";
const fields={muscleRegion:"Região enfatizada",movementPattern:"Padrão de movimento",executionAngle:"Ângulo",executionModality:"Modalidade",resistanceType:"Resistência",stabilityProfile:"Estabilidade",laterality:"Lateralidade",gripType:"Pegada"};
type Entry=Record<keyof typeof fields,string|null>&{id:string;namePt:string;nameEn:string;updatedAt:string;technicalReferences:string[];jointsInvolved:string[];instructions:string;secondaryMuscles:string[];primaryMuscle:{namePt:string};equipment:{namePt:string};_count:{exerciseSessions:number;workoutExercises:number}};
export default function Queue(){
 const [items,setItems]=useState<Entry[]>([]),[message,setMessage]=useState(""),[busy,setBusy]=useState(false);
 const [query,setQuery]=useState("");
 async function load(search:string,body?:object){
   setBusy(true);
   try{
     if(body){
       const response=await fetch("/api/admin/biomechanics",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
       if(!response.ok)throw Error((await response.json()).error);
     }
     const r=await fetch("/api/admin/biomechanics?"+search,{cache:"no-store"});
     const data=await r.json();
     if(!r.ok)throw Error(data.error);
     setItems(data.items);setQuery(search);setMessage((body?"Revisão registrada. ":"")+data.total+" pendências. Até 20 por vez, em ordem de uso.");
   }catch(e){setMessage(e instanceof Error?e.message:"Confira a conexão.")}
   finally{setBusy(false)}
 }
 return <main className="mx-auto max-w-3xl space-y-4 p-5 text-sm text-white [&_input]:rounded-lg [&_input]:bg-neutral-800 [&_input]:p-2 [&_button]:rounded-lg [&_button]:bg-[#CDFA48] [&_button]:p-3 [&_button]:text-black">
   <Link href="/admin">← Administração</Link><h1 className="text-2xl font-semibold">Revisão biomecânica</h1>
   <p>Confira referências e execução antes de validar. A revisão de um exercício particular mantém sua visibilidade privada.</p>
   <form className="flex flex-wrap items-center gap-3" onSubmit={e=>{e.preventDefault(); const d=new FormData(e.currentTarget);void load(new URLSearchParams({q:String(d.get("q")),custom:d.has("custom")?"1":"0"}).toString())}}>
     <input name="q" placeholder="Nome em português"/><label><input type="checkbox" name="custom"/> Envios particulares</label><button disabled={busy}>Consultar fila</button>
   </form>
   <p role="status">{message}</p>
   {items.map(i=><details key={i.id+i.updatedAt} className="rounded-xl bg-neutral-900 p-4">
     <summary className="cursor-pointer">{i.namePt} · {i._count.exerciseSessions} sessões · {i._count.workoutExercises} prescrições</summary>
     <p className="my-3">{i.nameEn} · {i.equipment.namePt} · {i.primaryMuscle.namePt} · {i.secondaryMuscles.join(", ")}</p>
     <p>{i.instructions}</p>
     <form className="mt-3 grid gap-3 sm:grid-cols-2" onSubmit={e=>{
       e.preventDefault();const d=Object.fromEntries(new FormData(e.currentTarget));
       const split=(s:FormDataEntryValue,sep:string)=>String(s).split(sep).map(v=>v.trim()).filter(Boolean);
       void load(query,{...d,id:i.id,updatedAt:i.updatedAt,confirmed:d.confirmed==="on",jointsInvolved:split(d.jointsInvolved,","),technicalReferences:split(d.technicalReferences,"\n")});
     }}>
       {Object.entries(fields).map(([k,label])=><label key={k}>{label}<input required className="block w-full" name={k} defaultValue={i[k as keyof typeof fields]??""}/></label>)}
       <label>Articulações separadas por vírgula<input required className="block w-full" name="jointsInvolved" defaultValue={i.jointsInvolved.join(", ")}/></label>
       <label>Referências consultadas, uma por linha<textarea required name="technicalReferences" className="block w-full rounded-lg bg-neutral-800 p-2" placeholder="Fonte, edição, página ou URL"/></label>
       <p className="sm:col-span-2">Fontes sugeridas para conferência · {i.technicalReferences.join(" • ")||"Sem sugestões"}</p>
       <label><input type="checkbox" required name="confirmed"/> Sou profissional habilitado e revisei todos os dados e fontes.</label>
       <button disabled={busy}>Validar classificação</button>
     </form>
   </details>)}
 </main>
}
