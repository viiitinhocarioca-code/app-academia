const FALLBACK_TIMEZONE = "America/Sao_Paulo";

export function normalizeTimezone(timeZone?: string | null): string {
  const candidate = timeZone?.trim() || FALLBACK_TIMEZONE;
  try {
    new Intl.DateTimeFormat("en-CA", { timeZone: candidate }).format(new Date());
    return candidate;
  } catch {
    return FALLBACK_TIMEZONE;
  }
}

export function formatLocalDate(
  date: Date = new Date(),
  timeZone: string = FALLBACK_TIMEZONE,
): string {
  const tz = normalizeTimezone(timeZone);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function parseLocalDateUtcNoon(localDate: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(localDate.trim());
  if (!match) {
    throw new Error(`Data local inválida (esperado YYYY-MM-DD): ${localDate}`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return new Date(Date.UTC(year, month - 1, day, 12, 0, 0, 0));
}

export function addDaysToLocalDate(localDate: string, deltaDays: number): string {
  const dt = parseLocalDateUtcNoon(localDate);
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

/**
 * Retorna dia da semana JS (0 = Domingo ... 6 = Sábado) para uma data YYYY-MM-DD.
 */
export function getLocalDayOfWeek(localDate: string): number {
  return parseLocalDateUtcNoon(localDate).getUTCDay();
}

/**
 * Retorna a semana Segunda -> Domingo contendo `anchorLocalDate`.
 */
export function getWeekDateRange(anchorLocalDate: string): {
  startDate: string;
  endDate: string;
  dates: string[];
} {
  const dow = getLocalDayOfWeek(anchorLocalDate); // 0=Dom..6=Sab
  const offsetFromMonday = dow === 0 ? -6 : 1 - dow;
  const startDate = addDaysToLocalDate(anchorLocalDate, offsetFromMonday);
  const dates: string[] = [];
  for (let i = 0; i < 7; i++) {
    dates.push(addDaysToLocalDate(startDate, i));
  }
  return {
    startDate,
    endDate: dates[6],
    dates,
  };
}

export function getMonthDateRange(anchorLocalDate: string): {
  startDate: string;
  endDate: string;
} {
  const [yearStr, monthStr] = anchorLocalDate.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return {
    startDate: `${yearStr}-${monthStr}-01`,
    endDate: `${yearStr}-${monthStr}-${String(lastDay).padStart(2, "0")}`,
  };
}
