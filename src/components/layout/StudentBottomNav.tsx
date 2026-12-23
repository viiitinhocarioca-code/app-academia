"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Apple, CalendarCheck, Dumbbell, Home, User } from "lucide-react";

const NAV_ITEMS = [
  { href: "/app", label: "Início", icon: Home, matchPrefixes: ["/app"], exact: true },
  {
    href: "/app/rotina",
    label: "Rotina",
    icon: CalendarCheck,
    matchPrefixes: ["/app/rotina"],
    exact: false,
  },
  {
    href: "/app/treinos",
    label: "Treinos",
    icon: Dumbbell,
    matchPrefixes: ["/app/treinos", "/app/corrida"],
    exact: false,
  },
  {
    href: "/app/alimentacao",
    label: "Nutrição",
    icon: Apple,
    matchPrefixes: ["/app/alimentacao"],
    exact: false,
  },
  {
    href: "/app/perfil",
    label: "Perfil",
    icon: User,
    matchPrefixes: ["/app/perfil"],
    exact: false,
  },
] as const;

const BAR_HEIGHT = 68;
const CORNER_RADIUS = 22;

function buildNotchedBarPath(width: number, height: number, activeIndex: number): string {
  const p = 1;
  const top = p;
  const bottom = height - p;
  const left = p;
  const right = width - p;
  const r = Math.min(CORNER_RADIUS, (bottom - top) / 2);

  if (activeIndex < 0) {
    return [
      `M ${left + r} ${top}`,
      `L ${right - r} ${top}`,
      `Q ${right} ${top} ${right} ${top + r}`,
      `L ${right} ${bottom - r}`,
      `Q ${right} ${bottom} ${right - r} ${bottom}`,
      `L ${left + r} ${bottom}`,
      `Q ${left} ${bottom} ${left} ${bottom - r}`,
      `L ${left} ${top + r}`,
      `Q ${left} ${top} ${left + r} ${top}`,
      "Z",
    ].join(" ");
  }

  const slotWidth = width / NAV_ITEMS.length;
  const cx = (activeIndex + 0.5) * slotWidth;
  const halfW = Math.min(44, Math.max(32, width * 0.12));
  const depth = 36;

  // Keep shoulders valid and smooth even for first (index 0) and last (index 4) slots
  const nStart = Math.max(left + 4, cx - halfW);
  const nEnd = Math.min(right - 4, cx + halfW);
  const leftSpan = cx - nStart;
  const rightSpan = nEnd - cx;

  const segments: string[] = [];

  if (nStart > left + r) {
    segments.push(`M ${left + r} ${top}`);
    segments.push(`L ${nStart} ${top}`);
  } else {
    segments.push(`M ${left} ${top + r}`);
    segments.push(`Q ${left} ${top} ${nStart} ${top}`);
  }

  // Smooth concave cradle descending from top edge under the elevated orb
  segments.push(
    `C ${nStart + leftSpan * 0.42} ${top} ${cx - leftSpan * 0.56} ${top + depth} ${cx} ${top + depth}`
  );
  segments.push(
    `C ${cx + rightSpan * 0.56} ${top + depth} ${nEnd - rightSpan * 0.42} ${top} ${nEnd} ${top}`
  );

  if (nEnd < right - r) {
    segments.push(`L ${right - r} ${top}`);
    segments.push(`Q ${right} ${top} ${right} ${top + r}`);
  } else {
    segments.push(`Q ${right} ${top} ${right} ${top + r}`);
  }

  segments.push(`L ${right} ${bottom - r}`);
  segments.push(`Q ${right} ${bottom} ${right - r} ${bottom}`);
  segments.push(`L ${left + r} ${bottom}`);
  segments.push(`Q ${left} ${bottom} ${left} ${bottom - r}`);
  segments.push(`L ${left} ${top + r}`);

  if (nStart > left + r) {
    segments.push(`Q ${left} ${top} ${left + r} ${top}`);
  }

  segments.push("Z");
  return segments.join(" ");
}

export function StudentBottomNav() {
  const pathname = usePathname();
  const barRef = useRef<HTMLDivElement>(null);
  const [barWidth, setBarWidth] = useState(366);

  useEffect(() => {
    const el = barRef.current;
    if (!el) return;

    const update = () => {
      const next = Math.round(el.getBoundingClientRect().width);
      if (next > 0) setBarWidth(next);
    };

    update();
    if (typeof ResizeObserver === "undefined") return;

    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const activeIndex = useMemo(() => {
    return NAV_ITEMS.findIndex((item) =>
      item.exact
        ? pathname === item.href
        : item.matchPrefixes.some((prefix) => pathname.startsWith(prefix))
    );
  }, [pathname]);

  const pathD = useMemo(
    () => buildNotchedBarPath(barWidth, BAR_HEIGHT, activeIndex),
    [barWidth, activeIndex]
  );

  return (
    <div className="pointer-events-none fixed bottom-0 left-1/2 z-40 w-full max-w-[520px] -translate-x-1/2 bg-gradient-to-t from-[#0D0F0F] via-[#0D0F0F]/85 to-transparent px-3 pb-[calc(10px+env(safe-area-inset-bottom))] pt-6">
      <nav
        ref={barRef}
        aria-label="Navegação principal do aluno"
        className="pointer-events-auto relative h-[68px] w-full"
      >
        <svg
          width={barWidth}
          height={BAR_HEIGHT}
          viewBox={`0 0 ${barWidth} ${BAR_HEIGHT}`}
          preserveAspectRatio="none"
          aria-hidden="true"
          className="absolute inset-0 h-full w-full drop-shadow-[0_-4px_20px_rgba(0,0,0,0.55)]"
        >
          <path d={pathD} fill="#181A19" stroke="#2D302D" strokeWidth="1.2" />
        </svg>

        <ul className="relative z-10 grid h-full grid-cols-5">
          {NAV_ITEMS.map((item, idx) => {
            const isActive = idx === activeIndex;
            const Icon = item.icon;
            return (
              <li key={item.href} className="relative flex justify-center">
                <Link
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  className={`flex h-full w-full flex-col items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#CBEA77] ${
                    isActive
                      ? "justify-end pb-2"
                      : "justify-center gap-1 pt-1 text-[#A1A1AA] transition-colors hover:text-[#F5F5F5]"
                  }`}
                >
                  {isActive ? (
                    <>
                      <span className="absolute -top-[18px] left-1/2 flex h-12 w-12 -translate-x-1/2 items-center justify-center rounded-full bg-[#CBEA77] text-[#0D0F0F] shadow-[0_6px_18px_rgba(203,234,119,0.28)] transition-transform duration-300">
                        <Icon className="h-[22px] w-[22px]" strokeWidth={2.2} />
                      </span>
                      <span className="truncate text-[11px] font-bold leading-none text-[#CBEA77]">
                        {item.label}
                      </span>
                    </>
                  ) : (
                    <>
                      <Icon className="h-5 w-5" strokeWidth={1.75} />
                      <span className="truncate text-[11px] font-medium leading-none">
                        {item.label}
                      </span>
                    </>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
