"use client";
import {useState} from "react";
import {MessageCircle,X} from "lucide-react";
import {buildContextualWhatsAppLink,type WhatsAppIntent} from "@/modules/whatsapp/links";

type Contact={name:string;phoneDigits:string};
type Contacts={trainer:Contact|null;nutritionist:Contact|null};
const choices:[keyof Contacts,WhatsAppIntent,string][]=[
  ["trainer","GENERAL_TRAINER","Falar com meu personal"],
  ["trainer","EXERCISE_QUESTION","Tirar dúvida sobre exercício"],
  ["trainer","REQUEST_SUBSTITUTION","Solicitar substituição"],
  ["trainer","SEND_FORM_VIDEO","Enviar vídeo para avaliação"],
  ["nutritionist","GENERAL_NUTRITIONIST","Falar com meu nutricionista"],
  ["nutritionist","MEAL_QUESTION","Tirar dúvida sobre refeição"]
];

export function WhatsAppFloatingButton(){
  const [open,setOpen]=useState(false);
  const [contacts,setContacts]=useState<Contacts|null>(null);
  const [status,setStatus]=useState("");
  const [draft,setDraft]=useState<{phone:string;text:string}|null>(null);
  async function toggle(){
    setOpen(!open);setDraft(null);setContacts(null);
    if(open)return;
    setStatus("Consultando contatos…");
    try{
      const r=await fetch("/api/student/whatsapp-context",{cache:"no-store"});
      if(!r.ok)throw Error();
      const data=await r.json();
      setContacts(data);
      setStatus(data.trainer||data.nutritionist?"":"Nenhum profissional vinculado com WhatsApp habilitado.");
    }catch{setStatus("Não foi possível consultar os contatos. Confira a conexão.")}
  }
  return <div className="fixed right-4 z-40 flex flex-col items-end gap-2" style={{bottom:"calc(6.75rem + env(safe-area-inset-bottom))"}}>
    {open&&<section aria-label="Contatos" className="max-h-[60dvh] w-80 max-w-[calc(100vw-2rem)] space-y-2 overflow-auto rounded-2xl border border-white/10 bg-neutral-900 p-4 text-sm shadow-xl">
      <h2>WhatsApp</h2>
      <p role="status">{status}</p>
      {draft?<><label>Revise antes de abrir a conversa
        <textarea maxLength={600} className="mt-2 min-h-28 w-full rounded-lg bg-neutral-800 p-3" value={draft.text} onChange={e=>setDraft({...draft,text:e.target.value})}/>
      </label><p className="text-xs text-neutral-400">Anexe vídeos no WhatsApp. O envio é manual.</p>
      <div className="flex justify-between"><button onClick={()=>setDraft(null)}>Voltar</button>
      <a className="p-2 text-[#CDFA48]" target="_blank" rel="noreferrer" href={"https://wa.me/"+draft.phone+"?text="+encodeURIComponent(draft.text)}>Abrir conversa</a></div></>:
      choices.map(([role,intent,label])=>{
        const contact=contacts?.[role];
        return contact&&<button key={intent} className="block w-full rounded-xl bg-neutral-800 p-3 text-left" onClick={()=>{
          const url=new URL(buildContextualWhatsAppLink({phoneDigits:contact.phoneDigits,intent}));
          setDraft({phone:contact.phoneDigits,text:url.searchParams.get("text")??""});
        }}>{label}<span className="block text-xs text-neutral-400">{contact.name}</span></button>
      })}
    </section>}
    <button type="button" aria-expanded={open} aria-label={open?"Fechar contatos":"Atalho WhatsApp"} className="rounded-full bg-[#25D366] p-3 text-black shadow-lg" onClick={toggle}>{open?<X/>:<MessageCircle/>}</button>
  </div>
}
