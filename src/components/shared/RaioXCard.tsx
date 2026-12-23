"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Check, CircleDashed, Lock, ScanLine } from "lucide-react";
import { Button, Card, Input } from "@/components/ui/primitives";
import { StrengthFollowUpPanel } from "@/components/shared/StrengthFollowUpPanel";
import type { RaioXDTO, RaioXRuleDTO } from "@/modules/raio-x/service";

interface RaioXCardProps {
  role: "TRAINER" | "NUTRITIONIST";
  studentId: string;
}

const STATUS: Record<
  RaioXRuleDTO["status"],
  { label: string; icon: typeof Check; cls: string }
> = {
  ALERT: { label: "Atenção", icon: AlertTriangle, cls: "text-amber-300" },
  HANDLED: { label: "Já tratado", icon: Check, cls: "text-[#A1A1AA]" },
  OK: { label: "Tudo certo", icon: Check, cls: "text-[#CDFA48]" },
  INSUFFICIENT: { label: "Faltam dados", icon: CircleDashed, cls: "text-[#A1A1AA]" },
  NOT_SHARED: { label: "Não liberado", icon: Lock, cls: "text-[#A1A1AA]" },
};

const ROLE_LABEL = { TRAINER: "Personal", NUTRITIONIST: "Nutricionista" } as const;

function brDate(iso: string) {
  // Data simples (YYYY-MM-DD) não tem fuso; instante completo usa o fuso de quem vê.
  const date = iso.length === 10 ? new Date(`${iso}T12:00:00`) : new Date(iso);
  return date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}

function parseNumber(raw: string): number | null {
  const value = Number(raw.replace(",", "."));
  return raw.trim() && Number.isFinite(value) ? value : null;
}

