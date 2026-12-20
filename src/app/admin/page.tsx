"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Dumbbell,
  Image as ImageIcon,
  Languages,
  Lock,
  Plus,
  Search,
  ShieldCheck,
  Users,
  XCircle,
} from "lucide-react";
import { Badge, Button, Card, Input } from "@/components/ui/primitives";
import {
  AdminModerationTab,
  AdminPipelineTab,
  AdminProfessionalsTab,
} from "@/components/admin/AdminFase3Tabs";

interface AdminTrainerItem {
  id: string;
  userId: string;
  name: string;
  email: string;
  isActive: boolean;
  cref: string | null;
  brandName: string | null;
  activeStudentsCount: number;
  plansCount: number;
  createdAt: string;
}

interface AdminMediaItem {
  id: string;
  exerciseId: string;
  exerciseNamePt: string;
  exerciseNameEn: string;
  muscleGroup: string;
  equipment: string;
  type: "IMAGE" | "ANIMATION" | "VIDEO";
  url: string;
  format: string | null;
  fileSizeBytes: number | null;
  width: number | null;
  height: number | null;
  sourceName: string | null;
  licenseStatus: string;
  reviewStatus: "PENDING" | "APPROVED" | "REJECTED";
  isDistributable: boolean;
  isPrimary: boolean;
  referenceUrls: string[];
}

interface ExerciseSearchItem {
  id: string;
  namePt: string;
  nameEn: string;
  aliases: string[];
  description: string | null;
  translationReviewed: boolean;
  primaryMuscle: { namePt: string };
  equipment: { namePt: string };
}

type AdminTab =
  | "trainers"
  | "media"
  | "translations"
  | "multiprof"
  | "moderation"
  | "pipeline";

