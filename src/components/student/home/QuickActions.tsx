"use client";

import Link from "next/link";
import { Apple, Calendar, Droplet, Trophy } from "lucide-react";

const QUICK_ACTIONS = [
  { href: "/app/rotina", label: "Rotina", ariaLabel: "Abrir minha rotina", icon: Calendar },
  { href: "/app/hidratacao", label: "Água", ariaLabel: "Registrar água", icon: Droplet },
  { href: "/app/alimentacao", label: "Nutrição", ariaLabel: "Abrir nutrição e alimentação", icon: Apple },
  { href: "/app/conquistas", label: "Conquistas", ariaLabel: "Ver conquistas e medalhas", icon: Trophy },
] as const;

export function QuickActions() {
  return (
    <section aria-label="Atalhos rápidos" className="grid grid-cols-4 gap-2">
      {QUICK_ACTIONS.map((item) => {
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-label={item.ariaLabel}
            className="group flex flex-col items-center gap-2 rounded-[14px] py-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#CBEA77]"
          >
            <span className="flex h-[52px] w-[52px] items-center justify-center rounded-full border border-[#2D302D] bg-[#1C1E1D] text-[#F5F5F5] transition-colors group-hover:border-[#CBEA77]/45 group-hover:bg-[#222422] sm:h-14 sm:w-14">
              <Icon className="h-5 w-5" strokeWidth={1.75} />
            </span>
            <span className="truncate text-[11px] font-medium text-[#E4E4E7] sm:text-xs">
              {item.label}
            </span>
          </Link>
        );
      })}
    </section>
  );
}
