"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Calendar,
  HeartHandshake,
  ChevronRight,
  HeartPulse,
  MapPin,
  MessageCircle,
  QrCode,
  Scale,
  ShoppingCart,
  Users,
} from "lucide-react";

const EXPLORE_ITEMS = [
  { href: "/app/evolucao-corporal", label: "Corporal", icon: Scale },
  { href: "/app/forca", label: "Força", icon: HeartPulse },
  { href: "/app/produtos", label: "Produtos", icon: ShoppingCart },
  { href: "/app/academias", label: "Academias", icon: MapPin },
  { href: "/app/clube", label: "Clube & QR", icon: QrCode },
  { href: "/app/eventos", label: "Eventos", icon: Calendar },
  { href: "/app/mensagens", label: "Mensagens", icon: MessageCircle },
  { href: "/profissionais", label: "Profissionais", icon: Users },
] as const;

/** Minha saúde aparece só quando o aluno mantém o módulo visível (padrão: visível). */
function useHealthModuleVisible(): boolean {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    let cancelled = false;
    fetch("/api/student/saude/modulo", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { enabled?: boolean } | null) => {
        if (!cancelled) setVisible(Boolean(j?.enabled));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);
  return visible;
}

export function ExploreGrid() {
  const healthVisible = useHealthModuleVisible();
  const items = healthVisible
    ? [{ href: "/app/saude", label: "Minha saúde", icon: HeartHandshake }, ...EXPLORE_ITEMS]
    : EXPLORE_ITEMS;
  return (
    <section aria-labelledby="explore-heading" className="space-y-3">
      <h2
        id="explore-heading"
        className="text-[17px] font-bold tracking-tight text-[#F5F5F5]"
      >
        Explorar
      </h2>

      <div className="grid grid-cols-2 gap-2.5">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className="flex min-h-[50px] items-center justify-between gap-1.5 rounded-[14px] border border-[#2D302D] bg-[#181A19] px-2.5 py-2.5 transition-colors hover:bg-[#222422] sm:gap-2 sm:px-3.5"
            >
              <span className="flex min-w-0 items-center gap-2 sm:gap-2.5">
                <Icon className="h-4 w-4 shrink-0 text-[#F5F5F5]" strokeWidth={1.8} />
                <span className="truncate text-[12px] font-medium text-[#F5F5F5] min-[360px]:text-[13px]">
                  {item.label}
                </span>
              </span>
              <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#A1A1AA] sm:h-4 sm:w-4" />
            </Link>
          );
        })}
      </div>
    </section>
  );
}
