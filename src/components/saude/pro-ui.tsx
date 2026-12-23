"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ClipboardList, Inbox, LayoutDashboard, LogOut, Stethoscope } from "lucide-react";
import { ApiError } from "@/components/saude/ui";

/** Cliente da API profissional. */
export async function proApi<T>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {};
  let res: Response;
  try {
    res = await fetch(`/api/pro/saude/${path}`, {
      cache: "no-store",
      ...rest,
      headers: { ...(json !== undefined ? { "Content-Type": "application/json" } : {}), ...rest.headers },
      body: json !== undefined ? JSON.stringify(json) : rest.body,
    });
  } catch {
    throw new ApiError("Sem conexão.", 0, "OFFLINE");
  }
  const body = (await res.json().catch(() => ({}))) as { error?: string; code?: string; issues?: Array<{ message: string }> };
  if (!res.ok) throw new ApiError(body.issues?.[0]?.message ?? body.error ?? "Não foi possível concluir.", res.status, body.code);
  return body as T;
}

export function useProResource<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(path !== null);
  const seq = useRef(0);
  const load = useCallback(async () => {
    if (path === null) return;
    const mine = ++seq.current;
    setLoading(true);
    setError(null);
    try {
      const r = await proApi<T>(path);
      if (mine === seq.current) setData(r);
    } catch (e) {
      if (mine === seq.current) setError(e instanceof ApiError ? e : new ApiError("Erro inesperado.", 0));
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  }, [path]);
  useEffect(() => {
    const id = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(id);
  }, [load]);
  return { data, error, loading, reload: load };
}

const NAV = [
  { href: "/saude-pro", label: "Painel", icon: LayoutDashboard },
  { href: "/saude-pro/feedback", label: "Feedbacks", icon: Inbox },
  { href: "/saude-pro/programas", label: "Programas", icon: ClipboardList },
  { href: "/saude-pro/perfil", label: "Registro profissional", icon: Stethoscope },
];

/** Layout do painel: barra lateral no desktop, abas no topo no celular/tablet. */
export function ProShell({ title, subtitle, children, actions }: { title: string; subtitle?: string; children: ReactNode; actions?: ReactNode }) {
  const pathname = usePathname();
  return (
    <div className="min-h-dvh bg-[#101211] text-[#F3F5F1]">
      <div className="mx-auto flex w-full max-w-[1280px]">
        <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-[#2C322E] p-4 lg:flex">
          <p className="mb-6 text-[18px] font-bold">
            Minha saúde <span className="text-[#CDEF7F]">Pro</span>
          </p>
          <nav className="space-y-1" aria-label="Painel profissional">
            {NAV.map((n) => {
              const active = n.href === "/saude-pro" ? pathname === n.href : pathname.startsWith(n.href);
              const Icon = n.icon;
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-[14px] font-semibold ${active ? "bg-[#CDEF7F] text-[#101211]" : "text-[#A7ADA7] hover:bg-[#191D1B]"}`}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                  {n.label}
                </Link>
              );
            })}
          </nav>
          <Link href="/app" className="mt-auto flex min-h-[44px] items-center gap-2 text-[13px] text-[#A7ADA7]">
            <LogOut className="h-4 w-4" aria-hidden="true" /> Voltar ao app
          </Link>
        </aside>
        <main className="min-w-0 flex-1 px-4 pb-16 pt-4 lg:px-8 lg:pt-8">
          <nav className="-mx-4 mb-4 flex gap-2 overflow-x-auto border-b border-[#2C322E] px-4 pb-3 lg:hidden" aria-label="Painel profissional">
            {NAV.map((n) => {
              const active = n.href === "/saude-pro" ? pathname === n.href : pathname.startsWith(n.href);
              return (
                <Link key={n.href} href={n.href} className={`min-h-[40px] shrink-0 rounded-full border px-4 py-2 text-[13px] font-semibold ${active ? "border-[#CDEF7F] bg-[#CDEF7F] text-[#101211]" : "border-[#2C322E] text-[#A7ADA7]"}`}>
                  {n.label}
                </Link>
              );
            })}
          </nav>
          <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <div className="min-w-0">
              <h1 className="text-[26px] font-bold leading-tight">{title}</h1>
              {subtitle && <p className="text-[14px] text-[#A7ADA7]">{subtitle}</p>}
            </div>
            {actions}
          </header>
          {children}
        </main>
      </div>
    </div>
  );
}

export function Kpi({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="rounded-2xl border border-[#2C322E] bg-[#191D1B] p-4">
      <p className="text-[13px] text-[#A7ADA7]">{label}</p>
      <p className="mt-1 text-[26px] font-bold tabular-nums">{value}</p>
      {hint && <p className="text-[12px] text-[#A7ADA7]">{hint}</p>}
    </div>
  );
}
