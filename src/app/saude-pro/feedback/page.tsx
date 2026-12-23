"use client";

import Link from "next/link";
import { useState } from "react";
import { ProShell, proApi, useProResource } from "@/components/saude/pro-ui";
import { Card, ErrorState, LoadingState, Notice, SelectInput, TextArea, TextInput, Toggle, addDays, todayLocal } from "@/components/saude/ui";
import { PRO_CATEGORIES, type ProCategory } from "@/modules/saude/contracts";

interface Item {
  sourceType: string;
  sourceId: string;
  studentId: string;
  patient: string;
  category: ProCategory;
  date: string;
  title: string;
  detail: string | null;
  review: { status: string; note: string | null; reply: string | null; taskTitle: string | null; taskDueDate: string | null; taskDone: boolean } | null;
}

export default function ProFeedbackPage() {
  const today = todayLocal();
  const [from, setFrom] = useState(addDays(today, -13));
  const [to, setTo] = useState(today);
  const [category, setCategory] = useState("");
  const [pending, setPending] = useState(false);
  const { data, error, loading, reload } = useProResource<{ items: Item[]; disclaimer: string }>(
    `feedback?from=${from}&to=${to}${category ? `&categoria=${category}` : ""}${pending ? "&pendentes=1" : ""}`,
  );
  return (
    <ProShell title="Central de feedback" subtitle="Registros dos pacientes que autorizaram cada categoria">
      <div className="mb-4 grid gap-3 sm:grid-cols-4">
        <TextInput label="De" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        <TextInput label="Até" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        <SelectInput label="Categoria" value={category} onChange={setCategory} options={[{ value: "", label: "Todas" }, ...(["TRAINING", "RUNNING", "NUTRITION", "CHECKINS", "SYMPTOMS", "MEDICATION"] as ProCategory[]).map((c) => ({ value: c, label: PRO_CATEGORIES[c] }))]} />
        <div className="flex items-end"><Toggle label="Só pendentes" checked={pending} onChange={setPending} /></div>
      </div>
      {loading && !data ? <LoadingState /> : error ? <ErrorState error={error} onRetry={reload} /> : data ? (
        <>
          <Notice tone="warning">{data.disclaimer}</Notice>
          <ul className="mt-4 space-y-3">
            {data.items.length === 0 && <Notice>Nenhum registro no filtro.</Notice>}
            {data.items.map((it) => <FeedbackCard key={`${it.sourceType}-${it.sourceId}`} item={it} onSaved={reload} />)}
          </ul>
        </>
      ) : null}
    </ProShell>
  );
}

function FeedbackCard({ item, onSaved }: { item: Item; onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState(item.review?.note ?? "");
  const [reply, setReply] = useState(item.review?.reply ?? "");
  const [task, setTask] = useState(item.review?.taskTitle ?? "");
  const [due, setDue] = useState(item.review?.taskDueDate ?? "");
  const [err, setErr] = useState<string | null>(null);
  async function save(extra: Record<string, unknown> = {}) {
    setErr(null);
    try {
      await proApi("feedback", { method: "POST", json: { sourceType: item.sourceType, sourceId: item.sourceId, status: "SEEN", note: note || null, reply: reply || null, taskTitle: task || null, taskDueDate: due || null, ...extra } });
      setOpen(false);
      onSaved();
    } catch (e) {
      setErr((e as Error).message);
    }
  }
  return (
    <li>
      <Card className="space-y-2">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[12px] font-semibold uppercase tracking-wide text-[#A7ADA7]">{PRO_CATEGORIES[item.category]} · {item.date}</p>
            <p className="break-words text-[15px] font-bold">{item.title}</p>
            <Link href={`/saude-pro/paciente/${item.studentId}`} className="text-[13px] text-[#CDEF7F]">{item.patient}</Link>
            {item.detail && <p className="mt-1 break-words text-[14px] text-[#C9CEC8]">{item.detail}</p>}
          </div>
          <span className={`rounded-full px-3 py-1 text-[12px] font-semibold ${item.review ? "bg-[#CDEF7F]/10 text-[#CDEF7F]" : "bg-amber-400/10 text-amber-200"}`}>
            {item.review ? (item.review.taskTitle && !item.review.taskDone ? "Tarefa aberta" : "Visualizado") : "Novo"}
          </span>
        </div>
        {item.review?.reply && <p className="text-[13px] text-[#A7ADA7]">Sua resposta: {item.review.reply}</p>}
        {item.review?.taskTitle && (
          <p className="text-[13px] text-[#A7ADA7]">
            Tarefa: {item.review.taskTitle}{item.review.taskDueDate ? ` · até ${item.review.taskDueDate}` : ""}{" "}
            {!item.review.taskDone && <button type="button" onClick={() => save({ taskDone: true, status: "DONE" })} className="ml-2 font-semibold text-[#CDEF7F]">Concluir</button>}
          </p>
        )}
        {!open ? (
          <div className="flex flex-wrap gap-2">
            {!item.review && <button type="button" onClick={() => save()} className="min-h-[40px] rounded-full border border-[#2C322E] px-4 text-[13px]">Marcar como visto</button>}
            <button type="button" onClick={() => setOpen(true)} className="min-h-[40px] rounded-full border border-[#CDEF7F] px-4 text-[13px] text-[#CDEF7F]">Observação, resposta ou tarefa</button>
          </div>
        ) : (
          <div className="space-y-2">
            <TextArea label="Observação interna (não vai ao paciente)" value={note} onChange={(e) => setNote(e.target.value)} />
            <TextArea label="Resposta ao paciente" value={reply} onChange={(e) => setReply(e.target.value)} />
            <div className="grid gap-2 sm:grid-cols-2">
              <TextInput label="Tarefa de acompanhamento" value={task} onChange={(e) => setTask(e.target.value)} />
              <TextInput label="Prazo" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
            </div>
            {err && <Notice tone="error">{err}</Notice>}
            <div className="flex gap-2">
              <button type="button" onClick={() => save()} className="min-h-[44px] rounded-full bg-[#CDEF7F] px-5 font-bold text-[#101211]">Salvar</button>
              <button type="button" onClick={() => setOpen(false)} className="min-h-[44px] px-4 text-[#A7ADA7]">Cancelar</button>
            </div>
          </div>
        )}
      </Card>
    </li>
  );
}
