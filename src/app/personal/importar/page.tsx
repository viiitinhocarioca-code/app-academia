"use client";

import {TrainerShell} from "@/components/layout/TrainerShell";
import {NutritionistShell} from "@/components/layout/NutritionistShell";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Download, RotateCcw, Upload } from "lucide-react";

const fields = {
  STUDENTS:["name","email","goal","heightCm","weightKg"],
  WORKOUTS:["studentEmail","planName","dayLabel","exerciseName","sets","repsRange","restSeconds","targetLoadKg"],
  ASSESSMENTS:["studentEmail","assessedAt","weightKg","bodyFatPct","notes"],
  MEAL_PLANS:["studentEmail","planName","title","notes"]
};
interface ImportJob {
  rows:{rowIndex:number;status:string;errorMsg:string|null;rawDataJson:Record<string,string>;mappedJson:Record<string,string>}[];

  id: string;
  fileName: string;
  fileFormat: string;
  targetType: keyof typeof fields;
  status: string;
  totalRows: number;
  validRows: number;
  importedRows: number;
  duplicateRows: number;
  errorRows: number;
  createdAt: string;
}

export default function PersonalImportarPage() {
  const nutrition = usePathname().startsWith("/nutri");
  const targets:(keyof typeof fields)[]=nutrition?["STUDENTS","MEAL_PLANS"]:["STUDENTS","WORKOUTS","ASSESSMENTS"];
  const [catalog,setCatalog]=useState<{id:string;namePt:string;equipment:{namePt:string}}[]>([]);
  const [dirty,setDirty]=useState(false);
  const [jobs, setJobs] = useState<ImportJob[]>([]);
  const [targetType, setTargetType] = useState<keyof typeof fields>("STUDENTS");
  const [previewJob, setPreviewJob] = useState<ImportJob | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  async function loadJobs() {
    const res = await fetch("/api/imports");
    if (res.ok) {
      const d = await res.json();
      setJobs(d.jobs ?? []);
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadJobs();
    if(!nutrition)fetch("/api/imports?catalog=exercises").then(r=>r.json()).then(d=>setCatalog(d.catalog??[])).catch(()=>setMsg("Catálogo indisponível. Confira a conexão."));
  }, [nutrition]);

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value="";
    setPreviewJob(null);
    if(file.size>5242880 || !/\.(xlsx|csv|pdf)$/i.test(file.name)) return setMsg("Envie CSV, XLSX ou PDF com até 5 MB.");
    const ext = file.name.split(".").pop()?.toUpperCase() ?? "CSV";
    const fileFormat = ext === "XLSX" ? "XLSX" : ext === "PDF" ? "PDF" : "CSV";
    await upload(file,fileFormat,file.name,targetType);
  }

  async function upload(file:Blob,fileFormat:string,fileName:string,targetType:string){
    const buf = await file.arrayBuffer();
    let binary = "";
    const bytes = new Uint8Array(buf);
    for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
    const contentBase64 = btoa(binary);

    const res = await fetch("/api/imports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fileName, fileFormat, targetType, contentBase64,professionalRole:nutrition?"NUTRITIONIST":"TRAINER" }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMsg(data.error ?? "Falha ao processar arquivo.");
      return;
    }
    setDirty(false); setPreviewJob(data.job);
    setMsg(`Prévia pronta: ${data.job.validRows} válidos, ${data.job.duplicateRows} duplicados, ${data.job.errorRows} com erro.`);
    loadJobs();
  }

  async function handleCommit(jobId: string) {
    const res = await fetch(`/api/imports/${jobId}/commit`, { method: "POST" });
    if (!res.ok) return setMsg((await res.json()).error);
    if (res.ok) {
      const {job}=await res.json();
      setPreviewJob(job);
      setMsg(`Gravados ${job.importedRows}. Duplicados ${job.duplicateRows}. Pendências ${job.errorRows}.`);
      loadJobs();
    }
  }

  async function handleRollback(jobId: string) {
    const res = await fetch(`/api/imports/${jobId}/rollback`, { method: "POST" });
    if (res.ok) {
      setMsg("Vínculos da importação arquivados. As contas foram preservadas."); setPreviewJob(null);
      loadJobs();
    }
  }

  const Shell=nutrition?NutritionistShell:TrainerShell;
  return (<Shell title="Importação">
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-6 text-[#F5F5F5]">
      <header>
        <h1 className="text-2xl font-bold">Importar Alunos & Migração</h1>
        <p className="text-sm text-[#A1A1AA]">
          Processamento local seguro (CSV, XLSX e PDF com texto) — nenhum dado sensível enviado a IA externa.
        </p>
      </header>

      {msg && (
        <div className="rounded-xl border border-[#CDFA48]/40 bg-[#CDFA48]/10 px-4 py-3 text-xs text-[#CDFA48]">
          {msg}
        </div>
      )}

      <section className="rounded-2xl border border-white/10 bg-[#171717] p-5 space-y-4">
        <div className="flex flex-wrap gap-2">
          {targets.map((t) => (
            <a
              key={t}
              href={`/api/imports?template=${t}`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#242424] px-3 py-2 text-xs hover:bg-white/10"
            >
              <Download className="h-3.5 w-3.5 text-[#CDFA48]" /> Modelo {t}
            </a>
          ))}
        </div>
        <select
          value={targetType}
          onChange={(e) => {setPreviewJob(null);setTargetType(e.target.value as typeof targetType)}}
          className="w-full rounded-xl border border-white/10 bg-[#242424] px-3 py-2.5 text-sm"
        >
          <option value="STUDENTS">Alunos / Pacientes</option>
          {nutrition?<option value="MEAL_PLANS">Planos alimentares</option>:<><option value="WORKOUTS">Fichas de treino</option><option value="ASSESSMENTS">Avaliações físicas</option></>}
        </select>
        <label className="flex min-h-[96px] cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-white/20 bg-[#242424] p-4 text-xs text-[#A1A1AA] hover:border-[#CDFA48]">
          <Upload className="h-6 w-6 text-[#CDFA48]" />
          <span>Enviar CSV, XLSX ou PDF (máx. 5 MB)</span>
          <input type="file" accept=".csv,.xlsx,.pdf" onChange={handleFile} className="hidden" />
        </label>
        {targetType==="WORKOUTS"&&<datalist id="official-exercises">{catalog.map(c=><option key={c.id} value={"id:"+c.id}>{c.namePt} · {c.equipment.namePt}</option>)}</datalist>}
        {previewJob && <form onChange={()=>setDirty(true)} key={previewJob.id+previewJob.status} className="space-y-3 text-xs" onSubmit={async e=>{
          e.preventDefault();
          const data=new FormData(e.currentTarget);
          const columns=fields[previewJob.targetType];
          const lines=previewJob.rows.filter(r=>data.has("use"+r.rowIndex)).map(r=>columns.map(c=>{
            const from=String(data.get("map"+c));
            const value=data.get(r.rowIndex+"-"+from)??"";
            return '"'+String(value).replaceAll('"','""')+'"';
          }).join(","));
          if(!lines.length)return setMsg("Selecione linhas para revisar.");
          await upload(new Blob([[columns.join(","),...lines].join("\n")]),"CSV","revisao.csv",previewJob.targetType);
        }}>
          {previewJob.targetType==="WORKOUTS"&&<p>Associados · {previewJob.rows.filter(r=>r.mappedJson.matchedExerciseName).length} · Sem associação · {previewJob.rows.filter(r=>!r.mappedJson.matchedExerciseName).length}. Apague o campo exerciseName e escolha um exercício pelo nome.</p>}
          <p>Confira as colunas. Após editar, gere uma nova prévia antes de confirmar. Planos e avaliações entram como rascunho.</p>
          <div className="flex flex-wrap gap-2">{fields[previewJob.targetType].map(field=><label key={field}>{field}
            <select className="block rounded bg-neutral-800 p-2" name={"map"+field} defaultValue={Object.hasOwn(previewJob.rows[0].rawDataJson,field)?field:""}>
              <option value="">Ignorar</option>{Object.keys(previewJob.rows[0].rawDataJson).map(k=><option key={k}>{k}</option>)}
            </select></label>)}</div>
          <div className="max-h-80 overflow-auto">{previewJob.rows.map(row=><div key={row.rowIndex} className="border-t border-white/10 py-2">
            <label><input name={"use"+row.rowIndex} type="checkbox" disabled={row.status==="IMPORTED"} defaultChecked={!["IMPORTED","DUPLICATE"].includes(row.status)}/> Linha {row.rowIndex} · {row.errorMsg??row.mappedJson.matchedExerciseName??row.status}</label>
            <div className="flex gap-2">{Object.entries(row.rawDataJson).map(([k,v])=><label key={k}>{k}<input list={k==="exerciseName"?"official-exercises":undefined} disabled={row.status==="IMPORTED"} name={row.rowIndex+"-"+k} className="block rounded bg-neutral-800 p-2" defaultValue={v}/></label>)}</div>
          </div>)}</div>
          <button className="rounded bg-neutral-700 p-3">Gerar nova prévia das linhas selecionadas</button>
        </form>}
        {!dirty && previewJob?.status==="PREVIEW" && previewJob.validRows>0 && (
          <button
            type="button"
            onClick={() => handleCommit(previewJob.id)}
            className="min-h-[44px] w-full rounded-xl bg-[#CDFA48] text-sm font-bold text-[#090909]"
          >
            Confirmar e importar {previewJob.validRows} registro(s) válido(s)
          </button>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-[#A1A1AA]">Histórico de importações</h2>
        {jobs.map((j) => (
          <div key={j.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#171717] p-4 text-xs">
            <div>
              <div className="font-semibold text-[#F5F5F5]">
                {j.fileName} ({j.fileFormat}) — {j.status}
              </div>
              <div className="text-[#A1A1AA]">
                Total: {j.totalRows} • Importados: {j.importedRows} • Duplicados: {j.duplicateRows} • Erros: {j.errorRows}
              </div>
            </div>
            {targets.includes(j.targetType)&&<button className="rounded-lg bg-neutral-800 p-2" onClick={async()=>{
              const res=await fetch("/api/imports?job="+encodeURIComponent(j.id));
              if(!res.ok)return setMsg("Relatório indisponível.");
              const {job}=await res.json();setDirty(false);setTargetType(job.targetType);setPreviewJob(job);
              setMsg("Relatório de "+job.fileName);window.scrollTo({top:0,behavior:"smooth"});
            }}>Revisar linhas</button>}
            {j.targetType==="STUDENTS" && ["PARTIAL","COMMITTED"].includes(j.status) && (
              <button
                type="button"
                onClick={() => {if(confirm("Arquivar os vínculos criados nesta importação?")) void handleRollback(j.id)}}
                className="inline-flex items-center gap-1 rounded-lg bg-[#242424] px-3 py-1.5 hover:bg-red-500/20"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Desfazer
              </button>
            )}
          </div>
        ))}
      </section>
    </div></Shell>
  );
}
