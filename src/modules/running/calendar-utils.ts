import { addDaysToLocalDate } from "@/lib/timezone";
import type {
  RunningScheduledWorkoutDTO,
  RunningSessionDTO,
} from "./contracts";

export const WEEKDAY_LABELS_MON_FIRST = [
  "SEG",
  "TER",
  "QUA",
  "QUI",
  "SEX",
  "SÁB",
  "DOM",
] as const;

export const WEEKDAY_INITIALS_MON_FIRST = [
  "S",
  "T",
  "Q",
  "Q",
  "S",
  "S",
  "D",
] as const;

const WEEKDAY_FULL_PT = [
  "Domingo",
  "Segunda-feira",
  "Terça-feira",
  "Quarta-feira",
  "Quinta-feira",
  "Sexta-feira",
  "Sábado",
] as const;

const WEEKDAY_SHORT_CAP_PT = [
  "Domingo",
  "Segunda",
  "Terça",
  "Quarta",
  "Quinta",
  "Sexta",
  "Sábado",
] as const;

const MONTH_LOWER_PT = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
] as const;

const MONTH_SHORT_PT = [
  "jan",
  "fev",
  "mar",
  "abr",
  "mai",
  "jun",
  "jul",
  "ago",
  "set",
  "out",
  "nov",
  "dez",
] as const;

const MONTH_CAP_PT = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
] as const;

export type CalendarDayVisualStatus =
  | "SCHEDULED"
  | "COMPLETED"
  | "REST"
  | "EMPTY";

export interface CalendarDaySummary {
  date: string;
  dayNumber: number;
  status: CalendarDayVisualStatus;
  workouts: RunningScheduledWorkoutDTO[];
  sessions: RunningSessionDTO[];
  isToday: boolean;
  isLocked: boolean;
  isMissed: boolean;
  isPartial: boolean;
  hasPrescribedRest: boolean;
  totalKmCompleted: number;
}

export function parseIsoDateParts(isoDate: string): {
  year: number;
  monthIndex0: number;
  day: number;
  dayOfWeekJs: number;
} {
  const [y, m, d] = isoDate.split("-").map(Number);
  const year = Number.isFinite(y) ? y : 1970;
  const monthIndex0 = Number.isFinite(m) ? Math.max(0, Math.min(11, m - 1)) : 0;
  const day = Number.isFinite(d) ? d : 1;
  const dt = new Date(Date.UTC(year, monthIndex0, day, 12, 0, 0));
  return {
    year,
    monthIndex0,
    day,
    dayOfWeekJs: dt.getUTCDay(),
  };
}

/**
 * Retorna os 7 dias (YYYY-MM-DD) de segunda a domingo que contêm anchorDate.
 */
export function getMondayWeekDates(anchorDate: string): string[] {
  const { dayOfWeekJs } = parseIsoDateParts(anchorDate);
  const monIndex = (dayOfWeekJs + 6) % 7;
  const monday = addDaysToLocalDate(anchorDate, -monIndex);
  return Array.from({ length: 7 }, (_, i) => addDaysToLocalDate(monday, i));
}

/**
 * Retorna uma grade mensal (Segunda..Domingo) preenchida com null à esquerda
 * para alinhar o dia 1 ao dia real da semana.
 */
export function getMonthCalendarGrid(
  year: number,
  monthIndex0: number,
): Array<string | null> {
  const first = new Date(Date.UTC(year, monthIndex0, 1, 12, 0, 0));
  const leadingNulls = (first.getUTCDay() + 6) % 7;
  const daysInMonth = new Date(Date.UTC(year, monthIndex0 + 1, 0, 12, 0, 0)).getUTCDate();
  const grid: Array<string | null> = Array.from({ length: leadingNulls }, () => null);
  const mm = String(monthIndex0 + 1).padStart(2, "0");
  for (let d = 1; d <= daysInMonth; d++) {
    grid.push(`${year}-${mm}-${String(d).padStart(2, "0")}`);
  }
  while (grid.length % 7 !== 0) {
    grid.push(null);
  }
  return grid;
}

export function formatPtFullDate(isoDate: string): string {
  const { day, monthIndex0, dayOfWeekJs } = parseIsoDateParts(isoDate);
  return `${WEEKDAY_FULL_PT[dayOfWeekJs]}, ${day} de ${MONTH_LOWER_PT[monthIndex0]}`;
}

export function formatPtWeekdayShort(isoDate: string): string {
  const { dayOfWeekJs } = parseIsoDateParts(isoDate);
  return WEEKDAY_SHORT_CAP_PT[dayOfWeekJs];
}

export function formatPtDayMonth(isoDate: string): string {
  const { day, monthIndex0 } = parseIsoDateParts(isoDate);
  return `${day} de ${MONTH_LOWER_PT[monthIndex0]}`;
}

export function formatShortDayLabel(isoDate: string): string {
  const { day, monthIndex0 } = parseIsoDateParts(isoDate);
  return `${day} ${MONTH_SHORT_PT[monthIndex0]}`;
}

export function formatDateHeadingBr(isoDate: string): string {
  const { year, monthIndex0, day } = parseIsoDateParts(isoDate);
  return `${String(day).padStart(2, "0")}/${String(monthIndex0 + 1).padStart(2, "0")} · ${year}`;
}

