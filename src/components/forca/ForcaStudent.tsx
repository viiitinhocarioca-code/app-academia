"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Download, Phone, Play, Trash2 } from "lucide-react";
import { StudentShell } from "@/components/layout/StudentShell";
import { StudentAuthPrompt } from "@/components/student/StudentAuthGate";
import { Button, Input } from "@/components/ui/primitives";
import {
  APPLICATION_SITES,
  SCREENING_QUESTIONS,
  type ApplicationSite,
  type Feeling,
  type RedFlag,
  type ScreeningKey,
  type Symptom,
} from "@/modules/forca/engine";
import type { StudentForcaDTO } from "@/modules/forca/service";
import { createOfflineExecutionStore } from "@/modules/execution/offline-store";
import { brDate, Choice, Scale, Section, toNumber, WEEKDAYS } from "./ui";

type Send = (body: Record<string, unknown>, done?: string) => Promise<boolean>;

const SYMPTOM_LABELS: Record<Symptom, string> = {
  LOW_ENERGY: "Pouca energia",
  MILD_NAUSEA: "Enjoo leve",
  STRONG_NAUSEA: "Enjoo forte",
  VOMITING: "Vômito",
  DIARRHEA: "Diarreia",
  DIZZINESS: "Tontura",
};
const RED_FLAG_LABELS: Record<RedFlag, string> = {
  CHEST_PAIN: "Dor no peito",
  FAINTING: "Desmaio",
  SEVERE_BREATHLESSNESS: "Falta de ar forte",
  SEVERE_ABDOMINAL_PAIN: "Dor forte na barriga",
  PERSISTENT_VOMITING: "Vômito que não para",
};
const FEELING_LABELS: Record<Feeling, string> = { GOOD: "Bem", SO_SO: "Mais ou menos", BAD: "Mal" };

function toggle<T>(list: T[], item: T): T[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}

function newId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

type ForcaTab = "today" | "tracking" | "medication";

