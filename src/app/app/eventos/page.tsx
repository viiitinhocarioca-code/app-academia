"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CalendarDays, CheckCircle2, MapPin } from "lucide-react";
import { StudentShell } from "@/components/layout/StudentShell";
import { Badge, Button, Card } from "@/components/ui/primitives";

interface EventRow {
  id: string;
  title: string;
  description: string;
  eventType: string;
  eventDate: string;
  eventTime: string | null;
  location: string | null;
  city: string | null;
  organizerName: string;
  confirmedCount: number;
  maxParticipants: number | null;
  myStatus: string | null;
}

export default function StudentEventosPage() {
  const [events, setEvents] = useState<EventRow[]>([]);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/events", { cache: "no-store" });
    if (res.ok) setEvents((await res.json()).events ?? []);
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(id);
  }, [load]);

  async function participate(eventId: string, status: "CONFIRMED" | "CANCELLED") {
    setMsg(null);
    const res = await fetch(`/api/events/${eventId}/participate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      setMsg(
        status === "CONFIRMED"
          ? "Presença confirmada e adicionada automaticamente à Minha Rotina!"
          : "Participação cancelada.",
      );
      await load();
    }
  }

  return (
    <StudentShell
      header={
        <div>
          <h1 className="text-lg font-bold text-[#F5F5F5]">Eventos Esportivos</h1>
          <p className="text-xs text-[#A1A1AA]">
            Corridas, aulões e workshops sincronizados com sua rotina
          </p>
        </div>
      }
    >
      <div className="space-y-4">
        {msg && <Card padding="sm" className="border-[#CDFA48]/30 text-xs text-[#CDFA48]">{msg}</Card>}
        {events.length === 0 ? (
          <Card padding="lg" className="text-center text-sm text-[#A1A1AA]">
            Nenhum evento publicado no momento.
          </Card>
        ) : (
          events.map((ev) => (
            <Card key={ev.id} padding="md" className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-[#F5F5F5]">{ev.title}</p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#A1A1AA]">
                    <CalendarDays className="h-3.5 w-3.5 text-[#CDFA48]" />
                    {ev.eventDate} {ev.eventTime ?? ""}
                    {ev.city && (
                      <>
                        <MapPin className="h-3.5 w-3.5" />
                        {ev.city}
                      </>
                    )}
                  </p>
                </div>
                <Badge tone={ev.myStatus === "CONFIRMED" ? "success" : "neutral"}>
                  {ev.myStatus === "CONFIRMED" ? "Confirmado" : ev.eventType}
                </Badge>
              </div>
              <p className="text-xs text-[#A1A1AA]">{ev.description}</p>
              <div className="flex items-center justify-between text-[11px] text-[#A1A1AA]">
                <span>{ev.organizerName}</span>
                <span>{ev.confirmedCount} confirmado(s)</span>
              </div>
              {ev.myStatus === "CONFIRMED" ? (
                <Button variant="secondary" fullWidth onClick={() => participate(ev.id, "CANCELLED")}>
                  Cancelar participação
                </Button>
              ) : (
                <Button fullWidth onClick={() => participate(ev.id, "CONFIRMED")}>
                  <CheckCircle2 className="h-4 w-4" />
                  Confirmar participação
                </Button>
              )}
            </Card>
          ))
        )}
      </div>
    </StudentShell>
  );
}
