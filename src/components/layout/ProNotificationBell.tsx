"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell } from "lucide-react";
import { PushToggle } from "@/components/pwa/PushToggle";

interface NotificationItem {
  id: string;
  title: string;
  body: string;
  linkUrl: string | null;
  readAt: string | null;
  createdAt: string;
}
interface NotificationsPayload {
  notifications: NotificationItem[];
  unreadCount: number;
}

function safePath(url: string | null): string | null {
  return url && url.startsWith("/") && !url.startsWith("//") ? url : null;
}

/** Sino de avisos do personal e do nutricionista. */
export function ProNotificationBell() {
  const router = useRouter();
  const ref = useRef<HTMLDivElement>(null);
  const [data, setData] = useState<NotificationsPayload | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/notifications", { cache: "no-store" })
      .then(async (res) => {
        if (res.ok && !cancelled) setData((await res.json()) as NotificationsPayload);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function select(item: NotificationItem) {
    setOpen(false);
    if (!item.readAt) {
      const res = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notificationId: item.id }),
      }).catch(() => null);
      if (res?.ok) setData((await res.json()) as NotificationsPayload);
    }
    const path = safePath(item.linkUrl);
    if (path) router.push(path);
  }

  const unread = data?.unreadCount ?? 0;
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-label={unread > 0 ? `Avisos: ${unread} não lidos` : "Avisos"}
        onClick={() => setOpen((v) => !v)}
        className="relative inline-flex h-11 w-11 items-center justify-center rounded-[12px] border border-white/10 bg-[#171717] text-[#F5F5F5] hover:bg-[#242424]"
      >
        <Bell className="h-5 w-5" aria-hidden="true" />
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#CDFA48] px-1 text-[11px] font-bold text-[#090909]">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 max-h-[60dvh] w-80 max-w-[calc(100vw-2rem)] overflow-auto rounded-[14px] border border-white/10 bg-[#202020] p-2 shadow-xl">
          <PushToggle />
          {!data || data.notifications.length === 0 ? (
            <p className="p-3 text-sm text-[#A1A1AA]">Nenhum aviso por enquanto.</p>
          ) : (
            <ul>
              {data.notifications.slice(0, 10).map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => void select(item)}
                    className="w-full rounded-[10px] p-3 text-left hover:bg-white/5"
                  >
                    <span className="flex items-center gap-2 text-sm font-semibold text-[#F5F5F5]">
                      {!item.readAt && (
                        <span className="h-2 w-2 shrink-0 rounded-full bg-[#CDFA48]" aria-label="Não lido" />
                      )}
                      {item.title}
                    </span>
                    <span className="mt-1 block text-xs text-[#D4D4D8]">{item.body}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
