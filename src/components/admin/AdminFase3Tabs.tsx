"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Flag, Image as ImageIcon, ShieldAlert, Users } from "lucide-react";
import { Badge, Button, Card } from "@/components/ui/primitives";

interface ProfRow {
  id: string;
  approvalStatus: string;
  planTier: string;
  user: { name: string; email: string; isActive: boolean };
  businessName?: string;
  crn?: string | null;
  cref?: string | null;
}

interface ReportRow {
  id: string;
  reason: string;
  details: string | null;
  status: string;
  product: {
    id: string;
    name: string;
    moderationStatus: string;
    merchant: { businessName: string };
  };
  reporter: { name: string };
}

interface PipelinePayload {
  summary: {
    totalExercises: number;
    withApprovedImage: number;
    withApprovedAnimation: number;
    fullyCovered: number;
    pendingGeneration: number;
    pendingReview: number;
    rejected: number;
    coveragePercent: number;
  };
  exercises: Array<{
    id: string;
    namePt: string;
    nameEn: string;
    muscle: string;
    equipment: string;
    mediaPriority: number;
    hasApprovedImage: boolean;
    hasApprovedAnimation: boolean;
  }>;
}

export function AdminProfessionalsTab({
  onFeedback,
}: {
  onFeedback: (msg: string) => void;
}) {
  const [data, setData] = useState<{
    trainers: ProfRow[];
    nutritionists: ProfRow[];
    merchants: ProfRow[];
  } | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/professionals", { cache: "no-store" });
    if (res.ok) setData(await res.json());
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(id);
  }, [load]);

  async function updateStatus(
    modality: "TRAINER" | "NUTRITIONIST" | "MERCHANT",
    profileId: string,
    approvalStatus: "APPROVED" | "SUSPENDED" | "INACTIVE",
  ) {
    const res = await fetch("/api/admin/professionals", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ modality, profileId, approvalStatus }),
    });
    if (res.ok) {
      onFeedback(`Status atualizado para ${approvalStatus}.`);
      await load();
    }
  }

  if (!data) return <div className="h-32 animate-pulse rounded-[18px] bg-[#171717]" />;

  const groups: Array<{
    title: string;
    modality: "TRAINER" | "NUTRITIONIST" | "MERCHANT";
    rows: ProfRow[];
  }> = [
    { title: "Personal Trainers", modality: "TRAINER", rows: data.trainers },
    { title: "Nutricionistas", modality: "NUTRITIONIST", rows: data.nutritionists },
    { title: "Lojistas Parceiros", modality: "MERCHANT", rows: data.merchants },
  ];

  return (
    <div className="space-y-6">
      {groups.map((g) => (
        <Card key={g.modality} padding="lg" className="space-y-3">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-[#CDFA48]" />
            <h2 className="text-base font-semibold">
              {g.title} ({g.rows.length})
            </h2>
          </div>
          {g.rows.length === 0 ? (
            <p className="text-xs text-[#A1A1AA]">Nenhum cadastro nesta modalidade.</p>
          ) : (
            <div className="space-y-2.5">
              {g.rows.map((row) => (
                <div
                  key={row.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] bg-[#242424] px-3.5 py-3"
                >
                  <div>
                    <p className="text-sm font-semibold text-[#F5F5F5]">
                      {row.businessName ? `${row.businessName} (${row.user.name})` : row.user.name}
                    </p>
                    <p className="text-xs text-[#A1A1AA]">
                      {row.user.email} • Plano: {row.planTier}
                      {row.cref ? ` • CREF ${row.cref}` : ""}
                      {row.crn ? ` • CRN ${row.crn}` : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      tone={
                        row.approvalStatus === "APPROVED"
                          ? "success"
                          : row.approvalStatus === "PENDING"
                            ? "warning"
                            : "danger"
                      }
                    >
                      {row.approvalStatus}
                    </Badge>
                    {row.approvalStatus !== "APPROVED" && (
                      <Button
                        onClick={() => updateStatus(g.modality, row.id, "APPROVED")}
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        Aprovar
                      </Button>
                    )}
                    {row.approvalStatus === "APPROVED" && (
                      <Button
                        variant="danger"
                        onClick={() => updateStatus(g.modality, row.id, "SUSPENDED")}
                      >
                        Suspender
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      ))}
    </div>
  );
}

export function AdminModerationTab({
  onFeedback,
}: {
  onFeedback: (msg: string) => void;
}) {
  const [reports, setReports] = useState<ReportRow[]>([]);
  const [flagged, setFlagged] = useState<
    Array<{
      id: string;
      name: string;
      moderationStatus: string;
      merchant: { businessName: string };
    }>
  >([]);

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/moderation", { cache: "no-store" });
    if (res.ok) {
      const json = await res.json();
      setReports(json.reports ?? []);
      setFlagged(json.flaggedProducts ?? []);
    }
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(id);
  }, [load]);

  async function moderate(
    productId: string,
    status: "ACTIVE" | "FLAGGED" | "REMOVED",
    reportId?: string,
  ) {
    const res = await fetch("/api/admin/moderation", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ productId, status, reportId: reportId ?? null }),
    });
    if (res.ok) {
      onFeedback(`Produto moderado como ${status}.`);
      await load();
    }
  }

  return (
    <div className="space-y-6">
      <Card padding="lg" className="space-y-3">
        <div className="flex items-center gap-2">
          <Flag className="h-4 w-4 text-amber-300" />
          <h2 className="text-base font-semibold">Denúncias recebidas ({reports.length})</h2>
        </div>
        {reports.length === 0 ? (
          <p className="text-xs text-[#A1A1AA]">Nenhuma denúncia aberta.</p>
        ) : (
          <div className="space-y-2.5">
            {reports.map((r) => (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] bg-[#242424] px-3.5 py-3"
              >
                <div>
                  <p className="text-sm font-semibold">{r.product.name}</p>
                  <p className="text-xs text-[#A1A1AA]">
                    {r.product.merchant.businessName} • Motivo: {r.reason} (por {r.reporter.name})
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={r.status === "RESOLVED" ? "success" : "warning"}>
                    {r.status}
                  </Badge>
                  <Button
                    variant="secondary"
                    onClick={() => moderate(r.product.id, "ACTIVE", r.id)}
                  >
                    Manter ativo
                  </Button>
                  <Button
                    variant="danger"
                    onClick={() => moderate(r.product.id, "REMOVED", r.id)}
                  >
                    Remover
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {flagged.length > 0 && (
        <Card padding="lg" className="space-y-3">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-red-400" />
            <h2 className="text-base font-semibold">Fila preventiva ({flagged.length})</h2>
          </div>
          {flagged.map((p) => (
            <div
              key={p.id}
              className="flex items-center justify-between rounded-[12px] bg-[#242424] px-3.5 py-3"
            >
              <div>
                <p className="text-sm font-medium">{p.name}</p>
                <p className="text-xs text-[#A1A1AA]">{p.merchant.businessName}</p>
              </div>
              <Badge tone="warning">{p.moderationStatus}</Badge>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}

export function AdminPipelineTab() {
  const [data, setData] = useState<PipelinePayload | null>(null);

  useEffect(() => {
    fetch("/api/admin/exercise-pipeline", { cache: "no-store" })
      .then(async (res) => {
        if (res.ok) setData(await res.json());
      })
      .catch(() => {});
  }, []);

  if (!data) return <div className="h-32 animate-pulse rounded-[18px] bg-[#171717]" />;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card padding="md">
          <p className="text-xs text-[#A1A1AA]">Total de exercícios ativos</p>
          <p className="mt-1 text-2xl font-bold">{data.summary.totalExercises}</p>
        </Card>
        <Card padding="md">
          <p className="text-xs text-[#A1A1AA]">Imagens aprovadas</p>
          <p className="mt-1 text-2xl font-bold text-[#CDFA48]">
            {data.summary.withApprovedImage}
          </p>
        </Card>
        <Card padding="md">
          <p className="text-xs text-[#A1A1AA]">Animações aprovadas</p>
          <p className="mt-1 text-2xl font-bold text-[#CDFA48]">
            {data.summary.withApprovedAnimation}
          </p>
        </Card>
        <Card padding="md">
          <p className="text-xs text-[#A1A1AA]">Cobertura completa</p>
          <p className="mt-1 text-2xl font-bold">{data.summary.coveragePercent}%</p>
          <p className="text-[11px] text-[#A1A1AA]">
            {data.summary.pendingGeneration} pendentes
          </p>
        </Card>
      </div>

      <Card padding="lg" className="space-y-3">
        <div className="flex items-center gap-2">
          <ImageIcon className="h-4 w-4 text-[#CDFA48]" />
          <h2 className="text-base font-semibold">Fila prioritária (Top 40)</h2>
        </div>
        <div className="space-y-2">
          {data.exercises.map((ex) => (
            <div
              key={ex.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] bg-[#242424] px-3 py-2 text-xs"
            >
              <div>
                <p className="font-semibold text-[#F5F5F5]">{ex.namePt}</p>
                <p className="text-[#A1A1AA]">
                  {ex.nameEn} • {ex.muscle} • {ex.equipment} • P{ex.mediaPriority}
                </p>
              </div>
              <div className="flex gap-1.5">
                <Badge tone={ex.hasApprovedImage ? "success" : "neutral"}>
                  {ex.hasApprovedImage ? "IMG OK" : "Sem IMG"}
                </Badge>
                <Badge tone={ex.hasApprovedAnimation ? "success" : "warning"}>
                  {ex.hasApprovedAnimation ? "GIF OK" : "Sem GIF"}
                </Badge>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
