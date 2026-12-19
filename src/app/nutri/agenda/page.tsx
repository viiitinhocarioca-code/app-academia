"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CalendarDays } from "lucide-react";
import { NutritionistShell } from "@/components/layout/NutritionistShell";
import { Badge, Button, Card, Input } from "@/components/ui/primitives";

interface AppointmentRow {
  id: string;
  title: string;
  scheduledDate: string;
  scheduledTime: string;
  status: string;
  studentName: string;
}

interface PatientOpt {
  studentId: string;
  name: string;
}

export default function NutriAgendaPage() {
  const [appointments, setAppointments] = useState<AppointmentRow[]>([]);
  const [patients, setPatients] = useState<PatientOpt[]>([]);
  const [studentId, setStudentId] = useState("");
  const [title, setTitle] = useState("Consulta Nutricional");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("09:00");
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [aRes, pRes] = await Promise.all([
      fetch("/api/nutritionist/appointments", { cache: "no-store" }),
      fetch("/api/nutritionist/patients", { cache: "no-store" }),
    ]);
    if (aRes.ok) {
      const j = await aRes.json();
      setAppointments(j.appointments ?? []);
    }
    if (pRes.ok) {
      const j = await pRes.json();
      const list = (j.patients ?? j.items ?? []) as PatientOpt[];
      setPatients(list);
      if (list.length > 0 && !studentId) setStudentId(list[0].studentId);
    }
  }, [studentId]);

  useEffect(() => {
    const id = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(id);
  }, [load]);

  async function createAppointment(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await fetch("/api/nutritionist/appointments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        studentId,
        title,
        scheduledDate: date,
        scheduledTime: time,
      }),
    });
    if (res.ok) {
      setMsg("Consulta agendada e sincronizada com a Minha Rotina do aluno.");
      await load();
    }
  }

  async function updateStatus(appointmentId: string, status: string) {
    await fetch("/api/nutritionist/appointments", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ appointmentId, status }),
    });
    await load();
  }

  return (
    <NutritionistShell
      title="Agenda de Consultas"
      subtitle="Sincronizada automaticamente com a rotina e notificações do paciente"
    >
      <div className="space-y-6">
        <Card padding="lg" className="space-y-4">
          <div className="flex items-center gap-2">
            <CalendarDays className="h-5 w-5 text-[#CDFA48]" />
            <h2 className="text-base font-semibold">Agendar nova consulta</h2>
          </div>
          <form onSubmit={createAppointment} className="grid gap-3 sm:grid-cols-4">
            <label className="block space-y-1.5 text-xs text-[#A1A1AA]">
              <span>Paciente</span>
              <select
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                required
                className="min-h-[46px] w-full rounded-[12px] border border-white/10 bg-[#242424] px-3 text-sm text-[#F5F5F5]"
              >
                {patients.map((p) => (
                  <option key={p.studentId} value={p.studentId}>{p.name}</option>
                ))}
              </select>
            </label>
            <Input label="Título" value={title} onChange={(e) => setTitle(e.target.value)} required />
            <Input label="Data" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
            <Input label="Horário" type="time" value={time} onChange={(e) => setTime(e.target.value)} required />
            <div className="sm:col-span-4">
              <Button type="submit">Confirmar agendamento</Button>
            </div>
          </form>
          {msg && <p className="text-sm text-[#CDFA48]">{msg}</p>}
        </Card>

        <div className="space-y-3">
          {appointments.length === 0 ? (
            <Card padding="lg">
              <p className="text-sm text-[#A1A1AA]">Nenhuma consulta registrada.</p>
            </Card>
          ) : (
            appointments.map((a) => (
              <Card key={a.id} padding="md" className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-[#F5F5F5]">{a.studentName}</p>
                  <p className="text-xs text-[#A1A1AA]">
                    {a.title} • {a.scheduledDate} às {a.scheduledTime}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={a.status === "COMPLETED" ? "accent" : a.status === "NO_SHOW" ? "warning" : "neutral"}>
                    {a.status}
                  </Badge>
                  {a.status === "SCHEDULED" && (
                    <>
                      <Button size="md" variant="secondary" onClick={() => updateStatus(a.id, "COMPLETED")}>
                        Concluir
                      </Button>
                      <Button size="md" variant="secondary" onClick={() => updateStatus(a.id, "NO_SHOW")}>
                        Falta
                      </Button>
                    </>
                  )}
                </div>
              </Card>
            ))
          )}
        </div>
      </div>
    </NutritionistShell>
  );
}