export default function AdminPortalPage() {
  const [tab, setTab] = useState<AdminTab>("trainers");
  const [needsAuth, setNeedsAuth] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [trainers, setTrainers] = useState<AdminTrainerItem[]>([]);
  const [tName, setTName] = useState("");
  const [tEmail, setTEmail] = useState("");
  const [tPassword, setTPassword] = useState("");
  const [tCref, setTCref] = useState("");
  const [tBrand, setTBrand] = useState("");
  const [creatingTrainer, setCreatingTrainer] = useState(false);

  const [mediaList, setMediaList] = useState<AdminMediaItem[]>([]);
  const [reviewingId, setReviewingId] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const [exercises, setExercises] = useState<ExerciseSearchItem[]>([]);
  const [editingExId, setEditingExId] = useState<string | null>(null);
  const [editNamePt, setEditNamePt] = useState("");
  const [editAliases, setEditAliases] = useState("");
  const [savingTranslation, setSavingTranslation] = useState(false);

  const loadAll = useCallback(async () => {
    setError(null);
    try {
      const [trRes, mdRes] = await Promise.all([
        fetch("/api/admin/trainers", { cache: "no-store" }),
        fetch("/api/admin/media?limit=60", { cache: "no-store" }),
      ]);
      if (trRes.status === 401 || trRes.status === 403) {
        setNeedsAuth(true);
        return;
      }
      if (!trRes.ok || !mdRes.ok) {
        setError("Erro ao carregar dados administrativos.");
        return;
      }
      const trJson = await trRes.json();
      const mdJson = await mdRes.json();
      setTrainers(trJson.trainers ?? []);
      setMediaList(mdJson.media ?? []);
      setNeedsAuth(false);
    } catch {
      setError("Falha de conexão com o servidor.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch("/api/admin/trainers", { cache: "no-store" }),
      fetch("/api/admin/media?limit=60", { cache: "no-store" }),
    ])
      .then(async ([trRes, mdRes]) => {
        if (cancelled) return;
        if (trRes.status === 401 || trRes.status === 403) {
          setNeedsAuth(true);
          return;
        }
        if (!trRes.ok || !mdRes.ok) {
          setError("Erro ao carregar dados administrativos.");
          return;
        }
        const trJson = await trRes.json();
        const mdJson = await mdRes.json();
        setTrainers(trJson.trainers ?? []);
        setMediaList(mdJson.media ?? []);
        setNeedsAuth(false);
      })
      .catch(() => {
        if (!cancelled) setError("Falha de conexão com o servidor.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleToggleUserActive(
    targetUserId: string,
    nextActive: boolean,
    displayName: string,
  ) {
    setError(null);
    setStatusMsg(null);
    const res = await fetch(`/api/admin/users/${targetUserId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: nextActive }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error ?? "Erro ao atualizar status da conta.");
      return;
    }
    setStatusMsg(
      `${displayName} ${nextActive ? "ativado" : "desativado (sessões revogadas)"} com sucesso.`,
    );
    await loadAll();
  }

  async function handleCreateTrainer(e: React.FormEvent) {
    e.preventDefault();
    if (creatingTrainer) return;
    setCreatingTrainer(true);
    setError(null);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/admin/trainers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: tName,
          email: tEmail,
          password: tPassword,
          cref: tCref || null,
          brandName: tBrand || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Erro ao criar personal trainer.");
        return;
      }
      setTName("");
      setTEmail("");
      setTPassword("");
      setTCref("");
      setTBrand("");
      setStatusMsg(`Personal ${json.trainer.name} cadastrado com sucesso.`);
      await loadAll();
    } finally {
      setCreatingTrainer(false);
    }
  }

  async function handleReviewMedia(
    mediaId: string,
    decision: "APPROVED" | "REJECTED",
    setAsPrimary: boolean,
  ) {
    if (reviewingId) return;
    setReviewingId(mediaId);
    setError(null);
    setStatusMsg(null);
    try {
      const res = await fetch(`/api/admin/media/${mediaId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, setAsPrimary }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Erro ao atualizar revisão da mídia.");
        return;
      }
      setStatusMsg(
        decision === "APPROVED"
          ? "Mídia aprovada e liberada para exibição no aplicativo."
          : "Mídia marcada como rejeitada e bloqueada.",
      );
      await loadAll();
    } finally {
      setReviewingId(null);
    }
  }

  async function handleSearchExercises(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const params = new URLSearchParams({ limit: "24" });
    if (query.trim()) params.set("q", query.trim());
    const res = await fetch(`/api/exercises?${params.toString()}`, {
      cache: "no-store",
    });
    if (res.ok) {
      const json = await res.json();
      setExercises(json.items ?? []);
    }
  }

  async function handleSaveTranslation(exerciseId: string) {
    if (savingTranslation) return;
    setSavingTranslation(true);
    setError(null);
    setStatusMsg(null);
    try {
      const aliases = editAliases
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await fetch(`/api/admin/exercises/${exerciseId}/translation`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          namePt: editNamePt.trim(),
          aliases,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Erro ao salvar tradução.");
        return;
      }
      setExercises((prev) =>
        prev.map((item) =>
          item.id === exerciseId
            ? {
                ...item,
                namePt: json.exercise.namePt,
                aliases: json.exercise.aliases,
                translationReviewed: true,
              }
            : item,
        ),
      );
      setEditingExId(null);
      setStatusMsg(`Tradução revisada salva: ${json.exercise.namePt}`);
    } finally {
      setSavingTranslation(false);
    }
  }

  return (
    <div className="min-h-dvh bg-[#090909] px-4 py-6 text-[#F5F5F5] sm:px-6">
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-[#CDFA48] text-[#090909]">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight">
                Painel Administrativo ApexFit
              </h1>
              <p className="text-xs text-[#A1A1AA]">
                Gestão de personais, revisão de traduções e aprovação de mídias
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link href="/admin/biomecanica" className="p-3 text-xs font-semibold text-[#CDFA48]">Revisão biomecânica</Link>
            <Link href="/admin/programas" className="inline-flex min-h-[42px] items-center rounded-xl border border-white/10 px-3 text-xs font-semibold text-[#CDFA48]">
              Revisar programas
            </Link>
            <Link
              href="/admin/financeiro"
              className="inline-flex min-h-[42px] items-center gap-2 rounded-[12px] bg-[#CDFA48] px-3.5 text-xs font-semibold text-[#090909]"
            >
              Financeiro SaaS (MRR/Planos)
            </Link>
            <Link
              href="/personal"
              className="inline-flex min-h-[42px] items-center gap-2 rounded-[12px] border border-white/10 bg-[#171717] px-3.5 text-xs font-medium text-[#F5F5F5]"
            >
              <Dumbbell className="h-4 w-4 text-[#CDFA48]" />
              Portal Personal
            </Link>
          </div>
        </header>

        {needsAuth ? (
          <Card padding="lg" className="border-[#CDFA48]/30">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <Lock className="mt-0.5 h-5 w-5 text-[#CDFA48]" />
                <div>
                  <h2 className="text-base font-semibold">
                    Acesso restrito ao Administrador
                  </h2>
                  <p className="mt-1 text-sm text-[#A1A1AA]">
                    Faça login com uma conta de perfil ADMIN para gerenciar personais, traduções e mídias.
                  </p>
                </div>
              </div>
              <Link
                href="/login"
                className="inline-flex min-h-[44px] items-center justify-center rounded-[12px] bg-[#CDFA48] px-5 text-sm font-semibold text-[#090909]"
              >
                Ir para Login
              </Link>
            </div>
          </Card>
        ) : loading ? (
          <div className="h-48 animate-pulse rounded-[18px] bg-[#171717]" />
        ) : (
          <>
            {error && (
              <div className="rounded-[14px] border border-red-400/30 bg-red-400/10 px-4 py-3 text-xs text-red-300">
                {error}
              </div>
            )}
            {statusMsg && (
              <div className="rounded-[14px] border border-emerald-400/30 bg-emerald-400/10 px-4 py-3 text-xs text-emerald-300">
                {statusMsg}
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <Button
                variant={tab === "trainers" ? "primary" : "secondary"}
                onClick={() => setTab("trainers")}
              >
                <Users className="h-4 w-4" />
                Personais ({trainers.length})
              </Button>
              <Button
                variant={tab === "media" ? "primary" : "secondary"}
                onClick={() => setTab("media")}
              >
                <ImageIcon className="h-4 w-4" />
                Revisão de Mídias ({mediaList.length})
              </Button>
              <Button
                variant={tab === "translations" ? "primary" : "secondary"}
                onClick={() => setTab("translations")}
              >
                <Languages className="h-4 w-4" />
                Traduções do Catálogo
              </Button>
              <Button
                variant={tab === "multiprof" ? "primary" : "secondary"}
                onClick={() => setTab("multiprof")}
              >
                <Users className="h-4 w-4" />
                Multiprofissional
              </Button>
              <Button
                variant={tab === "moderation" ? "primary" : "secondary"}
                onClick={() => setTab("moderation")}
              >
                <ShieldCheck className="h-4 w-4" />
                Moderação
              </Button>
              <Button
                variant={tab === "pipeline" ? "primary" : "secondary"}
                onClick={() => setTab("pipeline")}
              >
                <ImageIcon className="h-4 w-4" />
                Pipeline Visual
              </Button>
            </div>

            {tab === "trainers" && (
              <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
                <Card padding="lg">
                  <h2 className="text-base font-semibold">
                    Cadastrar Novo Personal Trainer
                  </h2>
                  <form onSubmit={handleCreateTrainer} className="mt-4 space-y-3">
                    <Input
                      label="Nome completo"
                      value={tName}
                      onChange={(e) => setTName(e.target.value)}
                      required
                    />
                    <Input
                      label="E-mail"
                      type="email"
                      value={tEmail}
                      onChange={(e) => setTEmail(e.target.value)}
                      required
                    />
                    <Input
                      label="Senha inicial"
                      type="password"
                      minLength={8}
                      value={tPassword}
                      onChange={(e) => setTPassword(e.target.value)}
                      required
                    />
                    <Input
                      label="CREF (opcional)"
                      value={tCref}
                      onChange={(e) => setTCref(e.target.value)}
                    />
                    <Input
                      label="Marca / Consultoria (opcional)"
                      value={tBrand}
                      onChange={(e) => setTBrand(e.target.value)}
                    />
                    <Button
                      type="submit"
                      variant="primary"
                      fullWidth
                      loading={creatingTrainer}
                    >
                      <Plus className="h-4 w-4" />
                      Criar Personal Trainer
                    </Button>
                  </form>
                </Card>

                <Card padding="lg" className="space-y-3">
                  <h2 className="text-base font-semibold">
                    Personais Cadastrados
                  </h2>
                  <div className="space-y-2.5">
                    {trainers.map((t) => (
                      <div
                        key={t.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] bg-[#242424] px-4 py-3"
                      >
                        <div>
                          <p className="text-sm font-semibold text-[#F5F5F5]">
                            {t.name}
                          </p>
                          <p className="text-xs text-[#A1A1AA]">
                            {t.email}
                            {t.cref ? ` · CREF ${t.cref}` : ""}
                            {t.brandName ? ` · ${t.brandName}` : ""}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 text-xs tabular-nums">
                          <Badge tone={t.isActive ? "success" : "danger"}>
                            {t.isActive ? "Ativo" : "Inativo"}
                          </Badge>
                          <Badge tone="neutral">
                            {t.activeStudentsCount} alunos ativos
                          </Badge>
                          <Badge tone="accent">{t.plansCount} fichas</Badge>
                          <Button
                            type="button"
                            variant={t.isActive ? "danger" : "secondary"}
                            onClick={() =>
                              void handleToggleUserActive(
                                t.userId,
                                !t.isActive,
                                t.name,
                              )
                            }
                          >
                            {t.isActive ? "Desativar" : "Reativar"}
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </Card>
              </div>
            )}

            {tab === "media" && (
              <Card padding="lg" className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold">
                      Mídias Originais / Licenciadas para Aprovação
                    </h2>
                    <p className="text-xs text-[#A1A1AA]">
                      Mídias externas não licenciadas (Gym visual) permanecem bloqueadas e fora desta fila.
                    </p>
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  {mediaList.map((m) => (
                    <div
                      key={m.id}
                      className="flex flex-col justify-between gap-3 rounded-[16px] border border-white/[0.08] bg-[#242424] p-4"
                    >
                      <div className="flex gap-3">
                        <div className="h-24 w-24 shrink-0 overflow-hidden rounded-[12px] bg-[#FFFFFF]">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={m.url}
                            alt={m.exerciseNamePt}
                            className="h-full w-full object-contain"
                          />
                        </div>
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap gap-1.5">
                            <Badge
                              tone={
                                m.reviewStatus === "APPROVED"
                                  ? "success"
                                  : m.reviewStatus === "REJECTED"
                                    ? "danger"
                                    : "warning"
                              }
                            >
                              {m.reviewStatus}
                            </Badge>
                            <Badge tone="neutral">{m.type}</Badge>
                            {m.isPrimary && <Badge tone="accent">Principal</Badge>}
                          </div>
                          <p className="truncate text-sm font-semibold text-[#F5F5F5]">
                            {m.exerciseNamePt}
                          </p>
                          <p className="text-xs text-[#A1A1AA]">
                            {m.muscleGroup} · {m.equipment} ·{" "}
                            {m.fileSizeBytes
                              ? `${Math.round(m.fileSizeBytes / 1024)} KB`
                              : m.format}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <Button
                          variant="primary"
                          className="min-h-[38px] text-xs"
                          loading={reviewingId === m.id}
                          onClick={() =>
                            handleReviewMedia(m.id, "APPROVED", m.type === "ANIMATION")
                          }
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Aprovar e liberar
                        </Button>
                        <Button
                          variant="danger"
                          className="min-h-[38px] text-xs"
                          loading={reviewingId === m.id}
                          onClick={() => handleReviewMedia(m.id, "REJECTED", false)}
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Rejeitar
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            )}

            {tab === "translations" && (
              <Card padding="lg" className="space-y-4">
                <form onSubmit={handleSearchExercises} className="flex gap-2">
                  <div className="flex-1">
                    <Input
                      placeholder="Buscar exercício em PT-BR ou inglês..."
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                    />
                  </div>
                  <Button type="submit" variant="primary">
                    <Search className="h-4 w-4" />
                    Buscar
                  </Button>
                </form>

                {exercises.length === 0 ? (
                  <p className="text-xs text-[#A1A1AA]">
                    Faça uma busca acima para revisar nomes e apelidos populares na biblioteca.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {exercises.map((ex) => (
                      <div
                        key={ex.id}
                        className="rounded-[14px] bg-[#242424] p-3.5 text-xs"
                      >
                        {editingExId === ex.id ? (
                          <div className="space-y-2.5">
                            <Input
                              label="Nome em Português (PT-BR)"
                              value={editNamePt}
                              onChange={(e) => setEditNamePt(e.target.value)}
                            />
                            <Input
                              label="Apelidos separados por vírgula"
                              value={editAliases}
                              onChange={(e) => setEditAliases(e.target.value)}
                            />
                            <div className="flex gap-2">
                              <Button
                                variant="primary"
                                loading={savingTranslation}
                                onClick={() => handleSaveTranslation(ex.id)}
                              >
                                Salvar revisão
                              </Button>
                              <Button
                                variant="secondary"
                                onClick={() => setEditingExId(null)}
                              >
                                Cancelar
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-2">
                                <p className="text-sm font-semibold text-[#F5F5F5]">
                                  {ex.namePt}
                                </p>
                                {ex.translationReviewed && (
                                  <Badge tone="success">Revisado</Badge>
                                )}
                              </div>
                              <p className="text-[#A1A1AA]">
                                EN: {ex.nameEn} · {ex.primaryMuscle.namePt} ·{" "}
                                {ex.equipment.namePt}
                              </p>
                            </div>
                            <Button
                              variant="secondary"
                              onClick={() => {
                                setEditingExId(ex.id);
                                setEditNamePt(ex.namePt);
                                setEditAliases(ex.aliases.join(", "));
                              }}
                            >
                              Editar tradução
                            </Button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            )}

            {tab === "multiprof" && (
              <AdminProfessionalsTab onFeedback={(m) => setStatusMsg(m)} />
            )}
            {tab === "moderation" && (
              <AdminModerationTab onFeedback={(m) => setStatusMsg(m)} />
            )}
            {tab === "pipeline" && <AdminPipelineTab />}
          </>
        )}
      </div>
    </div>
  );
}
