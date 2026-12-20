"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ImageOff,
  Plus,
  Search,
} from "lucide-react";
import { TrainerShell } from "@/components/layout/TrainerShell";
import { Badge, Button, Card, Input } from "@/components/ui/primitives";

interface FacetItem {
  id: string;
  slug: string;
  namePt: string;
}

interface ExerciseRow {
  id: string;
  trainerId: string | null;
  externalId: string | null;
  namePt: string;
  nameEn: string;
  aliases: string[];
  targetMuscle: string | null;
  instructions: string | null;
  primaryMuscle: FacetItem;
  equipment: FacetItem;
  hasAuthorizedMedia: boolean;
  externalMediaBlockedCount: number;
  media?: Array<{ id: string; type: string; url: string }>;
}

export default function ExerciseLibraryPage() {
  const [items, setItems] = useState<ExerciseRow[]>([]);
  const [muscles, setMuscles] = useState<FacetItem[]>([]);
  const [equipments, setEquipments] = useState<FacetItem[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [q, setQ] = useState("");
  const [muscleGroupId, setMuscleGroupId] = useState("");
  const [equipmentId, setEquipmentId] = useState("");
  const [scope, setScope] = useState<"all" | "global" | "custom">("all");
  const [mediaOnly, setMediaOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  const [orgs,setOrgs]=useState<{id:string;name:string}[]>([]);
  useEffect(()=>{
    fetch("/api/organizations").then(r=>r.json()).then(d=>setOrgs((d.organizations??[]).filter((m:{role:string})=>["OWNER","MANAGER","TRAINER"].includes(m.role)).map((m:{organization:{id:string;name:string}})=>m.organization))).catch(()=>setOrgs([]));
  },[]);
  const [showCreate, setShowCreate] = useState(false);
  const [cNamePt, setCNamePt] = useState("");
  const [cNameEn, setCNameEn] = useState("");
  const [cDescription, setCDescription] = useState("");
  const [cMuscleId, setCMuscleId] = useState("");
  const [cEquipmentId, setCEquipmentId] = useState("");
  const [cInstructions, setCInstructions] = useState("");
  const [cFile, setCFile] = useState<File | null>(null);
  const [cMessage, setCMessage] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const loadExercises = useCallback(async () => {
    setLoading(true);
    try {
      const sp = new URLSearchParams();
      if (q.trim()) sp.set("q", q.trim());
      if (muscleGroupId) sp.set("muscleGroupId", muscleGroupId);
      if (equipmentId) sp.set("equipmentId", equipmentId);
      sp.set("scope", scope);
      if (mediaOnly) sp.set("mediaOnly", "true");
      sp.set("page", String(page));
      sp.set("pageSize", "24");
      if (muscles.length === 0) sp.set("includeFacets", "1");

      const res = await fetch(`/api/exercises?${sp.toString()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const json = await res.json();
        setItems(json.items ?? []);
        setTotal(json.pagination?.total ?? 0);
        setTotalPages(json.pagination?.totalPages ?? 1);
        if (json.facets) {
          setMuscles(json.facets.muscleGroups ?? []);
          setEquipments(json.facets.equipments ?? []);
          if (!cMuscleId && json.facets.muscleGroups?.[0]) {
            setCMuscleId(json.facets.muscleGroups[0].id);
          }
          if (!cEquipmentId && json.facets.equipments?.[0]) {
            setCEquipmentId(json.facets.equipments[0].id);
          }
        }
      }
    } finally {
      setLoading(false);
    }
  }, [q, muscleGroupId, equipmentId, scope, mediaOnly, page, muscles.length, cMuscleId, cEquipmentId]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadExercises();
    }, 180);
    return () => clearTimeout(t);
  }, [loadExercises]);

  async function handleCreateCustom(e: React.FormEvent<HTMLFormElement>) {
    const form=e.currentTarget;
    const fields=new FormData(form);
    e.preventDefault();
    setCreating(true);
    setCMessage(null);
    try {
      const res = await fetch("/api/exercises", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationId:fields.get("organization")||undefined,
          namePt: cNamePt, muscleRegion:fields.get("region"),movementPattern:fields.get("pattern"),tips:fields.get("tips"),submitForGlobalReview:fields.has("review"),
          nameEn: cNameEn || undefined,
          description: cDescription || undefined,
          primaryMuscleId: cMuscleId,
          equipmentId: cEquipmentId,
          instructions: cInstructions,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCMessage(
          res.status === 401
            ? "Entre como Personal Trainer em /login (ou Dashboard) para criar exercícios particulares."
            : data.error ?? "Erro ao salvar exercício.",
        );
        return;
      }

      if (cFile && data.exercise?.id) {
        const fd = new FormData();
        fd.append("file", cFile);
        fd.append("sourceLicense","Declaro ter direitos de uso e compartilhamento com meus alunos.");
        const upload=await fetch(`/api/exercises/${data.exercise.id}/media`, {
          method: "POST",
          body: fd,
        });
        if(!upload.ok){setCMessage("Exercício criado. A mídia foi recusada. Reenvie na página do exercício.");setCFile(null);setCNamePt("");return;}
      }

      form.reset();
      setCNamePt("");
      setCNameEn("");
      setCDescription("");
      setCInstructions("");
      setCFile(null);
      setCMessage("Exercício particular cadastrado com sucesso!");
      setScope("custom");
      setPage(1);
      await loadExercises();
    } finally {
      setCreating(false);
    }
  }

  return (
    <TrainerShell
      title="Biblioteca de Exercícios"
      subtitle={`${total.toLocaleString("pt-BR")} exercícios encontrados · Busca PT-BR, inglês e apelidos`}
      action={
        <Button onClick={() => setShowCreate((v) => !v)}>
          <Plus className="h-4 w-4" />
          Exercício particular
        </Button>
      }
    >
      {showCreate && (
        <Card padding="lg" className="mb-5 border-[#CDFA48]/30">
          <h2 className="text-base font-semibold text-[#F5F5F5]">
            Cadastrar exercício personalizado (isolado no seu ambiente)
          </h2>
          <form onSubmit={handleCreateCustom} className="mt-4 grid gap-3 sm:grid-cols-2">
            <Input
              name="region" label="Região enfatizada"/>
            <label className="text-sm">Visibilidade
              <select className="block w-full rounded-lg bg-neutral-800 p-3" name="organization"><option value="">Particular e alunos autorizados</option>{orgs.map(o=><option key={o.id} value={o.id}>Equipe de treino · {o.name}</option>)}</select>
            </label>
            <Input name="pattern" label="Padrão de movimento"/>
            <Input name="tips" label="Observações e características"/>
            <label className="text-sm"><input type="checkbox" name="review"/> Solicitar revisão para o catálogo oficial</label>
            <Input label="Nome em português"
              placeholder="Ex: Supino Articulado Unilateral"
              value={cNamePt}
              onChange={(e) => setCNamePt(e.target.value)}
              required
            />
            <Input
              label="Nome em inglês (opcional)"
              placeholder="Ex: Single-Arm Chest Press"
              value={cNameEn}
              onChange={(e) => setCNameEn(e.target.value)}
            />
            <div>
              <label
                htmlFor="custom-muscle"
                className="block text-sm font-medium text-[#F5F5F5]"
              >
                Grupo muscular
              </label>
              <select
                id="custom-muscle"
                value={cMuscleId}
                onChange={(e) => setCMuscleId(e.target.value)}
                className="mt-1.5 min-h-[48px] w-full rounded-[12px] border border-white/10 bg-[#171717] px-3 text-sm text-[#F5F5F5]"
              >
                {muscles.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.namePt}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="custom-equip"
                className="block text-sm font-medium text-[#F5F5F5]"
              >
                Equipamento
              </label>
              <select
                id="custom-equip"
                value={cEquipmentId}
                onChange={(e) => setCEquipmentId(e.target.value)}
                className="mt-1.5 min-h-[48px] w-full rounded-[12px] border border-white/10 bg-[#171717] px-3 text-sm text-[#F5F5F5]"
              >
                {equipments.map((eq) => (
                  <option key={eq.id} value={eq.id}>
                    {eq.namePt}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <Input
                label="Descrição breve"
                placeholder="Objetivo ou variação biomecânica"
                value={cDescription}
                onChange={(e) => setCDescription(e.target.value)}
              />
            </div>
            <div className="sm:col-span-2">
              <label
                htmlFor="custom-inst"
                className="block text-sm font-medium text-[#F5F5F5]"
              >
                Instruções de execução (1 passo por linha)
              </label>
              <textarea
                id="custom-inst"
                rows={3}
                value={cInstructions}
                onChange={(e) => setCInstructions(e.target.value)}
                required
                placeholder="Ajuste o banco na linha média do peito..."
                className="mt-1.5 w-full rounded-[12px] border border-white/10 bg-[#171717] p-3 text-sm text-[#F5F5F5]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-[#F5F5F5]">
                Mídia demonstrativa (GIF, WebP, MP4, PNG ou JPG — opcional)
              </label>
              <input
                type="file"
                accept="image/gif,image/webp,video/mp4,image/png,image/jpeg"
                onChange={(e) => setCFile(e.target.files?.[0] ?? null)}
                className="mt-1.5 block w-full text-xs text-[#A1A1AA] file:mr-3 file:rounded-[10px] file:border-0 file:bg-[#242424] file:px-3 file:py-2 file:text-xs file:font-semibold file:text-[#F5F5F5]"
              />
            </div>
            {cFile&&<label className="text-sm"><input type="checkbox" required/> Confirmo que tenho direito de usar e compartilhar esta mídia com meus alunos.</label>}
            <div className="sm:col-span-2 flex flex-wrap items-center gap-3">
              <Button type="submit" loading={creating}>
                Salvar exercício
              </Button>
              {cMessage && (
                <p className="text-xs text-[#CDFA48]">{cMessage}</p>
              )}
            </div>
          </form>
        </Card>
      )}

      {/* Filtros reais */}
      <div className="space-y-3">
        <div className="grid gap-3 md:grid-cols-[1fr_200px_200px]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A1A1AA]" />
            <input
              type="search"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Buscar por nome, inglês ou apelido (ex: supino, serrote, pulley)..."
              className="min-h-[46px] w-full rounded-[12px] border border-white/10 bg-[#171717] pl-10 pr-4 text-sm text-[#F5F5F5] placeholder:text-[#71717A] focus:border-[#CDFA48] focus:outline-none"
            />
          </div>

          <select
            aria-label="Filtrar por grupo muscular"
            value={muscleGroupId}
            onChange={(e) => {
              setMuscleGroupId(e.target.value);
              setPage(1);
            }}
            className="min-h-[46px] rounded-[12px] border border-white/10 bg-[#171717] px-3 text-sm text-[#F5F5F5]"
          >
            <option value="">Todos os músculos</option>
            {muscles.map((m) => (
              <option key={m.id} value={m.id}>
                {m.namePt}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por equipamento"
            value={equipmentId}
            onChange={(e) => {
              setEquipmentId(e.target.value);
              setPage(1);
            }}
            className="min-h-[46px] rounded-[12px] border border-white/10 bg-[#171717] px-3 text-sm text-[#F5F5F5]"
          >
            <option value="">Todos equipamentos</option>
            {equipments.map((eq) => (
              <option key={eq.id} value={eq.id}>
                {eq.namePt}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: "all", label: "Biblioteca Completa" },
              { id: "global", label: "Globais (MIT)" },
              { id: "custom", label: "Meus Personalizados" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setScope(tab.id);
                setPage(1);
              }}
              className={`min-h-[40px] rounded-full px-4 text-xs font-semibold ${
                scope === tab.id
                  ? "bg-[#CDFA48] text-[#090909]"
                  : "border border-white/10 bg-[#171717] text-[#A1A1AA]"
              }`}
            >
              {tab.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              setMediaOnly((prev) => !prev);
              setPage(1);
            }}
            className={`min-h-[40px] rounded-full px-4 text-xs font-semibold transition-colors ${
              mediaOnly
                ? "bg-[#CDFA48] text-[#090909]"
                : "border border-[#CDFA48]/30 bg-[#171717] text-[#CDFA48]"
            }`}
          >
            Com demonstração 3D
          </button>
        </div>
      </div>

      {/* Lista Paginada */}
      {loading ? (
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Card key={i} className="h-44 animate-pulse" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <Card className="mt-5 p-8 text-center text-sm text-[#A1A1AA]">
          Nenhum exercício encontrado para os filtros atuais.
        </Card>
      ) : (
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((ex) => {
            const thumbUrl =
              ex.media?.find((m) => m.type === "IMAGE")?.url ??
              ex.media?.[0]?.url;
            return (
              <Link
                key={ex.id}
                href={`/personal/exercicios/${ex.id}`}
                className="group flex flex-col justify-between rounded-[18px] border border-white/[0.08] bg-[#171717] p-4 transition-colors hover:border-[#CDFA48]/40 hover:bg-[#242424]"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <Badge tone={ex.hasAuthorizedMedia ? "success" : "neutral"}>
                      {ex.hasAuthorizedMedia ? (
                        <>
                          <CheckCircle2 className="h-3 w-3" /> Demonstração 3D
                        </>
                      ) : (
                        <>
                          <ImageOff className="h-3 w-3" /> Sem mídia local
                        </>
                      )}
                    </Badge>
                    {ex.trainerId ? (
                      <Badge tone="accent">Exercício personalizado pelo profissional</Badge>
                    ) : ex.externalId ? (
                      <span className="font-mono text-[11px] text-[#71717A]">
                        #{ex.externalId}
                      </span>
                    ) : null}
                  </div>

                  <div className="mt-3 flex items-start gap-3">
                    {ex.hasAuthorizedMedia && thumbUrl && (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={thumbUrl}
                        alt={`Prévia de ${ex.namePt}`}
                        loading="lazy"
                        decoding="async"
                        className="h-14 w-14 shrink-0 rounded-[12px] bg-white object-contain p-1"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <h2 className="text-base font-semibold text-[#F5F5F5] group-hover:text-[#CDFA48]">
                        {ex.namePt}
                      </h2>
                      <p className="text-xs text-[#A1A1AA]">{ex.nameEn}</p>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-1.5">
                    <span className="rounded-full bg-[#242424] px-2.5 py-0.5 text-[11px] text-[#F5F5F5]">
                      {ex.primaryMuscle.namePt}
                    </span>
                    <span className="rounded-full bg-[#242424] px-2.5 py-0.5 text-[11px] text-[#A1A1AA]">
                      {ex.equipment.namePt}
                    </span>
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between text-xs text-[#A1A1AA]">
                  <span className="truncate">
                    {ex.targetMuscle ? `Alvo: ${ex.targetMuscle}` : "Ver instruções"}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#CDFA48]" />
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {/* Paginação */}
      {totalPages > 1 && (
        <div className="mt-6 flex items-center justify-between border-t border-white/[0.08] pt-4">
          <Button
            variant="secondary"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            <ChevronLeft className="h-4 w-4" />
            Anterior
          </Button>
          <span className="tabular-nums text-xs text-[#A1A1AA]">
            Página {page} de {totalPages}
          </span>
          <Button
            variant="secondary"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          >
            Próxima
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      )}
    </TrainerShell>
  );
}
