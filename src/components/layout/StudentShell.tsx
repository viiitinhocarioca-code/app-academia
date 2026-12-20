"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarCheck, Dumbbell, Footprints, Home, User } from "lucide-react";
import { WhatsAppFloatingButton } from "@/components/whatsapp/WhatsAppFloatingButton";

const NAV_ITEMS = [
  { href: "/app", label: "Início", icon: Home, exact: true },
  { href: "/app/rotina", label: "Rotina", icon: CalendarCheck, exact: false },
  { href: "/app/treinos", label: "Treinos", icon: Dumbbell, exact: false },
  { href: "/app/corrida", label: "Corrida", icon: Footprints, exact: false },
  { href: "/app/perfil", label: "Perfil", icon: User, exact: false },
];

export function StudentShell({
  children,
  hideBottomNav = false,
  header,
}: {
  children: React.ReactNode;
  hideBottomNav?: boolean;
  header?: React.ReactNode;
}) {
  const pathname = usePathname();

  return (
    <div className="min-h-dvh bg-[#090909] text-[#F5F5F5]">
      <div className="mx-auto flex min-h-dvh w-full max-w-[520px] flex-col border-x border-white/[0.04] bg-[#090909]">
        {header && (
          <header className="safe-top sticky top-0 z-30 border-b border-white/[0.06] bg-[#090909]/92 px-4 pb-3 pt-3 backdrop-blur-md">
            {header}
          </header>
        )}

        <main
          className={`flex-1 px-4 pt-4 ${
            hideBottomNav ? "pb-8" : "pb-28"
          }`}
        >
          {children}
        </main>

        {!hideBottomNav && <WhatsAppFloatingButton />}
        {!hideBottomNav && (
          <nav
            aria-label="Navegação principal do aluno"
            className="safe-bottom fixed bottom-0 left-1/2 z-40 w-full max-w-[520px] -translate-x-1/2 border-t border-white/[0.08] bg-[#171717]/95 px-2 pt-2 backdrop-blur-md"
          >
            <ul className="grid grid-cols-5 gap-1">
              {NAV_ITEMS.map((item) => {
                const isActive = item.exact
                  ? pathname === item.href
                  : pathname.startsWith(item.href);
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className={`flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-[14px] px-2 py-1.5 text-xs font-medium transition-colors ${
                        isActive
                          ? "bg-[#CDFA48]/12 text-[#CDFA48]"
                          : "text-[#A1A1AA] hover:text-[#F5F5F5]"
                      }`}
                    >
                      <Icon className="h-5 w-5" strokeWidth={isActive ? 2.4 : 1.8} />
                      <span>{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        )}
      </div>
    </div>
  );
}
