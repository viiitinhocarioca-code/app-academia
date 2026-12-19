"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Apple,
  ChevronDown,
  Dumbbell,
  Plus,
  ShieldCheck,
  Smartphone,
  Store,
} from "lucide-react";

interface MeResponse {
  user?: {
    role: string;
    name: string;
    availableWorkspaces?: Array<{
      role: string;
      label: string;
      href: string;
    }>;
    pendingProfiles?: Array<{
      modality: string;
      status: string;
    }>;
  };
}

const MODALITY_META: Record<
  string,
  { label: string; href: string; icon: React.ComponentType<{ className?: string }> }
> = {
  ADMIN: { label: "Admin", href: "/admin", icon: ShieldCheck },
  TRAINER: { label: "Personal Trainer", href: "/personal", icon: Dumbbell },
  NUTRITIONIST: { label: "Nutricionista", href: "/nutri", icon: Apple },
  MERCHANT: { label: "Lojista", href: "/lojista", icon: Store },
  STUDENT: { label: "App do Aluno", href: "/app", icon: Smartphone },
};

export function WorkspaceSwitcher() {
  const pathname = usePathname();
  const [me, setMe] = useState<MeResponse["user"] | null>(null);
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/me", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok || cancelled) return;
        const json = (await res.json()) as MeResponse;
        if (!cancelled && json.user) setMe(json.user);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  if (!me) return null;

  const approvedSet = new Set<string>(
    (me.availableWorkspaces ?? []).map((w) => w.role),
  );
  if (me.role === "ADMIN") approvedSet.add("ADMIN");
  const pendingList = me.pendingProfiles ?? [];
  const pendingModalities = new Set(pendingList.map((p) => p.modality));

  const workspaces = (me.availableWorkspaces ?? []).length > 0
    ? me.availableWorkspaces!
    : [
        {
          role: me.role,
          label: MODALITY_META[me.role]?.label ?? me.role,
          href: MODALITY_META[me.role]?.href ?? "/app",
        },
      ];

  const activeWorkspace =
    workspaces.find((w) => pathname.startsWith(w.href) && w.href !== "/app") ??
    workspaces.find((w) => pathname === w.href) ??
    workspaces[0];

  const missingModalities = (["TRAINER", "NUTRITIONIST", "MERCHANT"] as const).filter(
    (m) => !approvedSet.has(m) && !pendingModalities.has(m),
  );

  async function requestModality(modality: "TRAINER" | "NUTRITIONIST" | "MERCHANT") {
    setAdding(true);
    setMsg(null);
    try {
      const res = await fetch("/api/auth/add-modality", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          modality,
          businessName: modality === "MERCHANT" ? `${me?.name ?? "Loja"} Store` : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMsg(json.error ?? "Não foi possível solicitar o módulo.");
        return;
      }
      setMsg("Solicitação enviada! Aguarde aprovação administrativa.");
      const refreshed = await fetch("/api/auth/me", { cache: "no-store" });
      if (refreshed.ok) {
        const refJson = (await refreshed.json()) as MeResponse;
        if (refJson.user) setMe(refJson.user);
      }
    } finally {
      setAdding(false);
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-[12px] border border-white/10 bg-[#242424] px-3 text-left text-xs font-medium text-[#F5F5F5] transition-colors hover:border-[#CDFA48]/40"
      >
        <span className="truncate">{activeWorkspace?.label ?? "Ambiente"}</span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[#A1A1AA] transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
        <div className="absolute left-0 right-0 z-50 mt-2 rounded-[14px] border border-white/12 bg-[#171717] p-2 shadow-xl">
          <p className="px-2 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-[#A1A1AA]">
            Ambientes ativos
          </p>
          <div className="space-y-1">
            {workspaces.map((w) => {
              const Icon = MODALITY_META[w.role]?.icon ?? Smartphone;
              const isCurrent = activeWorkspace?.href === w.href;
              return (
                <Link
                  key={`${w.role}-${w.href}`}
                  href={w.href}
                  onClick={() => setOpen(false)}
                  className={`flex min-h-[40px] items-center gap-2.5 rounded-[10px] px-2.5 text-xs font-medium ${
                    isCurrent
                      ? "bg-[#CDFA48]/15 text-[#CDFA48]"
                      : "text-[#F5F5F5] hover:bg-[#242424]"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{w.label}</span>
                </Link>
              );
            })}
          </div>

          {pendingList.length > 0 && (
            <div className="mt-2 border-t border-white/[0.08] pt-2">
              <p className="px-2 pb-1 text-[11px] text-amber-300">
                Pendentes de aprovação:
              </p>
              {pendingList.map((p) => (
                <div
                  key={p.modality}
                  className="flex items-center justify-between rounded-[8px] px-2 py-1 text-[11px] text-[#A1A1AA]"
                >
                  <span>{MODALITY_META[p.modality]?.label ?? p.modality}</span>
                  <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] text-amber-300">
                    {p.status}
                  </span>
                </div>
              ))}
            </div>
          )}

          {missingModalities.length > 0 && (
            <div className="mt-2 border-t border-white/[0.08] pt-2">
              <p className="px-2 pb-1 text-[11px] text-[#A1A1AA]">
                Adicionar modalidade:
              </p>
              <div className="space-y-1">
                {missingModalities.map((m) => (
                  <button
                    key={m}
                    type="button"
                    disabled={adding}
                    onClick={() => requestModality(m)}
                    className="flex min-h-[36px] w-full items-center gap-2 rounded-[8px] px-2 text-left text-[11px] font-medium text-[#CDFA48] hover:bg-[#242424] disabled:opacity-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Solicitar {MODALITY_META[m].label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {msg && (
            <p className="mt-2 rounded-[8px] bg-[#242424] px-2 py-1.5 text-[11px] text-[#CDFA48]">
              {msg}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
