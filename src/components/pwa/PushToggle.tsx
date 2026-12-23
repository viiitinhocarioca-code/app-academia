"use client";

import React, { useEffect, useState } from "react";
import { BellRing } from "lucide-react";
import { Button } from "@/components/ui/primitives";

const PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

function toKey(base64: string): Uint8Array<ArrayBuffer> {
  const padded = `${base64}${"=".repeat((4 - (base64.length % 4)) % 4)}`;
  const raw = atob(padded.replaceAll("-", "+").replaceAll("_", "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/** Ativa os avisos deste aparelho, que chegam mesmo com o app fechado. */
export function PushToggle() {
  const [state, setState] = useState<"loading" | "off" | "on" | "blocked" | "unsupported">("loading");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function inspect() {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        return "unsupported" as const;
      }
      if (Notification.permission === "denied") return "blocked" as const;
      const registration = await navigator.serviceWorker.getRegistration();
      const current = await registration?.pushManager.getSubscription();
      return current ? ("on" as const) : ("off" as const);
    }
    inspect()
      .then((s) => !cancelled && setState(s))
      .catch(() => !cancelled && setState("unsupported"));
    return () => {
      cancelled = true;
    };
  }, []);

  async function enable() {
    setBusy(true);
    setError(null);
    try {
      if ((await Notification.requestPermission()) !== "granted") {
        setState(Notification.permission === "denied" ? "blocked" : "off");
        return;
      }
      const registration = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: toKey(PUBLIC_KEY),
      });
      const res = await fetch("/api/push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(subscription.toJSON()),
      });
      if (!res.ok) {
        await subscription.unsubscribe();
        throw new Error((await res.json().catch(() => ({}))).error);
      }
      setState("on");
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "Não foi possível ativar neste aparelho.");
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    try {
      const registration = await navigator.serviceWorker.getRegistration();
      const subscription = await registration?.pushManager.getSubscription();
      if (subscription) {
        await fetch("/api/push", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: subscription.endpoint }),
        });
        await subscription.unsubscribe();
      }
      setState("off");
    } finally {
      setBusy(false);
    }
  }

  if (!PUBLIC_KEY || state === "loading") return null;
  return (
    <div className="space-y-2 rounded-[12px] border border-white/10 p-3">
      <p className="flex items-center gap-2 text-sm font-semibold text-[#F5F5F5]">
        <BellRing className="h-4 w-4 text-[#CDFA48]" aria-hidden="true" />
        {state === "on" ? "Avisos ativos neste aparelho" : "Avisos com o app fechado"}
      </p>
      {state === "unsupported" && (
        <p className="text-xs text-[#A1A1AA]">
          Este navegador não recebe avisos. No iPhone, adicione o app à Tela de Início e abra por lá.
        </p>
      )}
      {state === "blocked" && (
        <p className="text-xs text-[#A1A1AA]">
          As notificações estão bloqueadas. Libere nas configurações do navegador para este site.
        </p>
      )}
      {(state === "on" || state === "off") && (
        <Button
          variant={state === "on" ? "ghost" : "secondary"}
          fullWidth
          loading={busy}
          onClick={() => void (state === "on" ? disable() : enable())}
        >
          {state === "on" ? "Desativar" : "Ativar avisos"}
        </Button>
      )}
      {error && <p className="text-xs text-red-300">{error}</p>}
    </div>
  );
}
