"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Dumbbell, Trash2 } from "lucide-react";
import { Button, Card, Input } from "@/components/ui/primitives";
import type { ProForcaDTO } from "@/modules/forca/service";
import { brDate, toNumber, WEEKDAYS } from "./ui";

const TODAY = {
  NORMAL: "Hoje: treino normal",
  SHORT: "Hoje: pegue leve, treino curto",
  REST: "Hoje: não treina, dia de descansar",
  EMERGENCY: "Hoje: não treina, orientado a procurar atendimento médico",
} as const;

export function ForcaProCard({
  role,
  studentId,
}: {
  role: "TRAINER" | "NUTRITIONIST";
  studentId: string;
}) {
  const endpoint =
    role === "TRAINER"
      ? `/api/trainer/students/${studentId}/forca`
      : `/api/nutritionist/patients/${studentId}/forca`;
  const router = useRouter();
  const [data, setData] = useState<ProForcaDTO | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const [chair, setChair] = useState("");
  const [protein, setProtein] = useState({ name: "", portion: "", grams: "" });

  useEffect(() => {
    let cancelled = false;
    fetch(endpoint, { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error();
        const json = (await res.json()) as ProForcaDTO;
        if (!cancelled) setData(json);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [endpoint]);

  async function send(body: Record<string, unknown>): Promise<boolean> {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage({ text: json.error ?? "Não foi possível concluir agora.", error: true });
        return false;
      }
      setData(json.forca);
      setMessage({ text: json.message, error: false });
      if (json.planId) router.push(`/personal/fichas/${json.planId}/editar`);
      return true;
    } catch {
      setMessage({ text: "Sem conexão. Tente de novo.", error: true });
      return false;
    } finally {
      setBusy(false);
    }
  }

  const chairValue = toNumber(chair);
  return (
    <Card className="space-y-4" aria-label="Módulo Força">
      <h2 className="flex items-center gap-2 text-base font-semibold text-[#F5F5F5]">
        <Dumbbell className="h-5 w-5 text-[#CDFA48]" aria-hidden="true" />
        Força no emagrecimento
      </h2>
      {failed ? (
        <p className="text-sm text-[#A1A1AA]">Não foi possível carregar. Atualize a página.</p>
      ) : !data ? (
        <div className="h-24 animate-pulse rounded-xl bg-[#242424]" />
      ) : !data.enrolled ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-md text-sm text-[#D4D4D8]">
            Para quem está emagrecendo, com ou sem medicamento. O aluno responde 6 perguntas e passa a
            contar como está antes de cada treino.
          </p>
          <Button variant="secondary" disabled={busy} onClick={() => void send({ type: "INVITE" })}>
            Convidar aluno
          </Button>
        </div>
      ) : (
        <>
          {data.needsClearance ? (
            <div className="space-y-3 rounded-xl border border-amber-400/40 bg-amber-500/10 p-4">
              <p className="text-sm text-amber-100">
                O aluno precisa de liberação médica antes de treinar. Os treinos ficam bloqueados até
                você confirmar que viu o documento.
              </p>
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => {
                  if (window.confirm("Você viu a liberação do médico deste aluno?")) {
                    void send({ type: "CONFIRM_CLEARANCE" });
                  }
                }}
              >
                Vi a liberação do médico
              </Button>
            </div>
          ) : (
            <p className="text-sm font-medium text-[#F5F5F5]">
              {data.todayDecision ? TODAY[data.todayDecision] : "Hoje: ainda não respondeu como está"}
            </p>
          )}

          <dl className="grid gap-x-6 gap-y-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-[#A1A1AA]">Dias difíceis</dt>
              <dd className="mt-0.5 text-[#F5F5F5]">
                {data.hardDays ??
                  (data.symptomsShared && data.medicationShared
                    ? "Sem aplicações registradas."
                    : "Precisa de sintomas e medicamento liberados pelo aluno.")}
              </dd>
            </div>
            <div>
              <dt className="text-[#A1A1AA]">Medicamento, segundo o aluno</dt>
              <dd className="mt-0.5 text-[#F5F5F5]">
                {!data.medicationShared
                  ? "Não liberado."
                  : data.treatment
                    ? `${data.treatment.productName}, ${
                        data.treatment.frequency === "DAILY"
                          ? "todos os dias"
                          : `toda ${WEEKDAYS[data.treatment.dayOfWeek ?? 0]}`
                      }. ${data.treatment.lastApplication ? `Última: ${brDate(data.treatment.lastApplication)}.` : ""}`
                    : "Nenhum registrado."}
              </dd>
            </div>
            <div>
              <dt className="text-[#A1A1AA]">Último check-in</dt>
              <dd className="mt-0.5 text-[#F5F5F5]">
                {!data.symptomsShared
                  ? "Não liberado."
                  : data.weekly?.[0]
                    ? `Apetite ${data.weekly[0].appetite}/5, energia ${data.weekly[0].energy}/5, comeu como planejado em ${data.weekly[0].daysAteAsPlanned} de 7 dias.`
                    : "Ainda não respondeu."}
              </dd>
            </div>
            <div>
              <dt className="text-[#A1A1AA]">Teste da cadeira</dt>
              <dd className="mt-0.5 text-[#F5F5F5]">
                {!data.chairTests
                  ? "Não liberado."
                  : data.chairTests.length > 0
                    ? [...data.chairTests].reverse().map((c) => `${brDate(c.localDate)}: ${c.repetitions}`).join(" · ")
                    : "Ainda não fez."}
              </dd>
            </div>
            {data.readyToIncrease && (
              <div className="sm:col-span-2">
                <dt className="text-[#A1A1AA]">Dá para subir a carga</dt>
                <dd className="mt-0.5 text-[#F5F5F5]">
                  {data.readyToIncrease.length > 0
                    ? `${data.readyToIncrease.join(", ")}. Fechou todas as repetições em 2 treinos seguidos.`
                    : "Nenhum exercício por enquanto. No emagrecimento, manter já é um bom resultado."}
                </dd>
              </div>
            )}
          </dl>

          {data.chairTests && !data.needsClearance && (
            <form
              className="flex flex-wrap items-end gap-3"
              onSubmit={async (e) => {
                e.preventDefault();
                if (await send({ type: "CHAIR_TEST", repetitions: chairValue })) setChair("");
              }}
            >
              <div className="w-56">
                <Input
                  label="Registrar teste da cadeira (30 s)"
                  inputMode="numeric"
                  value={chair}
                  onChange={(e) => setChair(e.target.value)}
                />
              </div>
              <Button type="submit" variant="secondary" disabled={busy || chairValue === null}>
                Salvar
              </Button>
            </form>
          )}

          {data.programs && (
            <div className="space-y-3 border-t border-white/10 pt-4">
              <div>
                <h3 className="text-sm font-semibold text-[#F5F5F5]">Modelos de treino</h3>
                <p className="mt-0.5 text-xs text-[#A1A1AA]">
                  São rascunhos. O modelo vira uma ficha para você revisar, e só chega ao aluno quando
                  você publicar.
                </p>
              </div>
              <ul className="divide-y divide-white/10">
                {data.programs.map((p) => (
                  <li key={p.key} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                    <span className="min-w-0 flex-1 basis-56">
                      <strong className="block text-sm font-semibold text-[#F5F5F5]">{p.name}</strong>
                      <span className="text-xs text-[#A1A1AA]">{p.summary}</span>
                    </span>
                    <Button
                      variant="secondary"
                      disabled={busy}
                      aria-label={`Usar ${p.name}`}
                      onClick={() => void send({ type: "APPLY_PROGRAM", key: p.key })}
                    >
                      Usar
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {data.easyProtein && (
            <div className="space-y-3 border-t border-white/10 pt-4">
              <div>
                <h3 className="text-sm font-semibold text-[#F5F5F5]">Proteína fácil</h3>
                <p className="mt-0.5 text-xs text-[#A1A1AA]">
                  Opções para os dias sem apetite. O aluno vê esta lista na tela Força.
                </p>
              </div>
              {data.easyProtein.length > 0 && (
                <ul className="divide-y divide-white/10 text-sm">
                  {data.easyProtein.map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-3">
                      <span className="text-[#F5F5F5]">
                        {p.name}
                        <span className="text-[#A1A1AA]">
                          {" "}
                          · {p.portion}
                          {p.proteinGrams !== null && ` · ${p.proteinGrams} g de proteína`}
                        </span>
                      </span>
                      <button
                        type="button"
                        disabled={busy}
                        aria-label={`Remover ${p.name}`}
                        onClick={() => void send({ type: "REMOVE_PROTEIN", id: p.id })}
                        className="inline-flex h-11 w-11 shrink-0 items-center justify-center text-[#A1A1AA]"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <form
                className="grid gap-3 sm:grid-cols-[1.4fr_1fr_1fr_auto] sm:items-end"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const ok = await send({
                    type: "ADD_PROTEIN",
                    name: protein.name,
                    portion: protein.portion,
                    proteinGrams: toNumber(protein.grams),
                  });
                  if (ok) setProtein({ name: "", portion: "", grams: "" });
                }}
              >
                <Input label="Alimento" value={protein.name} onChange={(e) => setProtein({ ...protein, name: e.target.value })} />
                <Input label="Porção" value={protein.portion} onChange={(e) => setProtein({ ...protein, portion: e.target.value })} />
                <Input label="Proteína (g)" inputMode="decimal" value={protein.grams} onChange={(e) => setProtein({ ...protein, grams: e.target.value })} />
                <Button
                  type="submit"
                  variant="secondary"
                  disabled={busy || protein.name.trim().length < 2 || !protein.portion.trim()}
                >
                  Adicionar
                </Button>
              </form>
            </div>
          )}
          <p role="status" className="text-xs empty:hidden">
            {message && (
              <span className={message.error ? "text-red-300" : "text-[#CDFA48]"}>{message.text}</span>
            )}
          </p>
        </>
      )}
      {data && !data.enrolled && message && (
        <p role="status" className={`text-xs ${message.error ? "text-red-300" : "text-[#CDFA48]"}`}>
          {message.text}
        </p>
      )}
    </Card>
  );
}
