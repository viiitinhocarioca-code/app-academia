"use client";

import {GymEquipmentForm} from "@/components/workout/GymEquipmentForm";
import {StudentShell} from "@/components/layout/StudentShell";
import { useEffect, useState } from "react";
import { Building2, Check, Plane, Plus } from "lucide-react";

interface GymItem {
  id: string;
  name: string;
  environmentType: string;
  city: string | null;
  owned?:boolean;
  equipment?:{equipment:{namePt:string};brand:string|null;modelName:string|null;quantity:number}[];
  equipmentCount?: number;
  isPrimary?: boolean;
  isActive?: boolean;
}

interface AltProgram {
  id: string;
  name: string;
  category: string;
  frequencyPerWeek: number;
  estimatedMinutes: number;
  validationStatus: string;
}

const ENVS = [
  { key: "CONVENTIONAL", label: "Academia" },
  { key: "HOTEL", label: "Hotel" },
  { key: "CONDO", label: "Condomínio" },
  { key: "STUDIO", label: "Estúdio" },
  { key: "HOME", label: "Residência" },
  { key: "OUTDOOR", label: "Externo" },
];

export default function StudentAcademiasPage() {
  const [catalog,setCatalog]=useState<{id:string;namePt:string}[]>([]);
  const [myGyms, setMyGyms] = useState<GymItem[]>([]);
  const [availableGyms, setAvailableGyms] = useState<GymItem[]>([]);
  const [travelActive, setTravelActive] = useState(false);
  const [travelEnv, setTravelEnv] = useState("HOTEL");
  const [altPrograms, setAltPrograms] = useState<AltProgram[]>([]);
  const [name, setName] = useState("");
  const [envType, setEnvType] = useState("CONVENTIONAL");
  const [msg, setMsg] = useState<string | null>(null);

  async function loadAll() {
    const [ctxRes, listRes] = await Promise.all([
      fetch("/api/student/gyms"),
      fetch("/api/gyms"),
    ]);
    if (ctxRes.ok) {
      const ctx = await ctxRes.json();
      setAltPrograms(ctx.alternativePrograms??[]);
      setMyGyms(ctx.gyms ?? []);
      setTravelActive(Boolean(ctx.travelModeActive));
      if (ctx.travelEnvironmentType) setTravelEnv(ctx.travelEnvironmentType);
    }
    if (listRes.ok) {
      const d = await listRes.json();
      setCatalog(d.catalog??[]);
      setAvailableGyms(d.gyms ?? []);
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadAll();
  }, []);

  async function handleCreateGym(event:React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); const details=Object.fromEntries(new FormData(event.currentTarget));
    if (!name.trim()) return;
    const res = await fetch("/api/gyms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...details, photoUrls:details.photo?[details.photo]:[],name: name.trim(), environmentType: envType }),
    });
    if (res.ok) {
      const { gym } = await res.json();
      await fetch("/api/student/gyms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gymId: gym.id, isPrimary: myGyms.length === 0, setActive: true }),
      });
      setName("");
      setMsg("Ambiente cadastrado e selecionado.");
      loadAll();
    }
  }

  async function handleSelectGym(gymId: string, isPrimary = false) {
    const res = await fetch("/api/student/gyms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ gymId, isPrimary:isPrimary||undefined, setActive: true }),
    });
    if (res.ok) {
      setMsg("Ambiente ativo atualizado.");
      loadAll();
    }
  }

  async function handleTravelToggle(active: boolean, env = travelEnv) {
    const res = await fetch("/api/student/travel-mode", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active, environmentType: env }),
    });
    if (res.ok) {
      const data = await res.json();
      setTravelActive(data.travelModeActive);
      setTravelEnv(data.travelEnvironmentType ?? env);
      setAltPrograms(data.alternativePrograms ?? []);
      setMsg(data.notice);
    }
  }

  return (
    <StudentShell><div className="mx-auto max-w-2xl space-y-6 px-4 pb-24 pt-6 text-[#F5F5F5]">
      <header>
        <h1 className="text-2xl font-bold">Minhas Academias & Modo Viagem</h1>
        <p className="mt-1 text-sm text-[#A1A1AA]">
          Selecione seu ambiente atual para priorizar exercícios compatíveis.
        </p>
      </header>

      {msg && (
        <div className="rounded-xl border border-[#CDFA48]/40 bg-[#CDFA48]/10 px-4 py-3 text-xs text-[#CDFA48]">
          {msg}
        </div>
      )}

      <section className="rounded-2xl border border-white/10 bg-[#171717] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Plane className="h-5 w-5 text-[#CDFA48]" />
            <h2 className="font-semibold">Modo Viagem / Ambiente Alternativo</h2>
          </div>
          <button
            type="button"
            onClick={() => handleTravelToggle(!travelActive)}
            className={`min-h-[40px] rounded-xl px-4 text-xs font-bold transition ${
              travelActive
                ? "bg-[#CDFA48] text-[#090909]"
                : "bg-[#242424] text-[#F5F5F5]"
            }`}
          >
            {travelActive ? "Ativo" : "Ativar"}
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          {ENVS.map((e) => (
            <button
              key={e.key}
              type="button"
              onClick={() => {
                setTravelEnv(e.key);
                if (travelActive) handleTravelToggle(true, e.key);
              }}
              className={`min-h-[36px] rounded-xl px-3 text-xs font-medium ${
                travelEnv === e.key
                  ? "bg-[#CDFA48] text-[#090909]"
                  : "bg-[#242424] text-[#A1A1AA]"
              }`}
            >
              {e.label}
            </button>
          ))}
        </div>
        {travelActive&&!altPrograms.length&&<p className="text-sm">Nenhuma ficha autorizada para este local. Selecione o ambiente atual e confira os equipamentos ou peça orientação pelo atalho do WhatsApp.</p>}
        {travelActive&&altPrograms.length > 0 && (
          <div className="space-y-2 pt-2">
            <p className="text-xs font-medium text-[#A1A1AA]">
              Programas alternativos sugeridos (não substituem sua ficha sem autorização):
            </p>
            {altPrograms.map((p) => (
              <div key={p.id} className="rounded-xl bg-[#242424] p-3 text-xs">
                <div className="font-semibold">{p.name}</div>
                <div className="text-[#A1A1AA]">
                  {p.frequencyPerWeek}x/sem • {p.estimatedMinutes} min • {p.validationStatus}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-white/10 bg-[#171717] p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Building2 className="h-5 w-5 text-[#CDFA48]" />
          <h2 className="font-semibold">Cadastrar novo ambiente</h2>
        </div>
        <form onSubmit={handleCreateGym} className="grid gap-2 text-sm [&_input]:rounded-lg [&_input]:bg-neutral-800 [&_input]:p-3">
        <input name="unitName" placeholder="Unidade"/><input name="address" placeholder="Endereço"/>
        <input name="photo" type="url" placeholder="Foto do local (link HTTPS)"/>
        <input required minLength={2}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Ex.: Smart Fit Centro, Academia do Hotel"
          className="w-full rounded-xl border border-white/10 bg-[#242424] px-3 py-3 text-sm outline-none focus:border-[#CDFA48]"
        />
        <select
          value={envType}
          onChange={(e) => setEnvType(e.target.value)}
          className="w-full rounded-xl border border-white/10 bg-[#242424] px-3 py-3 text-sm"
        >
          {ENVS.map((e) => (
            <option key={e.key} value={e.key}>
              {e.label}
            </option>
          ))}
        </select>
        <button
          type="submit"
          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#CDFA48] text-sm font-bold text-[#090909]"
        >
          <Plus className="h-4 w-4" /> Adicionar e usar agora
        </button></form>
      </section>
      {myGyms.map(g=><details className="rounded-2xl bg-neutral-900 p-4 text-sm" key={g.id}>
        <summary>Equipamentos · {g.name} ({g.equipmentCount})</summary>
        {g.equipment?.map((i,n)=><p key={n}>{i.quantity} × {i.equipment.namePt} {i.brand} {i.modelName}</p>)}
        {!g.isPrimary&&<button className="py-3 text-[#CDFA48]" onClick={()=>handleSelectGym(g.id,true)}>Definir como principal e usar agora</button>}
        {availableGyms.some(a=>a.id===g.id&&a.owned)&&<GymEquipmentForm g={g} catalog={catalog} setMsg={setMsg} loadAll={loadAll}/>}
      </details>)}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-[#A1A1AA]">Meus ambientes</h2>
        {myGyms.length === 0 && (
          <p className="rounded-2xl bg-[#171717] p-4 text-sm text-[#A1A1AA]">
            Nenhum ambiente vinculado ainda.
          </p>
        )}
        {myGyms.map((g) => (
          <div
            key={g.id}
            className="flex items-center justify-between rounded-2xl border border-white/10 bg-[#171717] p-4"
          >
            <div>
              <div className="font-semibold">{g.name}</div>
              <div className="text-xs text-[#A1A1AA]">
                {g.environmentType} {g.isPrimary ? "• Principal" : ""}
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleSelectGym(g.id, false)}
              className={`min-h-[40px] rounded-xl px-3 text-xs font-semibold ${
                g.isActive ? "bg-[#CDFA48] text-[#090909]" : "bg-[#242424] text-[#F5F5F5]"
              }`}
            >
              {g.isActive ? (
                <span className="flex items-center gap-1">
                  <Check className="h-3.5 w-3.5" /> Ativa
                </span>
              ) : (
                "Usar agora"
              )}
            </button>
          </div>
        ))}
        {availableGyms.filter((ag) => !myGyms.some((mg) => mg.id === ag.id)).length > 0 && (
          <div className="pt-2 space-y-2">
            <h3 className="text-xs font-semibold text-[#A1A1AA]">Outros ambientes disponíveis</h3>
            {availableGyms
              .filter((ag) => !myGyms.some((mg) => mg.id === ag.id))
              .map((ag) => (
                <div
                  key={ag.id}
                  className="flex items-center justify-between rounded-xl bg-[#171717] p-3"
                >
                  <div className="text-sm">{ag.name}</div>
                  <button
                    type="button"
                    onClick={() => handleSelectGym(ag.id, false)}
                    className="rounded-lg bg-[#242424] px-3 py-1.5 text-xs"
                  >
                    Vincular
                  </button>
                </div>
              ))}
          </div>
        )}
      </section>
    </div></StudentShell>
  );
}
