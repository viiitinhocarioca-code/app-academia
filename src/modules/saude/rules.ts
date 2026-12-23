/**
 * Minha Saúde — regras puras (sem banco). Testáveis e sem efeito colateral.
 * A agenda segue SEMPRE a prescrição: nunca é recalculada por atraso ou antecipação.
 */
import { addDaysToLocalDate, getLocalDayOfWeek } from "@/lib/timezone";
import type { TreatmentStatus } from "./contracts";

export function deriveTreatmentStatus(t: {
  active: boolean;
  pausedAt: Date | null;
  endedAt: Date | null;
}): TreatmentStatus {
  if (!t.active || t.endedAt) return "ENDED";
  if (t.pausedAt) return "PAUSED";
  return "ACTIVE";
}

export interface ScheduleVersion {
  scheduleType: string;
  intervalDays: number | null;
  weekday: number | null;
  timeOfDay: string;
  effectiveFrom: string;
  effectiveTo: string | null;
}

function daysBetween(a: string, b: string): number {
  const toMs = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
  return Math.round((toMs(b) - toMs(a)) / 86_400_000);
}

/** A data cai na agenda desta versão da prescrição? (ancorada na vigência, nunca na última aplicação) */
export function isScheduledOn(v: ScheduleVersion, date: string): boolean {
  if (date < v.effectiveFrom) return false;
  if (v.effectiveTo && date > v.effectiveTo) return false;
  switch (v.scheduleType) {
    case "DAILY":
      return true;
    case "WEEKLY":
      return v.weekday !== null && getLocalDayOfWeek(date) === v.weekday;
    case "EVERY_N_DAYS":
      return (
        v.intervalDays !== null &&
        v.intervalDays > 0 &&
        daysBetween(v.effectiveFrom, date) % v.intervalDays === 0
      );
    default:
      return false;
  }
}

/** Datas agendadas num intervalo [from, to], considerando todas as versões da prescrição. */
export function scheduledDatesInRange(
  versions: ScheduleVersion[],
  from: string,
  to: string,
): Array<{ date: string; time: string }> {
  const out: Array<{ date: string; time: string }> = [];
  for (let d = from; d <= to; d = addDaysToLocalDate(d, 1)) {
    // Em caso de sobreposição, vale a versão mais recente.
    const v = [...versions].reverse().find((x) => isScheduledOn(x, d));
    if (v) out.push({ date: d, time: v.timeOfDay });
    if (out.length > 800) break;
  }
  return out;
}

/** Próxima data prescrita a partir de hoje (inclusive). Não depende de aplicações já feitas. */
export function nextScheduled(
  versions: ScheduleVersion[],
  today: string,
  horizonDays = 120,
): { date: string; time: string } | null {
  const end = addDaysToLocalDate(today, horizonDays);
  return scheduledDatesInRange(versions, today, end)[0] ?? null;
}

export type ScheduledState = "REGISTERED" | "SCHEDULED" | "UNCONFIRMED";

/** Agendada ≠ realizada: sem registro, uma data passada fica "sem confirmação" (nunca vira registro sozinha). */
export function scheduledState(date: string, today: string, hasApplication: boolean): ScheduledState {
  if (hasApplication) return "REGISTERED";
  return date < today ? "UNCONFIRMED" : "SCHEDULED";
}

const fmt = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 3 });

/**
 * Divergência neutra entre o informado e a prescrição vigente. Nunca bloqueia o registro
 * e nunca altera a prescrição.
 */
export function divergenceNote(input: {
  doseMg: number | null;
  volumeMl: number | null;
  prescribedDoseMg: number | null;
  prescribedVolumeMl: number | null;
}): string | null {
  const parts: string[] = [];
  if (
    input.doseMg !== null &&
    input.prescribedDoseMg !== null &&
    Math.abs(input.doseMg - input.prescribedDoseMg) > 1e-9
  ) {
    parts.push(`dose informada ${fmt(input.doseMg)} mg, prescrição ${fmt(input.prescribedDoseMg)} mg`);
  }
  if (
    input.volumeMl !== null &&
    input.prescribedVolumeMl !== null &&
    Math.abs(input.volumeMl - input.prescribedVolumeMl) > 1e-9
  ) {
    parts.push(`volume informado ${fmt(input.volumeMl)} mL, prescrição ${fmt(input.prescribedVolumeMl)} mL`);
  }
  return parts.length > 0
    ? `Diferença em relação à prescrição vigente (${parts.join("; ")}). Vale conferir com o profissional.`
    : null;
}

/** Versão da prescrição vigente numa data. */
export function versionOnDate<T extends { effectiveFrom: string; effectiveTo: string | null; version: number }>(
  versions: T[],
  date: string,
): T | null {
  const candidates = versions
    .filter((v) => v.effectiveFrom <= date && (!v.effectiveTo || date <= v.effectiveTo))
    .sort((a, b) => b.version - a.version);
  return candidates[0] ?? null;
}

export interface StockAlert {
  kind: "LOW_STOCK" | "EXPIRING_SOON" | "EXPIRED" | "CHECK_STOCK";
  lotId?: string;
  message: string;
}

export function lotBalance(movements: Array<{ quantity: number }>): number {
  return Number(movements.reduce((s, m) => s + m.quantity, 0).toFixed(2));
}

/** Alertas de estoque sem estimar doses restantes (só saldo na unidade do lote e validade). */
export function stockAlerts(
  lots: Array<{ id: string; label: string; balance: number; expiresOn: string | null; stockUnit: string }>,
  today: string,
  lowStockThreshold: number,
  expiryWindowDays = 30,
): StockAlert[] {
  const alerts: StockAlert[] = [];
  const horizon = addDaysToLocalDate(today, expiryWindowDays);
  for (const lot of lots) {
    if (lot.expiresOn && lot.expiresOn < today && lot.balance > 0) {
      alerts.push({ kind: "EXPIRED", lotId: lot.id, message: `${lot.label}: validade vencida.` });
    } else if (lot.expiresOn && lot.expiresOn <= horizon && lot.balance > 0) {
      alerts.push({ kind: "EXPIRING_SOON", lotId: lot.id, message: `${lot.label}: validade próxima.` });
    }
    if (lot.balance < 0) {
      alerts.push({
        kind: "CHECK_STOCK",
        lotId: lot.id,
        message: `${lot.label}: saldo negativo, vale conferir o estoque.`,
      });
    }
  }
  const total = lots.reduce((s, l) => s + Math.max(0, l.balance), 0);
  if (lots.length > 0 && total <= lowStockThreshold) {
    alerts.push({ kind: "LOW_STOCK", message: "Estoque baixo." });
  }
  return alerts;
}