export function RaioXCard({ role, studentId }: RaioXCardProps) {
  const endpoint =
    role === "TRAINER"
      ? `/api/trainer/students/${studentId}/raio-x`
      : `/api/nutritionist/patients/${studentId}/raio-x`;
  const other = role === "TRAINER" ? "nutricionista" : "personal";

  const [data, setData] = useState<RaioXDTO | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const [protein, setProtein] = useState("");
  const [maxLoss, setMaxLoss] = useState("");

  const apply = useCallback((next: RaioXDTO) => {
    setData(next);
    setProtein(next.goals?.proteinGrams ? String(next.goals.proteinGrams) : "");
    setMaxLoss(
      next.goals?.maxWeeklyLossPct ? String(next.goals.maxWeeklyLossPct).replace(".", ",") : "",
    );
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch(endpoint, { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error();
        const json = (await res.json()) as RaioXDTO;
        if (!cancelled) apply(json);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [endpoint, apply]);

  async function send(id: string, method: "POST" | "PUT", body: unknown) {
    setBusy(id);
    setMessage(null);
    try {
      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage({ text: json.error ?? "Não foi possível concluir agora.", error: true });
        return;
      }
      apply(json.raioX);
      setMessage({ text: json.message, error: false });
    } catch {
      setMessage({ text: "Sem conexão. Tente de novo.", error: true });
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card className="space-y-4" aria-label="Raio-X do Aluno">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-base font-semibold text-[#F5F5F5]">
          <ScanLine className="h-5 w-5 text-[#CDFA48]" aria-hidden="true" />
          Raio-X do Aluno
        </h2>
        {data && (
          <span className="text-xs text-[#A1A1AA]">
            {brDate(data.periodStart)} a {brDate(data.periodEnd)}
          </span>
        )}
      </div>

      {failed ? (
        <p className="text-sm text-[#A1A1AA]">
          Não foi possível carregar o Raio-X. Atualize a página.
        </p>
      ) : !data ? (
        <div className="h-32 animate-pulse rounded-xl bg-[#242424]" />
      ) : (
        <>
          {data.strengthAlarm && (
            <p className="flex items-start gap-2 rounded-xl border border-amber-400/40 bg-amber-500/10 p-3 text-sm font-semibold text-amber-100">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              Alarme de força: o peso e a força estão caindo juntos.
            </p>
          )}
          <p className="text-sm font-medium text-[#F5F5F5]">{data.summary}</p>

          {/* Resultado já medido vem antes: é a resposta ao último ajuste. */}
          {data.followUps
            .filter((f) => f.status !== "WAITING")
            .map((f) => (
              <StrengthFollowUpPanel key={f.adjustedOn} followUp={f} />
            ))}

          <ul className="divide-y divide-white/10">
            {data.rules.map((rule) => {
              const meta = STATUS[rule.status];
              const Icon = meta.icon;
              return (
                <li key={rule.key} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-start gap-3">
                    <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${meta.cls}`} aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-[#F5F5F5]">
                        <strong className="font-semibold">{rule.title}</strong>
                        <span className={`ml-2 text-xs ${meta.cls}`}>{meta.label}</span>
                      </p>
                      <p className="mt-0.5 text-xs text-[#D4D4D8]">{rule.detail}</p>
                      {rule.lastAction && (
                        <p className="mt-1 text-xs text-[#A1A1AA]">
                          {ROLE_LABEL[rule.lastAction.byRole]}{" "}
                          {rule.lastAction.action === "ADJUSTED"
                            ? "marcou como ajustado"
                            : "descartou"}{" "}
                          em {brDate(rule.lastAction.at)}
                        </p>
                      )}
                      {rule.status === "ALERT" && (
                        <div className="mt-2 flex flex-wrap gap-2">
                          {rule.owners.includes(role) && (
                            <Button
                              variant="secondary"
                              className="text-xs"
                              loading={busy === `${rule.key}:ADJUSTED`}
                              disabled={busy !== null}
                              onClick={() =>
                                void send(`${rule.key}:ADJUSTED`, "POST", {
                                  type: "RESOLVE",
                                  rule: rule.key,
                                  action: "ADJUSTED",
                                })
                              }
                            >
                              Já ajustei
                            </Button>
                          )}
                          {data.hasOtherProfessional && (
                            <Button
                              variant="secondary"
                              className="text-xs"
                              loading={busy === `${rule.key}:NOTIFY`}
                              disabled={busy !== null}
                              onClick={() =>
                                void send(`${rule.key}:NOTIFY`, "POST", {
                                  type: "NOTIFY",
                                  rule: rule.key,
                                })
                              }
                            >
                              Avisar {other}
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            className="text-xs"
                            loading={busy === `${rule.key}:DISMISSED`}
                            disabled={busy !== null}
                            onClick={() =>
                              void send(`${rule.key}:DISMISSED`, "POST", {
                                type: "RESOLVE",
                                rule: rule.key,
                                action: "DISMISSED",
                              })
                            }
                          >
                            Descartar
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>

          {data.followUps
            .filter((f) => f.status === "WAITING")
            .map((f) => (
              <StrengthFollowUpPanel key={f.adjustedOn} followUp={f} />
            ))}

          {data.rules.some((r) => r.status === "NOT_SHARED") && (
            <Button
              variant="outline"
              loading={busy === "ACCESS"}
              disabled={busy !== null}
              onClick={() => void send("ACCESS", "POST", { type: "REQUEST_ACCESS" })}
            >
              <Lock className="h-4 w-4" aria-hidden="true" />
              Pedir liberação ao aluno
            </Button>
          )}

          {data.goals && (
            <form
              className="grid gap-3 border-t border-white/10 pt-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
              onSubmit={(e) => {
                e.preventDefault();
                void send("GOALS", "PUT", {
                  proteinGrams: parseNumber(protein),
                  maxWeeklyLossPct: parseNumber(maxLoss),
                });
              }}
            >
              <Input
                label="Meta de proteína (g por dia)"
                inputMode="decimal"
                value={protein}
                onChange={(e) => setProtein(e.target.value)}
              />
              <Input
                label="Perda máxima de peso (% por semana)"
                inputMode="decimal"
                value={maxLoss}
                onChange={(e) => setMaxLoss(e.target.value)}
              />
              <Button type="submit" loading={busy === "GOALS"} disabled={busy !== null}>
                Salvar metas
              </Button>
            </form>
          )}

          <p role="status" className="empty:hidden text-xs">
            {message && (
              <span className={message.error ? "text-red-300" : "text-[#CDFA48]"}>
                {message.text}
              </span>
            )}
          </p>

          <p className="text-xs text-[#A1A1AA]">
            Mostra coincidências nos dados registrados, não é diagnóstico. A decisão é do
            profissional.
          </p>
        </>
      )}
    </Card>
  );
}