export function ForcaStudent() {
  const params = useSearchParams();
  const dayId = params.get("treino");
  const [data, setData] = useState<StudentForcaDTO | null>(null);
  const [needsAuth, setNeedsAuth] = useState(false);
  const [message, setMessage] = useState<{ text: string; tone: "ok" | "error" | "warn" } | null>(null);
  const [busy, setBusy] = useState(false);
  const [activeTab, setActiveTab] = useState<ForcaTab>("today");

  const load = useCallback(async () => {
    const res = await fetch("/api/student/forca", { cache: "no-store" }).catch(() => null);
    if (res?.status === 401 || res?.status === 403) return setNeedsAuth(true);
    if (!res?.ok) {
      return setMessage({ text: "Não foi possível carregar. Confira a conexão.", tone: "error" });
    }
    setNeedsAuth(false);
    setData((await res.json()) as StudentForcaDTO);
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(id);
  }, [load]);

  const loaded = data !== null;
  useEffect(() => {
    if (!loaded || !window.location.hash) return;
    if (window.location.hash === "#aplicacao") {
      const t = window.setTimeout(() => {
        setActiveTab("medication");
        window.setTimeout(() => {
          document.querySelector("#aplicacao")?.scrollIntoView({ behavior: "smooth" });
        }, 60);
      }, 0);
      return () => window.clearTimeout(t);
    }
    document.querySelector(window.location.hash)?.scrollIntoView();
  }, [loaded]);

  useEffect(() => {
    if (message?.tone !== "ok") return;
    const id = window.setTimeout(() => setMessage(null), 4000);
    return () => window.clearTimeout(id);
  }, [message]);

  const send: Send = async (body, done = "Salvo.") => {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/student/forca", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage({ text: json.error ?? "Não foi possível salvar agora.", tone: "error" });
        return false;
      }
      setData(json.forca);
      setMessage(json.warning ? { text: json.warning, tone: "warn" } : { text: done, tone: "ok" });
      return true;
    } catch {
      setMessage({ text: "Sem conexão. Tente de novo.", tone: "error" });
      return false;
    } finally {
      setBusy(false);
    }
  };

  return (
    <StudentShell
      header={
        <div className="flex items-center gap-2.5">
          <Link
            href="/app"
            aria-label="Voltar ao início"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#2D302D] bg-[#181A19] text-[#F5F5F5]"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <h1 className="text-base font-bold tracking-tight text-[#F5F5F5]">Força</h1>
        </div>
      }
    >
      <fieldset disabled={busy} className="min-w-0 space-y-4 disabled:opacity-60">
        {needsAuth ? (
          <StudentAuthPrompt onAuthenticated={load} />
        ) : !data ? (
          <div className="space-y-3">
            <div className="h-10 animate-pulse rounded-full bg-[#181A19]" />
            <div className="h-48 animate-pulse rounded-[18px] bg-[#181A19]" />
          </div>
        ) : !data.enrollment ? (
          <Screening send={send} />
        ) : (
          <>
            <div
              role="tablist"
              aria-label="Seções de Força"
              className="grid grid-cols-3 gap-1 rounded-full border border-[#2D302D] bg-[#181A19] p-1"
            >
              {(
                [
                  { id: "today", label: "Hoje" },
                  { id: "tracking", label: "Check-in" },
                  { id: "medication", label: "Medicamento" },
                ] as const
              ).map((tab) => {
                const selected = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setActiveTab(tab.id)}
                    className={`min-h-[36px] rounded-full px-2 text-xs font-semibold transition-colors ${
                      selected
                        ? "bg-[#CBEA77] text-[#0D0F0F]"
                        : "text-[#A1A1AA] hover:text-[#F5F5F5]"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {activeTab === "today" && (
              <div className="space-y-4">
                <Today data={data} dayId={dayId} send={send} />
                <Protein data={data} />
              </div>
            )}

            {activeTab === "tracking" && (
              <div className="space-y-4">
                <Weekly key={data.today} data={data} send={send} />
                <ChairTest data={data} send={send} />
                <Section
                  title="Para a consulta"
                  hint="Um PDF com peso, força, aplicações e sintomas das últimas 12 semanas. Só você baixa."
                >
                  <a
                    href="/api/student/forca/report"
                    className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full border border-[#2D302D] bg-[#222422] px-4 text-sm font-semibold text-[#F5F5F5] transition-colors hover:border-[#CBEA77]/45"
                  >
                    <Download className="h-4 w-4 text-[#CBEA77]" aria-hidden="true" />
                    Baixar relatório para o médico
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm("Sair do acompanhamento? Seus registros continuam guardados.")) {
                        void send({ type: "LEAVE" }, "Você saiu do acompanhamento.");
                      }
                    }}
                    className="inline-flex min-h-[40px] w-full items-center justify-center rounded-full border border-[#2D302D] text-xs font-medium text-[#A1A1AA] transition-colors hover:border-white/25 hover:text-[#F5F5F5]"
                  >
                    Sair do acompanhamento
                  </button>
                </Section>
              </div>
            )}

            {activeTab === "medication" && <Medication data={data} send={send} />}
          </>
        )}
      </fieldset>
      {message && (
        <p
          role="status"
          onClick={() => setMessage(null)}
          className={`fixed inset-x-4 bottom-28 z-50 mx-auto max-w-[480px] rounded-[12px] border bg-[#181A19] px-4 py-3 text-sm shadow-lg ${
            message.tone === "ok"
              ? "border-[#CBEA77]/50 text-[#CBEA77]"
              : message.tone === "warn"
                ? "border-amber-400/60 text-amber-100"
                : "border-red-400/60 text-red-200"
          }`}
        >
          {message.text}
        </p>
      )}
    </StudentShell>
  );
}

function Screening({ send }: { send: Send }) {
  const [adult, setAdult] = useState<boolean | null>(null);
  const [answers, setAnswers] = useState<Partial<Record<ScreeningKey, boolean>>>({});
  const complete = adult !== null && SCREENING_QUESTIONS.every((q) => answers[q.key] !== undefined);
  const questions = [
    { key: "adult", text: "Tem 18 anos ou mais?", value: adult, set: setAdult },
    ...SCREENING_QUESTIONS.map((q) => ({
      key: q.key,
      text: q.text,
      value: answers[q.key] ?? null,
      set: (v: boolean) => setAnswers((a) => ({ ...a, [q.key]: v })),
    })),
  ];
  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <h2 className="text-xl font-bold tracking-tight text-[#F5F5F5]">
          Emagreça de olho na força
        </h2>
        <p className="text-sm leading-relaxed text-[#A1A1AA]">
          Para quem está emagrecendo com acompanhamento, usando ou não medicamento. Responda para o
          app saber se você precisa de liberação médica antes de treinar.
        </p>
      </div>
      <ul className="divide-y divide-[#2D302D]/70 rounded-[18px] border border-[#2D302D] bg-[#181A19] px-4">
        {questions.map((q) => (
          <li key={q.key} className="space-y-2.5 py-3.5">
            <p className="text-sm font-medium text-[#F5F5F5]">{q.text}</p>
            <div className="grid grid-cols-2 gap-2">
              <Choice selected={q.value === true} onClick={() => q.set(true)}>
                Sim
              </Choice>
              <Choice selected={q.value === false} onClick={() => q.set(false)}>
                Não
              </Choice>
            </div>
          </li>
        ))}
      </ul>
      <p className="text-xs leading-relaxed text-[#A1A1AA]">
        Seu personal e seu nutricionista não veem as respostas. Eles só sabem se falta liberação
        médica.
      </p>
      <button
        type="button"
        disabled={!complete}
        onClick={() =>
          void send({ type: "SCREENING", isAdult: adult, answers }, "Pronto, você está no acompanhamento.")
        }
        className="min-h-[48px] w-full rounded-full bg-[#CBEA77] text-sm font-bold text-[#0D0F0F] transition-colors hover:bg-[#d6f189] disabled:cursor-not-allowed disabled:opacity-45"
      >
        Começar acompanhamento
      </button>
    </div>
  );
}

function Today({ data, dayId, send }: { data: StudentForcaDTO; dayId: string | null; send: Send }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [feeling, setFeeling] = useState<Feeling | null>(data.wellness?.feeling ?? null);
  const [symptoms, setSymptoms] = useState<Symptom[]>(data.wellness?.symptoms ?? []);
  const [redFlags, setRedFlags] = useState<RedFlag[]>(data.wellness?.redFlags ?? []);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);

  if (data.enrollment?.needsClearance) {
    return (
      <div className="space-y-3">
        <h2 className="text-2xl font-bold tracking-tight">Falta a liberação do médico</h2>
        <p className="text-sm text-[#D4D4D8]">
          Pelas suas respostas, converse com seu médico antes de treinar. Leve a liberação ao seu
          personal ou nutricionista, que confirma no app e libera os treinos.
        </p>
      </div>
    );
  }

  async function start() {
    setStarting(true);
    setStartError(null);
    try {
      const res = await fetch("/api/student/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dayId, clientSessionUuid: newId("sess") }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      createOfflineExecutionStore().saveServerSessionSnapshot(json.executionState);
      router.push(`/app/treinos/${json.executionState.sessionId}/executar`);
    } catch (error) {
      setStartError(error instanceof Error && error.message ? error.message : "Não foi possível iniciar.");
      setStarting(false);
    }
  }

  const decision = data.wellness?.decision;
  if (decision && !editing) {
    const copy = {
      NORMAL: { title: "Pode treinar normalmente", text: "Seu treino completo está liberado." },
      SHORT: {
        title: "Hoje, treino curto",
        text: "São os 2 primeiros exercícios, com 2 séries e 10% menos carga. Fazer pouco também conta.",
      },
      REST: {
        title: "Hoje é dia de descansar",
        text: "Beba líquidos aos poucos e coma o que conseguir. Avisamos seus profissionais que você não treina hoje.",
      },
      EMERGENCY: {
        title: "Procure atendimento médico agora",
        text: "O que você marcou precisa de avaliação. Não treine hoje. Avisamos seus profissionais.",
      },
    }[decision];
    return (
      <section className="space-y-4 rounded-[18px] border border-[#2D302D] bg-[#181A19] p-4">
        <div className="space-y-1.5">
          <h2
            className={`text-xl font-bold tracking-tight ${
              decision === "EMERGENCY" ? "text-red-300" : "text-[#F5F5F5]"
            }`}
          >
            {copy.title}
          </h2>
          <p className="text-sm leading-relaxed text-[#A1A1AA]">{copy.text}</p>
        </div>
        {decision === "EMERGENCY" && (
          <a
            href="tel:192"
            className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-full bg-red-500 text-sm font-bold text-white"
          >
            <Phone className="h-4 w-4" aria-hidden="true" />
            Ligar para o SAMU (192)
          </a>
        )}
        {(decision === "NORMAL" || decision === "SHORT") &&
          (dayId ? (
            <button
              type="button"
              disabled={starting}
              onClick={() => void start()}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#CBEA77] text-sm font-bold text-[#0D0F0F] transition-colors hover:bg-[#d6f189] disabled:opacity-60"
            >
              <Play className="h-4 w-4 fill-current" aria-hidden="true" />
              {decision === "SHORT" ? "Começar treino curto" : "Começar treino"}
            </button>
          ) : (
            <Link
              href="/app/treinos"
              className="inline-flex min-h-[48px] w-full items-center justify-center rounded-full bg-[#CBEA77] text-sm font-bold text-[#0D0F0F] transition-colors hover:bg-[#d6f189]"
            >
              Ver meus treinos
            </Link>
          ))}
        {startError && <p className="text-sm text-red-300">{startError}</p>}
        {decision !== "EMERGENCY" && (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="inline-flex min-h-[40px] w-full items-center justify-center rounded-full border border-[#2D302D] text-xs font-medium text-[#A1A1AA] transition-colors hover:border-white/25 hover:text-[#F5F5F5]"
          >
            Mudei: responder de novo
          </button>
        )}
      </section>
    );
  }

  return (
    <section className="space-y-4 rounded-[18px] border border-[#2D302D] bg-[#181A19] p-4">
      <h2 className="text-xl font-bold tracking-tight text-[#F5F5F5]">Como você está hoje?</h2>
      <div className="grid grid-cols-3 gap-2">
        {(Object.keys(FEELING_LABELS) as Feeling[]).map((f) => (
          <Choice key={f} selected={feeling === f} onClick={() => setFeeling(f)}>
            {FEELING_LABELS[f]}
          </Choice>
        ))}
      </div>
      <div className="space-y-2">
        <p className="text-sm font-medium">Sentiu algo destes? Se não, siga em frente.</p>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(SYMPTOM_LABELS) as Symptom[]).map((s) => (
            <Choice key={s} selected={symptoms.includes(s)} onClick={() => setSymptoms((l) => toggle(l, s))}>
              {SYMPTOM_LABELS[s]}
            </Choice>
          ))}
        </div>
      </div>
      <div className="space-y-2">
        <p className="text-sm font-medium">Algum destes sinais de alerta?</p>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(RED_FLAG_LABELS) as RedFlag[]).map((s) => (
            <Choice
              key={s}
              tone="alert"
              selected={redFlags.includes(s)}
              onClick={() => setRedFlags((l) => toggle(l, s))}
            >
              {RED_FLAG_LABELS[s]}
            </Choice>
          ))}
        </div>
      </div>
      <button
        type="button"
        disabled={!feeling && redFlags.length === 0}
        onClick={async () => {
          const ok = await send(
            { type: "WELLNESS", feeling: feeling ?? "BAD", symptoms, redFlags },
            "Resposta de hoje salva.",
          );
          if (ok) setEditing(false);
        }}
        className="min-h-[48px] w-full rounded-full bg-[#CBEA77] text-sm font-bold text-[#0D0F0F] transition-colors hover:bg-[#d6f189] disabled:cursor-not-allowed disabled:opacity-45"
      >
        Continuar
      </button>
    </section>
  );
}

function Weekly({ data, send }: { data: StudentForcaDTO; send: Send }) {
  const [open, setOpen] = useState(!data.weekly);
  const [appetite, setAppetite] = useState<number | null>(data.weekly?.appetite ?? null);
  const [energy, setEnergy] = useState<number | null>(data.weekly?.energy ?? null);
  const [days, setDays] = useState<number | null>(data.weekly?.daysAteAsPlanned ?? null);
  const [weight, setWeight] = useState("");
  if (!open) {
    return (
      <Section title="Check-in da semana" hint="Feito. O próximo é na semana que vem.">
        <button type="button" onClick={() => setOpen(true)} className="min-h-[44px] text-sm text-[#A1A1AA] underline">
          Corrigir respostas
        </button>
      </Section>
    );
  }
  return (
    <Section title="Check-in da semana" hint="Leva 1 minuto.">
      <Scale label="Apetite" low="Quase nenhum" high="Muito" value={appetite} onChange={setAppetite} />
      <Scale label="Energia" low="Muito baixa" high="Muito boa" value={energy} onChange={setEnergy} />
      <Scale
        label="Em quantos dias comeu como planejado?"
        low="Nenhum"
        high="Todos"
        min={0}
        max={7}
        value={days}
        onChange={setDays}
      />
      {!data.enrollment?.hideNumbers && (
        <Input
          label="Peso em kg (opcional)"
          inputMode="decimal"
          value={weight}
          onChange={(e) => setWeight(e.target.value)}
        />
      )}
      <Button
        fullWidth
        variant="secondary"
        disabled={appetite === null || energy === null || days === null}
        onClick={async () => {
          const ok = await send({
            type: "WEEKLY",
            appetite,
            energy,
            daysAteAsPlanned: days,
            weightKg: toNumber(weight),
          });
          if (ok) setOpen(false);
        }}
      >
        Salvar check-in
      </Button>
    </Section>
  );
}

function Medication({ data, send }: { data: StudentForcaDTO; send: Send }) {
  const t = data.treatment;
  const [adding, setAdding] = useState(false);
  const [site, setSite] = useState<ApplicationSite | null>(null);
  const [date, setDate] = useState(data.today);
  const lastSite = data.applications[0]?.site ?? null;
  const doneToday = data.applications.some((a) => a.localDate === data.today);

  if (!t || adding) {
    return (
      <Section
        id="aplicacao"
        title="Medicamento"
        hint="Opcional. Só anote o que está na sua receita. O app não orienta dose."
      >
        {adding ? (
          <TreatmentForm
            send={async (body) => {
              const ok = await send(body, "Tratamento salvo. Vamos lembrar você.");
              if (ok) setAdding(false);
              return ok;
            }}
            onCancel={() => setAdding(false)}
          />
        ) : (
          <Button variant="secondary" fullWidth onClick={() => setAdding(true)}>
            Uso medicamento para emagrecer
          </Button>
        )}
      </Section>
    );
  }

  return (
    <Section
      id="aplicacao"
      title="Aplicações"
      hint={`${t.productName}, ${t.doseLabel}, ${
        t.frequency === "DAILY" ? "todos os dias" : `toda ${WEEKDAYS[t.dayOfWeek ?? 0]}`
      }.${t.nextDate ? ` Próxima: ${t.nextDate === data.today ? "hoje" : brDate(t.nextDate)}.` : ""}`}
    >
      {!t.nextDate && (
        <p className="rounded-[12px] border border-amber-400/40 bg-amber-500/10 p-3 text-sm text-amber-100">
          Você aplicou fora do dia da receita. Confirme a data da próxima com seu médico ou farmacêutico.
          Não aplique outra antes disso.
        </p>
      )}
      {t.missedDate && (
        <p className="rounded-[12px] border border-amber-400/40 bg-amber-500/10 p-3 text-sm text-amber-100">
          A aplicação de {brDate(t.missedDate)} não foi registrada. Se você aplicou, registre com a data
          certa. Se esqueceu, siga a bula do seu medicamento ou fale com seu médico ou farmacêutico.
        </p>
      )}
      <div className="space-y-2">
        <p className="text-sm font-medium">{doneToday ? "Registrar outra data" : "Onde aplicou?"}</p>
        <div className="grid grid-cols-2 gap-2">
          {(Object.keys(APPLICATION_SITES) as ApplicationSite[]).map((s) => (
            <Choice key={s} selected={site === s} onClick={() => setSite(s)}>
              {APPLICATION_SITES[s]}
              {s === lastSite && <span className="block text-xs text-[#A1A1AA]">última vez</span>}
            </Choice>
          ))}
        </div>
        {site && site === lastSite && (
          <p className="text-xs text-amber-200">
            Foi o mesmo lugar da última vez. As bulas costumam pedir para alternar.
          </p>
        )}
      </div>
      <Input label="Data" type="date" max={data.today} value={date} onChange={(e) => setDate(e.target.value)} />
      <Button
        fullWidth
        disabled={!site || !date}
        onClick={async () => {
          const now = new Date();
          const ok = await send(
            {
              type: "LOG_APPLICATION",
              localDate: date,
              localTime:
                date === data.today
                  ? `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`
                  : null,
              site,
              notes: null,
              clientMutationId: newId("app"),
            },
            "Aplicação registrada.",
          );
          if (ok) {
            setSite(null);
            setDate(data.today);
          }
        }}
      >
        Registrar aplicação
      </Button>
      {data.applications.length > 0 && (
        <ul className="divide-y divide-[#2D302D]/70 text-sm">
          {data.applications.slice(0, 5).map((a) => (
            <li key={a.id} className="flex items-center justify-between gap-3 py-1.5">
              <span>
                <strong className="font-semibold">{brDate(a.localDate)}</strong>
                <span className="text-[#A1A1AA]"> · {APPLICATION_SITES[a.site]}</span>
              </span>
              <button
                type="button"
                aria-label={`Apagar aplicação de ${brDate(a.localDate)}`}
                onClick={() => void send({ type: "DELETE_APPLICATION", id: a.id }, "Registro apagado.")}
                className="inline-flex h-11 w-11 items-center justify-center text-[#A1A1AA]"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-x-5">
        <button type="button" onClick={() => setAdding(true)} className="min-h-[44px] text-sm text-[#A1A1AA] underline">
          Mudou a receita
        </button>
        <button
          type="button"
          onClick={() => {
            if (window.confirm("Encerrar o registro deste medicamento? As aplicações ficam guardadas.")) {
              void send({ type: "END_TREATMENT" }, "Registro encerrado.");
            }
          }}
          className="min-h-[44px] text-sm text-[#A1A1AA] underline"
        >
          Encerrar registro
        </button>
      </div>
      <p className="text-xs text-[#A1A1AA]">
        Seus profissionais só veem o medicamento se você liberar em{" "}
        <Link className="underline" href="/app/evolucao-corporal?tab=dispositivos#privacidade">
          Privacidade
        </Link>
        .
      </p>
    </Section>
  );
}

function TreatmentForm({ send, onCancel }: { send: Send; onCancel: () => void }) {
  const [product, setProduct] = useState("");
  const [dose, setDose] = useState("");
  const [frequency, setFrequency] = useState<"WEEKLY" | "DAILY">("WEEKLY");
  const [weekday, setWeekday] = useState<number | null>(null);
  const [time, setTime] = useState("09:00");
  const [prescriber, setPrescriber] = useState("");
  const [visit, setVisit] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  return (
    <div className="space-y-4">
      <Input label="Nome do medicamento, como na caixa" value={product} onChange={(e) => setProduct(e.target.value)} />
      <Input label="Dose, como está na receita" placeholder="Copie da receita" value={dose} onChange={(e) => setDose(e.target.value)} />
      <div className="grid grid-cols-2 gap-2">
        <Choice selected={frequency === "WEEKLY"} onClick={() => setFrequency("WEEKLY")}>
          1 vez por semana
        </Choice>
        <Choice selected={frequency === "DAILY"} onClick={() => setFrequency("DAILY")}>
          Todos os dias
        </Choice>
      </div>
      {frequency === "WEEKLY" && (
        <div className="space-y-2">
          <p className="text-sm font-medium">Dia da aplicação</p>
          <div className="flex flex-wrap gap-1.5">
            {WEEKDAYS.map((name, i) => (
              <Choice key={name} selected={weekday === i} onClick={() => setWeekday(i)}>
                {name}
              </Choice>
            ))}
          </div>
        </div>
      )}
      <Input label="Horário do lembrete" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
      <Input label="Médico (opcional)" value={prescriber} onChange={(e) => setPrescriber(e.target.value)} />
      <Input label="Próxima consulta (opcional)" type="date" value={visit} onChange={(e) => setVisit(e.target.value)} />
      <label className="flex items-start gap-3 text-sm">
        <input
          type="checkbox"
          checked={confirmed}
          onChange={(e) => setConfirmed(e.target.checked)}
          className="mt-0.5 h-5 w-5 accent-[#CBEA77]"
        />
        Tenho receita médica e o produto é registrado na Anvisa, comprado em farmácia.
      </label>
      <Button
        fullWidth
        disabled={!product.trim() || !dose.trim() || !confirmed || (frequency === "WEEKLY" && weekday === null)}
        onClick={() =>
          void send({
            type: "START_TREATMENT",
            productName: product,
            doseLabel: dose,
            frequency,
            dayOfWeek: frequency === "WEEKLY" ? weekday : null,
            reminderTime: time,
            prescriber: prescriber.trim() || null,
            nextVisitDate: visit || null,
            hasPrescription: confirmed,
          })
        }
      >
        Salvar
      </Button>
      <Button variant="ghost" fullWidth onClick={onCancel}>
        Cancelar
      </Button>
    </div>
  );
}

function Protein({ data }: { data: StudentForcaDTO }) {
  if (data.easyProtein.length === 0) return null;
  return (
    <Section title="Sem apetite? Comece por aqui" hint="Opções que seu nutricionista separou para dias difíceis.">
      <ul className="divide-y divide-white/10 text-sm">
        {data.easyProtein.map((p) => (
          <li key={p.id} className="flex items-baseline justify-between gap-3 py-2.5">
            <span>
              <strong className="font-semibold">{p.name}</strong>
              <span className="text-[#A1A1AA]"> · {p.portion}</span>
            </span>
            {p.proteinGrams !== null && (
              <span className="shrink-0 tabular-nums text-[#CBEA77]">{p.proteinGrams} g de proteína</span>
            )}
          </li>
        ))}
      </ul>
    </Section>
  );
}

function ChairTest({ data, send }: { data: StudentForcaDTO; send: Send }) {
  const [left, setLeft] = useState<number | null>(null);
  const [reps, setReps] = useState("");
  useEffect(() => {
    if (left === null || left === 0) return;
    const id = window.setTimeout(() => setLeft(left - 1), 1000);
    return () => window.clearTimeout(id);
  }, [left]);
  const running = left !== null && left > 0;
  const value = toNumber(reps);
  return (
    <Section
      title="Teste da cadeira"
      hint="1 vez por mês. Quantas vezes você senta e levanta em 30 segundos, de braços cruzados."
    >
      {data.enrollment?.needsClearance ? (
        <p className="text-sm text-[#A1A1AA]">Disponível depois da liberação médica.</p>
      ) : (
        <>
          <p className="text-xs text-[#A1A1AA]">
            Encoste a cadeira na parede. Pare se sentir dor, tontura ou falta de ar.
          </p>
          <div className="flex items-end gap-3">
            <Button variant="secondary" disabled={running} onClick={() => setLeft(30)} className="w-32">
              <span className="tabular-nums" aria-live="off">
                {running ? `${left} s` : left === 0 ? "De novo" : "Iniciar 30 s"}
              </span>
            </Button>
            <div className="flex-1">
              <Input
                label="Quantas vezes?"
                inputMode="numeric"
                value={reps}
                onChange={(e) => setReps(e.target.value)}
              />
            </div>
          </div>
          <Button
            fullWidth
            variant="secondary"
            disabled={value === null || !Number.isInteger(value) || value < 0 || value > 60}
            onClick={async () => {
              if (await send({ type: "CHAIR_TEST", repetitions: value })) setReps("");
            }}
          >
            Salvar teste
          </Button>
        </>
      )}
      {data.chairTests.length > 0 && (
        <p className="text-sm text-[#D4D4D8]">
          {[...data.chairTests].reverse().map((c) => `${brDate(c.localDate)}: ${c.repetitions}`).join("  ·  ")}
        </p>
      )}
    </Section>
  );
}
