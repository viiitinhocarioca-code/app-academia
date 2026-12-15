"use client";

import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";

export function PwaRegistrar() {
  const [updateWaiting, setUpdateWaiting] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;

    let cancelled = false;

    navigator.serviceWorker
      .register("/sw.js", { scope: "/" })
      .then((registration) => {
        if (cancelled) return;

        if (registration.waiting) {
          setUpdateWaiting(registration.waiting);
        }

        registration.addEventListener("updatefound", () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener("statechange", () => {
            if (
              installing.state === "installed" &&
              navigator.serviceWorker.controller
            ) {
              setUpdateWaiting(installing);
            }
          });
        });
      })
      .catch(() => {
        // Registro pode falhar em ambientes restritos sem afetar a execução
      });

    return () => {
      cancelled = true;
    };
  }, []);

  if (!updateWaiting) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 left-1/2 z-50 flex w-[calc(100%-32px)] max-w-[480px] -translate-x-1/2 items-center justify-between gap-3 rounded-[14px] border border-[#CDFA48]/40 bg-[#171717] px-4 py-3 text-xs text-[#F5F5F5]"
    >
      <span>Nova versão do ApexFit disponível.</span>
      <button
        type="button"
        onClick={() => {
          updateWaiting.postMessage({ type: "SKIP_WAITING" });
          window.location.reload();
        }}
        className="inline-flex shrink-0 items-center gap-1.5 rounded-[10px] bg-[#CDFA48] px-3 py-1.5 font-semibold text-[#090909]"
      >
        <RefreshCw className="h-3.5 w-3.5" />
        Atualizar
      </button>
    </div>
  );
}
