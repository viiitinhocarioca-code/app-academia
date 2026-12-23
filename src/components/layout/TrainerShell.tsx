"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ClipboardList,
  ClipboardPlus,
  Dumbbell,
  Footprints,
  HeartHandshake,
  LayoutDashboard,
  Palette,
  Smartphone,
  Users,
} from "lucide-react";
import { DEMO_MODE } from "@/lib/demo";
import { ProNotificationBell } from "./ProNotificationBell";
import { WorkspaceSwitcher } from "./WorkspaceSwitcher";

const ALL_NAV = [
  { href: "/personal", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { href: "/personal/alunos", label: "Alunos", icon: Users, exact: false },
  { href: "/personal/corrida", label: "Corrida Pro", icon: Footprints, exact: false },
  { href: "/personal/retencao", label: "Retenção", icon: HeartHandshake, exact: false },
  { href: "/personal/exercicios", label: "Exercícios", icon: Dumbbell, exact: false },
  { href: "/personal/modelos", label: "Modelos", icon: ClipboardList, exact: false },
  { href: "/personal/fichas/nova", label: "Nova Ficha", icon: ClipboardPlus, exact: false },
];

const DEMO_NAV = ["/personal/alunos", "/personal/exercicios", "/personal/fichas/nova"];
const TRAINER_NAV = DEMO_MODE
  ? ALL_NAV.filter((item) => DEMO_NAV.includes(item.href))
  : ALL_NAV;

export function TrainerShell({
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
      {/* Sidebar Desktop */}
      <aside className="hidden border-r border-white/[0.08] bg-[#171717] p-5 lg:flex lg:flex-col lg:justify-between">
        <div className="space-y-6">
          <Link href="/" className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-[#CDFA48] font-bold text-[#090909]">
              A
            </div>
            <div>
              <p className="text-sm font-semibold text-[#F5F5F5]">ApexFit Pro</p>
              <p className="text-xs text-[#A1A1AA]">Portal do Personal</p>
            </div>
          </Link>

          {!DEMO_MODE && <WorkspaceSwitcher />}

          <nav aria-label="Menu do Personal Trainer" className="space-y-1.5">
            {TRAINER_NAV.map((item) => {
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
          className={DEMO_MODE ? undefined : "space-y-1.5 border-t border-white/[0.08] pt-4"}
        >
          <Link
            href="/personal/academias"
            className="flex min-h-[40px] items-center gap-2.5 rounded-[12px] px-3 text-xs font-medium text-[#A1A1AA] hover:bg-[#242424] hover:text-[#F5F5F5]"
          >
            <span>Academias &amp; Substituições</span>
          </Link>
          <Link
            href="/personal/programas"
            className="flex min-h-[40px] items-center gap-2.5 rounded-[12px] px-3 text-xs font-medium text-[#A1A1AA] hover:bg-[#242424] hover:text-[#F5F5F5]"
          >
            <span>Programas Prontos</span>
          </Link>
          <Link
            href="/personal/periodizacao"
            className="flex min-h-[40px] items-center gap-2.5 rounded-[12px] px-3 text-xs font-medium text-[#A1A1AA] hover:bg-[#242424] hover:text-[#F5F5F5]"
          >
            <span>Periodização</span>
          </Link>
          <Link
            href="/personal/importar"
            className="flex min-h-[40px] items-center gap-2.5 rounded-[12px] px-3 text-xs font-medium text-[#A1A1AA] hover:bg-[#242424] hover:text-[#F5F5F5]"
          >
            <span>Importar Dados</span>
          </Link>
          <Link
            href="/personal/consultoria"
            className="flex min-h-[40px] items-center gap-2.5 rounded-[12px] px-3 text-xs font-medium text-[#A1A1AA] hover:bg-[#242424] hover:text-[#F5F5F5]"
          >
            <span>Financeiro Consultoria</span>
          </Link>
          <Link
            href="/personal/leads"
            className="flex min-h-[40px] items-center gap-2.5 rounded-[12px] px-3 text-xs font-medium text-[#A1A1AA] hover:bg-[#242424] hover:text-[#F5F5F5]"
          >
            <span>Marketplace &amp; Leads</span>
          </Link>
          <Link
            href="/personal/eventos"
            className="flex min-h-[40px] items-center gap-2.5 rounded-[12px] px-3 text-xs font-medium text-[#A1A1AA] hover:bg-[#242424] hover:text-[#F5F5F5]"
          >
            <span>Eventos Esportivos</span>
          </Link>
          <Link
            href="/mensagens"
            className="flex min-h-[40px] items-center gap-2.5 rounded-[12px] px-3 text-xs font-medium text-[#A1A1AA] hover:bg-[#242424] hover:text-[#F5F5F5]"
          >
            <span>Mensagens Privadas</span>
          </Link>
          <Link
            href="/financeiro"
            className="flex min-h-[40px] items-center gap-2.5 rounded-[12px] px-3 text-xs font-medium text-[#CDFA48] hover:bg-[#242424]"
          >
            <span>Financeiro &amp; Plano</span>
          </Link>
          <Link
            href="/indicacoes"
            className="flex min-h-[40px] items-center gap-2.5 rounded-[12px] px-3 text-xs font-medium text-[#A1A1AA] hover:bg-[#242424] hover:text-[#F5F5F5]"
          >
            <span>Indicações</span>
          </Link>
          <Link
            href="/academia"
            className="flex min-h-[40px] items-center gap-2.5 rounded-[12px] px-3 text-xs font-medium text-[#A1A1AA] hover:bg-[#242424] hover:text-[#F5F5F5]"
          >
            <span>Academia / White Label</span>
          </Link>
          <Link
            href="/app"
            className="flex min-h-[44px] items-center gap-2.5 rounded-[12px] px-3 text-xs font-medium text-[#A1A1AA] hover:bg-[#242424] hover:text-[#F5F5F5]"
          >
            <Smartphone className="h-4 w-4 text-[#CDFA48]" />
            <span>Ver App do Aluno</span>
          </Link>
          <Link
            href="/design-system"
            className="flex min-h-[44px] items-center gap-2.5 rounded-[12px] px-3 text-xs font-medium text-[#A1A1AA] hover:bg-[#242424] hover:text-[#F5F5F5]"
          >
            <Palette className="h-4 w-4" />
            <span>Design System</span>
          </Link>
        </div>
      </aside>

      {/* Conteúdo Principal */}
      <div className="flex min-h-dvh flex-col">
        <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#090909]/92 px-4 py-4 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-[#F5F5F5] sm:text-2xl">
                {title}
              </h1>
              {subtitle && (
                <p className="mt-0.5 text-sm text-[#A1A1AA]">{subtitle}</p>
              )}
            </div>
            <div className="flex items-center gap-2">
              {action}
              <ProNotificationBell />
              <Link
                href="/app"
                hidden={DEMO_MODE}
                className={DEMO_MODE ? undefined : "inline-flex min-h-[44px] items-center gap-2 rounded-[12px] border border-white/10 bg-[#171717] px-3 text-xs font-medium text-[#F5F5F5] hover:bg-[#242424] lg:hidden"}
              >
                <Smartphone className="h-4 w-4 text-[#CDFA48]" />
                <span>Aluno</span>
              </Link>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 pb-24 sm:px-6 lg:px-8 lg:pb-10">
          {children}
        </main>

        {/* Navegação Mobile Inferior */}
        <nav
          aria-label="Navegação mobile do Personal"
          className="safe-bottom fixed bottom-0 left-0 right-0 z-40 border-t border-white/[0.08] bg-[#171717]/95 px-1.5 pt-2 backdrop-blur-md lg:hidden"
        >
          <ul
            className="grid gap-0.5"
            style={{ gridTemplateColumns: `repeat(${TRAINER_NAV.length}, minmax(0, 1fr))` }}
          >
            {TRAINER_NAV.map((item) => {
              const isActive = item.exact
                ? pathname === item.href
                : pathname.startsWith(item.href);
              const Icon = item.icon;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className={`flex min-h-[50px] flex-col items-center justify-center gap-1 rounded-[12px] px-1 text-[10px] font-medium transition-colors ${
                      isActive
                        ? "bg-[#CDFA48]/12 text-[#CDFA48]"
                        : "text-[#A1A1AA]"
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
