/**
 * Funções puras de apresentação do histórico de treinos (linha do tempo por mês,
 * status, progresso, formatação). Sem acesso a banco: seguras para o cliente.
 */
import type { HistorySessionDTO } from "@/modules/workouts/protocol-history";

export type SessionTone = "lime" | "blue" | "green" | "amber" | "neutral";

export interface SessionStatusMeta {
  label: string;
  tone: SessionTone;
}

/** Mapeia o status REAL da sessão. Nunca infere conclusão por horas ou carga. */
export function getSessionStatusMeta(status: string): SessionStatusMeta {
  switch (status) {
    case "COMPLETED":
      return { label: "Concluído", tone: "green" };
    case "PARTIALLY_COMPLETED":
      return { label: "Parcial", tone: "amber" };
    case "IN_PROGRESS":
      return { label: "Em andamento", tone: "lime" };
    case "PAUSED":
      return { label: "Pausado", tone: "blue" };
    case "ABANDONED":
      return { label: "Abandonado", tone: "neutral" };
    default:
      return { label: status, tone: "neutral" };
  }
}

export function getExerciseStatusLabel(status: string): string {
  switch (status) {
    case "COMPLETED":
      return "Concluído";
    case "PARTIAL":
      return "Parcial";
    case "SKIPPED":
      return "Pulado";
    case "IN_PROGRESS":
      return "Em andamento";
    case "PENDING":
      return "Pendente";
    default:
      return status;
  }
}

export function isSessionResumable(status: string): boolean {
  return status === "IN_PROGRESS" || status === "PAUSED";
}

/** Percentual 0–100 (inteiro). Denominador zero devolve 0. */
export function sessionProgressPercent(completed: number, prescribed: number): number {
  if (!Number.isFinite(prescribed) || prescribed <= 0) return 0;
  const pct = Math.round((Math.max(0, completed) / prescribed) * 100);
  return Math.min(100, pct);
}

/** Minutos exibíveis, ou null quando a duração não é conhecida. */
export function sessionDurationMinutes(durationSeconds: number | null | undefined): number | null {
  if (!durationSeconds || durationSeconds <= 0) return null;
  return Math.max(1, Math.round(durationSeconds / 60));
}

/** Volume exibível (kg), ou null quando não há carga externa registrada. */
export function sessionVolumeKg(session: Pick<HistorySessionDTO, "totalVolumeKg">): number | null {
  return session.totalVolumeKg > 0 ? Math.round(session.totalVolumeKg) : null;
}

export interface TimelineEntry {
  session: HistorySessionDTO;
  /** Dia do mês com dois dígitos, no fuso do aluno. */
  day: string;
  /** Mês abreviado em pt-BR, sem ponto (ex.: "dez"). */
  monthShort: string;
}

export interface TimelineGroup {
  /** `AAAA-MM`, no fuso do aluno. */
  key: string;
  /** Ex.: "Dezembro 2026". */
  label: string;
  entries: TimelineEntry[];
}

function capitalize(text: string): string {
  return text.length === 0 ? text : text[0].toUpperCase() + text.slice(1);
}

function localParts(iso: string, timeZone: string) {
  const date = new Date(iso);
  const fmt = new Intl.DateTimeFormat("pt-BR", {
    timeZone,
    year: "numeric",
    month: "long",
    day: "2-digit",
  });
  const short = new Intl.DateTimeFormat("pt-BR", { timeZone, month: "short" });
  const numeric = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
  });
  const parts = fmt.formatToParts(date);
  const pick = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const ym = numeric.format(date).slice(0, 7);
  return {
    day: pick("day"),
    monthLong: pick("month"),
    year: pick("year"),
    monthShort: short.format(date).replace(".", "").toLowerCase(),
    key: ym,
  };
}

/**
 * Agrupa por mês/ano no fuso do aluno. Ordem decrescente por data/hora real
 * e, em empate, por ID (estável).
 */
export function groupSessionsByMonth(
  sessions: HistorySessionDTO[],
  timeZone: string,
): TimelineGroup[] {
  const sorted = [...sessions].sort(
    (a, b) =>
      new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime() ||
      b.id.localeCompare(a.id),
  );
  const groups: TimelineGroup[] = [];
  const byKey = new Map<string, TimelineGroup>();
  for (const session of sorted) {
    const p = localParts(session.startedAt, timeZone);
    let group = byKey.get(p.key);
    if (!group) {
      group = { key: p.key, label: `${capitalize(p.monthLong)} ${p.year}`, entries: [] };
      byKey.set(p.key, group);
      groups.push(group);
    }
    group.entries.push({ session, day: p.day, monthShort: p.monthShort });
  }
  return groups;
}

/** Data completa dd/mm/aaaa no fuso do aluno. */
export function formatLocalDatePt(iso: string, timeZone: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(d);
}

export function formatKgPt(value: number): string {
  return `${value.toLocaleString("pt-BR", { maximumFractionDigits: 2 })} kg`;
}

/**
 * Divide a lista de grupos em páginas incrementais (por quantidade de sessões),
 * mantendo os cabeçalhos de mês coerentes.
 */
export function limitTimelineGroups(groups: TimelineGroup[], maxEntries: number): TimelineGroup[] {
  const result: TimelineGroup[] = [];
  let remaining = Math.max(0, maxEntries);
  for (const g of groups) {
    if (remaining <= 0) break;
    const entries = g.entries.slice(0, remaining);
    remaining -= entries.length;
    result.push({ ...g, entries });
  }
  return result;
}

/** Chave do protocolo/versão a que a sessão pertence (igual à usada no relatório). */
export function sessionPlanKey(
  s: Pick<HistorySessionDTO, "planId" | "planName" | "planVersion">,
): string {
  return s.planId ?? `snapshot::${s.planName}::v${s.planVersion}`;
}

/**
 * Separa o rótulo da divisão em título e subtítulo.
 * "Treino C — Pernas e ombros" → { title: "Treino C", subtitle: "Pernas e ombros" }.
 * Rótulos sem separador (nomes personalizados, Unicode, longos) ficam inteiros no título.
 */
export function splitDayLabel(label: string): { title: string; subtitle: string | null } {
  const sep = [" — ", " · ", " - "].find((s) => label.includes(s));
  if (!sep) return { title: label.trim(), subtitle: null };
  const idx = label.indexOf(sep);
  const title = label.slice(0, idx).trim();
  const subtitle = label.slice(idx + sep.length).trim();
  return { title: title || label.trim(), subtitle: subtitle || null };
}

export function formatDayTitle(label: string): string {
  const { title, subtitle } = splitDayLabel(label);
  return subtitle ? `${title} · ${subtitle}` : title;
}

/**
 * Só aceita retorno para caminhos internos do app (evita redirecionamento aberto).
 */
export function safeReturnPath(raw: string | null | undefined, fallback = "/app/historico"): string {
  if (!raw) return fallback;
  if (!(raw === "/app" || raw.startsWith("/app/") || raw.startsWith("/app?")) || raw.startsWith("//") || raw.includes("\\")) return fallback;
  return raw;
}

/** Dia (2 dígitos) e mês abreviado pt-BR de um instante, no fuso informado. */
export function timelineDateParts(
  iso: string,
  timeZone: string,
): { day: string; monthShort: string } {
  const p = localParts(iso, timeZone);
  return { day: p.day, monthShort: p.monthShort };
}