export function formatPtMonthYear(year: number, monthIndex0: number): string {
  const idx = Math.max(0, Math.min(11, monthIndex0));
  return `${MONTH_CAP_PT[idx]} ${year}`;
}

export function formatKmPtBr(km: number, decimals = 1): string {
  return km.toFixed(decimals).replace(".", ",");
}

/**
 * Formata pace no padrão compacto 5'17" (ou "—" quando inválido/ausente).
 */
export function formatPacePrime(secPerKm: number | null | undefined): string {
  if (
    typeof secPerKm !== "number" ||
    !Number.isFinite(secPerKm) ||
    secPerKm <= 0
  ) {
    return "—";
  }
  const rounded = Math.round(secPerKm);
  const min = Math.floor(rounded / 60);
  const sec = rounded % 60;
  return `${min}'${String(sec).padStart(2, "0")}"`;
}

export interface ManualRunValidationResult {
  valid: boolean;
  error?: string;
  distanceKm?: number;
  durationSeconds?: number;
}

/**
 * Valida entrada manual de corrida (Rua/Esteira). Nunca trata registro manual como GPS.
 */
export function validateManualRunInput(
  distRaw: string,
  minsRaw: string,
): ManualRunValidationResult {
  const distNorm = distRaw.trim().replace(",", ".");
  const minsNorm = minsRaw.trim().replace(",", ".");
  if (!distNorm || !minsNorm) {
    return {
      valid: false,
      error: "Informe a distância (km) e a duração (minutos).",
    };
  }
  const distanceKm = Number(distNorm);
  const minutes = Number(minsNorm);
  if (!Number.isFinite(distanceKm) || distanceKm <= 0) {
    return {
      valid: false,
      error: "A distância deve ser um número maior que zero (km).",
    };
  }
  if (distanceKm > 250) {
    return {
      valid: false,
      error: "Verifique a distância informada (máximo 250 km por atividade).",
    };
  }
  if (!Number.isFinite(minutes) || minutes <= 0) {
    return {
      valid: false,
      error: "A duração deve ser um número maior que zero (minutos).",
    };
  }
  const durationSeconds = Math.round(minutes * 60);
  const speedKmH = distanceKm / (durationSeconds / 3600);
  if (speedKmH > 30) {
    return {
      valid: false,
      error:
        "Velocidade média acima de 30 km/h parece inconsistente. Confira distância e tempo.",
    };
  }
  if (speedKmH < 1) {
    return {
      valid: false,
      error:
        "Velocidade média abaixo de 1 km/h parece inconsistente. Confira distância e tempo.",
    };
  }
  return { valid: true, distanceKm, durationSeconds };
}

/**
 * Resolve o estado real de um dia no calendário a partir dos dados persistidos.
 * Regra V2_03_Mascote: NUNCA deduz descanso automaticamente a partir de dias vazios.
 * Um dia só é "REST" quando existe agendamento explícito de descanso (isRestDay / status === "REST").
 */
export function resolveDaySummary(
  date: string,
  opts: {
    workouts: RunningScheduledWorkoutDTO[];
    sessions: RunningSessionDTO[];
    /** Mantido por compatibilidade de assinatura; não deduz descanso em dias vazios. */
    prescriptionRestDays?: number[];
    todayDate: string;
  },
): CalendarDaySummary {
  const { day } = parseIsoDateParts(date);
  const dayWorkouts = opts.workouts.filter((w) => w.scheduledDate === date);
  const daySessions = opts.sessions.filter(
    (s) => s.localDate === date && s.status === "COMPLETED",
  );

  const totalKmCompleted = Number(
    daySessions.reduce((acc, s) => acc + (s.distanceKm || 0), 0).toFixed(2),
  );

  const hasCompletedWorkout = dayWorkouts.some((w) => w.status === "COMPLETED");
  const isPartial = dayWorkouts.some((w) => w.status === "PARTIAL");
  const nonRestWorkouts = dayWorkouts.filter((w) => !w.isRestDay && w.status !== "REST");
  const hasRestWorkout = dayWorkouts.some((w) => w.isRestDay || w.status === "REST");
  const isLocked =
    nonRestWorkouts.length > 0 && nonRestWorkouts.every((w) => w.isLocked);
  const isMissed =
    daySessions.length === 0 &&
    nonRestWorkouts.some(
      (w) =>
        w.status === "MISSED" ||
        (w.scheduledDate < opts.todayDate && w.status === "SCHEDULED"),
    );

  let status: CalendarDayVisualStatus;
  if (daySessions.length > 0 || hasCompletedWorkout || isPartial) {
    status = "COMPLETED";
  } else if (nonRestWorkouts.length > 0) {
    status = "SCHEDULED";
  } else if (hasRestWorkout) {
    status = "REST";
  } else {
    status = "EMPTY";
  }

  return {
    date,
    dayNumber: day,
    status,
    workouts: dayWorkouts,
    sessions: daySessions,
    isToday: date === opts.todayDate,
    isLocked,
    isMissed,
    isPartial,
    hasPrescribedRest: hasRestWorkout,
    totalKmCompleted,
  };
}
