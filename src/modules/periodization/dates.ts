export function blockDates(start: Date, end: Date, days: number[]) {
  if (!Number.isFinite(+start) || !Number.isFinite(+end) || +end < +start || +end - +start > 366 * 86400000)
    throw new RangeError("Período inválido ou superior a um ano.");
  if (!days.length) return [start.toISOString().slice(0,10)];
  const dates: string[] = [];
  for (let time = +start; time <= +end; time += 86400000) {
    const date = new Date(time);
    if (days.includes(date.getUTCDay())) dates.push(date.toISOString().slice(0,10));
  }
  return dates;
}
