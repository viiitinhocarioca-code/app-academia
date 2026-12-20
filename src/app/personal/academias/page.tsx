"use client";

import {GymEquipmentForm} from "@/components/workout/GymEquipmentForm";
import {TrainerShell} from "@/components/layout/TrainerShell";
import { useEffect, useState } from "react";
import { Building2, RefreshCw, Plus } from "lucide-react";

interface Gym {
  owned:boolean;
  equipment:{equipment:{namePt:string};quantity:number;modelName:string|null}[];
  id: string;
  name: string;
  environmentType: string;
  city: string | null;
  _count?: { equipment: number; studentLinks: number };
}

interface SubLog {
  id: string;
  originalName: string;
  executedName: string;
  reason: string;
  loadUsedKg: number | null;
  occurredAt: string;
  student: { user: { name: string } };
}

export default function PersonalAcademiasPage() {
  const [catalog,setCatalog]=useState<{id:string;namePt:string}[]>([]);
  const [gyms, setGyms] = useState<Gym[]>([]);
  const [logs, setLogs] = useState<SubLog[]>([]);
  const [name, setName] = useState("");
  const [envType, setEnvType] = useState("CONVENTIONAL");
  const [city, setCity] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  async function loadAll() {
    const [gRes, lRes] = await Promise.all([
      fetch("/api/gyms"),
      fetch("/api/exercises/substitution-logs"),
    ]);
    if (gRes.ok) {
      const d = await gRes.json();
      setCatalog(d.catalog??[]);
      setGyms(d.gyms ?? []);
    }
    if (lRes.ok) {
      const d = await lRes.json();
      setLogs(d.logs ?? []);
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadAll();
  }, []);

  async function createGym() {
    if (!name.trim()) return;
    const res = await fetch("/api/gyms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: name.trim(), environmentType: envType, city: city.trim() || null }),
    });
    if (res.ok) {
      setName("");
      setCity("");
      setMsg("Academia cadastrada com sucesso.");
      loadAll();
    }
  }

  return (
    <TrainerShell title="Academias e substituições"><div className="mx-auto max-w-5xl space-y-6 px-4 py-6 text-[#F5F5F5]">
      <header>
        <h1 className="text-2xl font-bold">Academias, Equipamentos & Substituições</h1>
        <p className="text-sm text-[#A1A1AA]">
          Gerencie ambientes de treino e acompanhe substituições realizadas pelos alunos.
        </p>
      </header>

      {msg && (
        <div className="rounded-xl border border-[#CDFA48]/40 bg-[#CDFA48]/10 px-4 py-3 text-xs text-[#CDFA48]">
          {msg}
        </div>
      )}

      <section className="rounded-2xl border border-white/10 bg-[#171717] p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Building2 className="h-5 w-5 text-[#CDFA48]" />
          <h2 className="font-semibold">Nova Academia / Ambiente</h2>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nome do local"
            className="rounded-xl border border-white/10 bg-[#242424] px-3 py-2.5 text-sm"
          />
          <select
            value={envType}
            onChange={(e) => setEnvType(e.target.value)}
            className="rounded-xl border border-white/10 bg-[#242424] px-3 py-2.5 text-sm"
          >
            <option value="CONVENTIONAL">Convencional</option>
            <option value="STUDIO">Estúdio</option>
            <option value="HOTEL">Hotel</option>
            <option value="CONDO">Condomínio</option>
            <option value="HOME">Residência</option>
            <option value="OUTDOOR">Externo</option>
          </select>
          <input
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="Cidade (opcional)"
            className="rounded-xl border border-white/10 bg-[#242424] px-3 py-2.5 text-sm"
          />
        </div>
        <button
          type="button"
          onClick={createGym}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#CDFA48] px-5 text-sm font-bold text-[#090909]"
        >
          <Plus className="h-4 w-4" /> Cadastrar local
        </button>
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-white/10 bg-[#171717] p-5 space-y-3">
          <h2 className="font-semibold">Locais cadastrados ({gyms.length})</h2>
          {gyms.map((g) => (
            <div key={g.id} className="rounded-xl bg-[#242424] p-3 text-sm">
              <div className="font-semibold">{g.name}</div>
              <div className="text-xs text-[#A1A1AA]">
                {g.environmentType} {g.city ? `• ${g.city}` : ""} • {g._count?.equipment ?? 0} equipamentos
              </div>
              <details><summary className="cursor-pointer text-[#CDFA48]">Inventário</summary>
              {g.equipment.map((i,n)=><p key={n}>{i.quantity} × {i.equipment.namePt} {i.modelName}</p>)}
              {g.owned&&<GymEquipmentForm g={g} catalog={catalog} setMsg={setMsg} loadAll={loadAll}/>}</details>
            </div>
          ))}
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#171717] p-5 space-y-3">
          <div className="flex items-center gap-2">
            <RefreshCw className="h-4 w-4 text-[#CDFA48]" />
            <h2 className="font-semibold">Histórico de Substituições</h2>
          </div>
          {logs.length === 0 ? (
            <p className="text-xs text-[#A1A1AA]">Nenhuma substituição registrada pelos alunos.</p>
          ) : (
            logs.map((l) => (
              <div key={l.id} className="rounded-xl bg-[#242424] p-3 text-xs space-y-1">
                <div className="font-semibold text-[#F5F5F5]">
                  {l.student.user.name}: {l.originalName} → {l.executedName}
                </div>
                <div className="text-[#A1A1AA]">
                  Motivo: {l.reason} {l.loadUsedKg !== null ? `• Carga: ${l.loadUsedKg} kg` : ""}
                </div>
                <div className="text-[10px] text-[#A1A1AA]">
                  {new Date(l.occurredAt).toLocaleString("pt-BR")}
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div></TrainerShell>
  );
}
