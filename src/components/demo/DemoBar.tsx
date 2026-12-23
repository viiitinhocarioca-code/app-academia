"use client";

import React, { useState } from "react";
import { usePathname } from "next/navigation";
import { RotateCcw } from "lucide-react";
import { DEMO_STEPS, type DemoStep } from "@/lib/demo";

/** Troca de papel com um toque, para a pessoa percorrer a história sem fazer login. */
export async function goToDemoStep(step: DemoStep, reset = false): Promise<string | null> {
  const res = await fetch("/api/demo", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ step, reset }),
  }).catch(() => null);
  const json = await res?.json().catch(() => null);
  if (!res?.ok || !json?.url) return json?.error ?? "Não foi possível trocar agora.";
  window.location.assign(json.url);
  return null;
}

export function DemoBar() {
  const pathname = usePathname();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // O último passo usa a mesma área do personal, então o passo vem na URL.
  const [step] = useState<string | null>(() =>
    typeof window === "undefined"
      ? null
      : new URLSearchParams(window.location.search).get("demo"),
  );
  const [mounted, setMounted] = useState(false);
  React.useEffect(() => {
    const id = window.setTimeout(() => setMounted(true), 0);
    return () => window.clearTimeout(id);
  }, []);

  if (pathname === "/demo") return null;

  const current = mounted ? step : null;
  async function go(next: DemoStep, reset = false) {
    setBusy(true);
    setError(null);
    const failure = await goToDemoStep(next, reset);
    if (failure) {
      setError(failure);
      setBusy(false);
    }
  }

  return (
    <div className="border-b border-white/10 bg-[#202020] px-2 py-1.5 text-[#F5F5F5]">
      <nav aria-label="Passos da demonstração" className="mx-auto flex max-w-3xl items-center gap-1">
        {DEMO_STEPS.map((item, i) => {
          const active = current === item.key;
          return (
            <button
              key={item.key}
              type="button"
              disabled={busy}
              title={item.hint}
              aria-current={active ? "step" : undefined}
              onClick={() => void go(item.key)}
              className={`min-h-[40px] min-w-0 flex-1 truncate rounded-[10px] px-1 text-xs font-semibold disabled:opacity-50 ${
                active ? "bg-[#CDFA48] text-[#090909]" : "text-[#D4D4D8] hover:bg-white/5"
              }`}
            >
              {i + 1}. {item.label}
            </button>
          );
        })}
        <button
          type="button"
          disabled={busy}
          aria-label="Recomeçar a demonstração do zero"
          title="Recomeçar do zero"
          onClick={() => void go("aluna", true)}
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] text-[#D4D4D8] hover:bg-white/5 disabled:opacity-50"
        >
          <RotateCcw className={`h-4 w-4 ${busy ? "animate-spin" : ""}`} aria-hidden="true" />
        </button>
      </nav>
      {error && (
        <p role="alert" className="px-2 pb-1 text-center text-xs text-red-300">
          {error}
        </p>
      )}
    </div>
  );
}
