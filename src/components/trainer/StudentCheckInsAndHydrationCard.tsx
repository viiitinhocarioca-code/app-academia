"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Droplets, HeartPulse, Save } from "lucide-react";
import { Badge, Button, Card, Input } from "@/components/ui/primitives";
import type { TrainerCheckInDTO } from "@/modules/routine/service";

interface StudentCheckInsAndHydrationCardProps {
  studentId: string;
}

export function StudentCheckInsAndHydrationCard({
  studentId,
}: StudentCheckInsAndHydrationCardProps) {
  const [checkIns, setCheckIns] = useState<TrainerCheckInDTO[]>([]);
  const [dailyTargetMl, setDailyTargetMl] = useState("2500");
  const [todayWater, setTodayWater] = useState<{
    todayTotalMl: number;
    todayPercent: number;
    goalMetPercent: number;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [ciRes, hydRes] = await Promise.all([
        fetch(`/api/trainer/students/${studentId}/checkins`, { cache: "no-store" }),
        fetch(`/api/trainer/students/${studentId}/hydration-goal`, { cache: "no-store" }),
      ]);
      if (ciRes.ok) {
        const ciJson = (await ciRes.json()) as { checkIns: TrainerCheckInDTO[] };
        setCheckIns(ciJson.checkIns);
      }
      if (hydRes.ok) {
        const hJson = (await hydRes.json()) as {
          dailyTargetMl: number;
          todayTotalMl: number;
          todayPercent: number;
          weeklyStats: { goalMetPercent: number };
        };
        setDailyTargetMl(String(hJson.dailyTargetMl));
        setTodayWater({
          todayTotalMl: hJson.todayTotalMl,
          todayPercent: hJson.todayPercent,
          goalMetPercent: hJson.weeklyStats.goalMetPercent,
        });
      }
    } catch {
      // ignora erro temporário
    }
  }, [studentId]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(id);
  }, [load]);

  async function handleSaveTarget(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/trainer/students/${studentId}/hydration-goal`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dailyTargetMl: Math.max(500, Math.min(8000, Number(dailyTargetMl) || 2500)),
        }),
      });
      if (res.ok) {
        setMessage("Meta diária de hidratação atualizada.");
        await load();
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Meta de Hidratação configurável pelo personal */}
      <Card padding="lg" className="space-y-3 border-sky-400/20">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-semibold text-[#F5F5F5]">
            <Droplets className="h-4 w-4 text-sky-400" />
            Meta diária de hidratação
          </h2>
          {todayWater && (
            <Badge tone="neutral">
              Hoje: {todayWater.todayTotalMl} ml ({todayWater.todayPercent}%)
            </Badge>
          )}
        </div>
        <form onSubmit={handleSaveTarget} className="flex flex-wrap items-end gap-2">
          <div className="min-w-[160px] flex-1">
            <Input
              label="Meta definida pelo profissional (ml)"
              type="number"
              min={500}
              max={8000}
              value={dailyTargetMl}
              onChange={(e) => setDailyTargetMl(e.target.value)}
            />
          </div>
          <Button type="submit" loading={saving}>
            <Save className="h-4 w-4" />
            Salvar meta
          </Button>
        </form>
        {message && <p className="text-xs text-emerald-300">{message}</p>}
        <p className="text-[11px] text-[#A1A1AA]">
          Definida manualmente pelo profissional (sem recomendações clínicas automáticas).
          {todayWater ? ` Taxa semanal de cumprimento: ${todayWater.goalMetPercent}%.` : ""}
        </p>
      </Card>

      {/* Check-ins compartilhados */}
      <Card padding="lg" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-base font-semibold text-[#F5F5F5]">
            <HeartPulse className="h-4 w-4 text-emerald-400" />
            Check-ins diários compartilhados
          </h2>
          <Badge tone="neutral">{checkIns.length} registro(s)</Badge>
        </div>

        {checkIns.length === 0 ? (
          <p className="text-xs text-[#A1A1AA]">
            Nenhum check-in compartilhado pelo aluno até o momento.
          </p>
        ) : (
          <div className="space-y-2">
            {checkIns.slice(0, 7).map((ci) => (
              <div
                key={ci.id}
                className="rounded-xl border border-white/8 bg-[#090909] p-3 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#F5F5F5]">{ci.localDate}</span>
                  <span className="text-[#CDFA48]">
                    Disposição {ci.energyLevel}/5 · Recuperação {ci.muscleRecovery}/5
                  </span>
                </div>
                <p className="mt-1 text-[#A1A1AA]">
                  Humor {ci.mood}/5 · {ci.sleepQuality === null ? "Sono não liberado" : `Sono ${ci.sleepHours ?? "—"}h (${ci.sleepQuality}/5)`} ·
                  Cansaço {ci.fatigueLevel}/5 · Motivação {ci.motivationLevel}/5
                </p>
                {ci.notes && <p className="mt-1 text-[#D4D4D8]">{ci.notes}</p>}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
