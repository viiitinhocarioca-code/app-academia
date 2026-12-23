"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Apple,
  CalendarDays,
  ClipboardPlus,
  HeartHandshake,
  LayoutDashboard,
  Users,
  Utensils,
} from "lucide-react";
import { DEMO_MODE } from "@/lib/demo";
import { ProNotificationBell } from "./ProNotificationBell";
import { WorkspaceSwitcher } from "./WorkspaceSwitcher";

const ALL_NAV = [
  { href: "/nutri", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { href: "/nutri/pacientes", label: "Pacientes", icon: Users, exact: false },
  { href: "/nutri/alimentos", label: "Alimentos", icon: Apple, exact: false },
  { href: "/nutri/planos/novo", label: "Novo Plano", icon: ClipboardPlus, exact: false },
  { href: "/nutri/agenda", label: "Agenda", icon: CalendarDays, exact: false },
  { href: "/nutri/retencao", label: "Retenção", icon: HeartHandshake, exact: false },
];

const DEMO_NAV = ["/nutri/pacientes", "/nutri/alimentos", "/nutri/planos/novo"];
const NUTRI_NAV = DEMO_MODE
  ? ALL_NAV.filter((item) => DEMO_NAV.includes(item.href))
  : ALL_NAV;

export function NutritionistShell({
  title,
  subtitle,
  action,
  children,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  return (
    <div className="min-h-dvh bg-[#090909] text-[#F5F5F5] lg:grid lg:grid-cols-[248px_1fr]">
      <aside className="hidden border-r border-white/[0.08] bg-[#171717] p-5 lg:flex lg:flex-col lg:justify-between">
        <div className="space-y-5">
          <Link href="/nutri" className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-[#CDFA48] text-[#090909]">
              <Utensils className="h-5 w-5" strokeWidth={2.3} />
            </div>
            <div>
              <p className="text-sm font-semibold text-[#F5F5F5]">ApexFit Nutri</p>
              <p className="text-xs text-[#A1A1AA]">Painel do Nutricionista</p>
            </div>
          </Link>

          {!DEMO_MODE && <WorkspaceSwitcher />}

          <nav aria-label="Menu do Nutricionista" className="space-y-1.5">
            {NUTRI_NAV.map((item) => {
              const isActive = item.exact
                ? pathname === item.href
                : pathname.startsWith(item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex min-h-[46px] items-center gap-3 rounded-[12px] px-3.5 text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-[#CDFA48] font-semibold text-[#090909]"
                      : "text-[#A1A1AA] hover:bg-[#242424] hover:text-[#F5F5F5]"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div
          hidden={DEMO_MODE}
          className={DEMO_MODE ? undefined : "space-y-2 border-t border-white/[0.08] pt-3"}
        >
          <Link className="block p-3 text-xs" href="/nutri/importar">Importar pacientes e planos</Link>
          <Link
            href="/nutri/consultoria"
            className="flex min-h-[38px] items-center rounded-[10px] px-3 text-xs font-medium text-[#A1A1AA] hover:bg-[#242424] hover:text-[#F5F5F5]"
          >
            Financeiro Consultoria
          </Link>
          <p className="text-[11px] leading-relaxed text-[#A1A1AA]">
            Cálculos nutricionais 100% determinísticos baseados em TACO 4ª ed. e prescrição profissional.
          </p>
        </div>
      </aside>

      <div className="flex min-h-dvh flex-col">
        <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#090909]/92 px-4 py-4 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-[#F5F5F5] sm:text-2xl">
                {title}
              </h1>
              {subtitle && <p className="mt-0.5 text-sm text-[#A1A1AA]">{subtitle}</p>}
            </div>
            <div className="flex items-center gap-2">
              {action}
              <ProNotificationBell />
              {!DEMO_MODE && (
                <div className="w-40 lg:hidden">
                  <WorkspaceSwitcher />
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 pb-24 sm:px-6 lg:px-8 lg:pb-10">
          {children}
        </main>

        <nav
          aria-label="Navegação mobile do Nutricionista"
          className="safe-bottom fixed bottom-0 left-0 right-0 z-40 border-t border-white/[0.08] bg-[#171717]/95 px-1.5 pt-2 backdrop-blur-md lg:hidden"
        >
          <ul
            className="grid gap-1"
            style={{ gridTemplateColumns: `repeat(${NUTRI_NAV.length}, minmax(0, 1fr))` }}
          >
            {NUTRI_NAV.map((item) => {
              const isActive = item.exact
                ? pathname === item.href
                : pathname.startsWith(item.href);
              const Icon = item.icon;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className={`flex min-h-[50px] flex-col items-center justify-center gap-1 rounded-[12px] px-1 text-[10px] font-medium transition-colors ${
                      isActive ? "bg-[#CDFA48]/12 text-[#CDFA48]" : "text-[#A1A1AA]"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span className="truncate">{item.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>
    </div>
  );
}
