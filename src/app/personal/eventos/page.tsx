"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CalendarDays, MapPin, Plus } from "lucide-react";
import { TrainerShell } from "@/components/layout/TrainerShell";
import { Badge, Button, Card, Input } from "@/components/ui/primitives";

interface EventRow {
  id: string;
  title: string;
  eventType: string;
  eventDate: string;
  eventTime: string | null;
  location: string | null;
  city: string | null;
  confirmedCount: number;
  maxParticipants: number | null;
}

export default function PersonalEventosPage() {
  const [events, setEvents] = useState<EventRow[]>([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [eventType, setEventType] = useState("GROUP_CLASS");
  const [eventDate, setEventDate] = useState("");
  const [eventTime, setEventTime] = useState("08:00");
  const [city, setCity] = useState("");
  const [organizerName, setOrganizerName] = useState("Equipe ApexFit");
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/events", { cache: "no-store" });
    if (res.ok) setEvents((await res.json()).events ?? []);
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(id);
  }, [load]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await fetch("/api/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        description,
        eventType,
        eventDate,
        eventTime,
        city: city || null,
        organizerName,
      }),
    });
    if (res.ok) {
      setTitle("");
      setDescription("");
      setMsg("Evento publicado! Alunos confirmados terão sincronização automática em Minha Rotina.");
      await load();
    }
  }

  return (
    <TrainerShell
      title="Eventos Esportivos"
      subtitle="Publique corridas, aulões, workshops e encontros comunitários"
    >
      <div className="space-y-6">
        <Card padding="lg" className="space-y-4">
          <h2 className="text-base font-semibold">Novo evento</h2>
          <form onSubmit={handleCreate} className="grid gap-3 sm:grid-cols-2">
            <Input label="Título" required value={title} onChange={(e) => setTitle(e.target.value)} />
            <Input label="Organizador" required value={organizerName} onChange={(e) => setOrganizerName(e.target.value)} />
            <Input label="Data" type="date" required value={eventDate} onChange={(e) => setEventDate(e.target.value)} />
            <Input label="Horário" type="time" value={eventTime} onChange={(e) => setEventTime(e.target.value)} />
            <Input label="Cidade" value={city} onChange={(e) => setCity(e.target.value)} />
            <label className="space-y-1 text-xs text-[#A1A1AA]">
              <span>Tipo</span>
              <select
                value={eventType}
                onChange={(e) => setEventType(e.target.value)}
                className="min-h-[46px] w-full rounded-[12px] border border-white/10 bg-[#242424] px-3 text-sm text-[#F5F5F5]"
              >
                <option value="RACE">Corrida</option>
                <option value="GROUP_CLASS">Aula coletiva</option>
                <option value="WORKSHOP">Workshop</option>
                <option value="MEETUP">Encontro</option>
              </select>
            </label>
            <div className="sm:col-span-2">
              <Input label="Descrição" required value={description} onChange={(e) => setDescription(e.target.value)} />
            </div>
            <div className="sm:col-span-2">
              <Button type="submit">
                <Plus className="h-4 w-4" />
                Publicar evento
              </Button>
            </div>
          </form>
          {msg && <p className="text-xs text-[#CDFA48]">{msg}</p>}
        </Card>

        <div className="space-y-3">
          {events.map((ev) => (
            <Card key={ev.id} padding="md" className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-semibold">{ev.title}</p>
                <p className="flex items-center gap-2 text-xs text-[#A1A1AA]">
                  <CalendarDays className="h-3.5 w-3.5" />
                  {ev.eventDate} {ev.eventTime ?? ""}
                  {ev.city && (
                    <>
                      <MapPin className="h-3.5 w-3.5" />
                      {ev.city}
                    </>
                  )}
                </p>
              </div>
              <Badge tone="accent">
                {ev.confirmedCount} confirmado(s)
              </Badge>
            </Card>
          ))}
        </div>
      </div>
    </TrainerShell>
  );
}
