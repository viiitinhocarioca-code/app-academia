"use client";
export function GymEquipmentForm({g,catalog,setMsg,loadAll}:{g:{id:string};catalog:{id:string;namePt:string}[];setMsg:(m:string)=>void;loadAll:()=>Promise<void>}){
  return <form className="mt-3 grid gap-2 [&_input]:rounded-lg [&_input]:bg-neutral-800 [&_input]:p-2" onSubmit={async e=>{
          e.preventDefault();const data=Object.fromEntries(new FormData(e.currentTarget));
          const r=await fetch("/api/gyms/"+g.id+"/equipment",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...data,quantity:Number(data.quantity)})});
          if(!r.ok)return setMsg((await r.json()).error);
          setMsg("Equipamentos atualizados.");await loadAll();
        }}>
          <select className="rounded-lg bg-neutral-800 p-2" required name="equipmentId" aria-label="Equipamento">{catalog.map(c=><option key={c.id} value={c.id}>{c.namePt}</option>)}</select>
          <input name="brand" placeholder="Marca"/><input name="modelName" placeholder="Modelo"/><input name="category" placeholder="Categoria"/>
          <input name="notes" placeholder="Características"/><label>Quantidade <input name="quantity" type="number" min={1} max={200} required defaultValue="1"/></label>
          <button className="p-2 text-[#CDFA48]">Salvar equipamento e quantidade</button>
        </form>
}
