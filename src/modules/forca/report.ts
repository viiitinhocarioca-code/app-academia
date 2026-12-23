import { db } from "@/lib/db";
import { addDaysToLocalDate, formatLocalDate, normalizeTimezone } from "@/lib/timezone";
import { buildPdfFromStreams, drawText } from "@/modules/body-evolution/pdf-generator";
import { estimateStrength } from "@/modules/raio-x/engine";
import { APPLICATION_SITES, type ApplicationSite } from "./engine";

const DAYS = 84;
const br = (iso: string) => iso.split("-").reverse().join("/");
const num = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 1 });

/** Relatório que o próprio aluno baixa e leva à consulta. Só descreve registros, sem interpretar. */
export async function buildMedicalReport(studentId: string, now = new Date()): Promise<Buffer> {
  const student = await db.studentProfile.findUniqueOrThrow({
    where: { id: studentId },
    select: { timezone: true, user: { select: { name: true } }, strengthCareEnrollment: true },
  });
  const tz = normalizeTimezone(student.timezone);
  const today = formatLocalDate(now, tz);
  const since = addDaysToLocalDate(today, -DAYS);
  const range = { gte: since, lte: today };
  const [treatments, applications, weights, wellness, weekly, chair, sessions] = await Promise.all([
    db.medicationTreatment.findMany({
      where: { studentId, OR: [{ active: true }, { endedAt: { gte: new Date(`${since}T00:00:00Z`) } }] },
      orderBy: { startedAt: "desc" },
    }),
    db.medicationApplication.findMany({
      where: { studentId, deletedAt: null, localDate: range },
      orderBy: { localDate: "desc" },
    }),
    db.bodyAssessment.findMany({
      where: { studentId, deletedAt: null, needsUserConfirmation: false, localDate: range },
      orderBy: { measuredAt: "asc" },
      select: { localDate: true, weightKg: true },
    }),
    db.dailyWellness.findMany({ where: { studentId, localDate: range }, orderBy: { localDate: "desc" } }),
    db.weeklyStrengthCheckIn.findMany({
      where: { studentId, weekStart: range },
      orderBy: { weekStart: "desc" },
    }),
    db.chairStandTest.findMany({
      where: { studentId, localDate: range },
      orderBy: { localDate: "asc" },
    }),
    db.workoutSession.findMany({
      where: {
        studentId,
        sessionMode: "NORMAL",
        status: { in: ["COMPLETED", "PARTIALLY_COMPLETED"] },
        startedAt: { gte: new Date(`${since}T00:00:00Z`) },
      },
      orderBy: { startedAt: "asc" },
      select: {
        exercises: {
          select: {
            exerciseNameSnapshot: true,
            sets: { where: { completed: true }, select: { loadKg: true, reps: true } },
          },
        },
      },
    }),
  ]);

  const strength = new Map<string, number[]>();
  for (const s of sessions) {
    for (const e of s.exercises) {
      const valid = e.sets.filter((x) => x.loadKg > 0 && x.reps > 0 && x.reps <= 15);
      if (valid.length === 0) continue;
      const best = Math.max(...valid.map((x) => estimateStrength(x.loadKg, x.reps)));
      strength.set(e.exerciseNameSnapshot, [...(strength.get(e.exerciseNameSnapshot) ?? []), best]);
    }
  }

  const pages: string[] = [];
  let page = "";
  let y = 0;
  const newPage = () => {
    if (page) pages.push(page);
    page = "";
    y = 790;
  };
  const line = (text: string, opts: { size?: number; bold?: boolean; gray?: number; gap?: number } = {}) => {
    const { size = 10, bold = false, gray = 0.15, gap = 15 } = opts;
    // Quebra simples por largura estimada da Helvetica.
    const max = Math.floor(515 / (size * 0.5));
    const words = text.split(" ");
    let current = "";
    const flush = () => {
      if (y < 60) newPage();
      page += drawText(40, y, current, size, bold, gray);
      y -= gap;
    };
    for (const word of words) {
      if (current && `${current} ${word}`.length > max) {
        flush();
        current = word;
      } else current = current ? `${current} ${word}` : word;
    }
    flush();
  };
  const section = (title: string) => {
    y -= 8;
    if (y < 100) newPage();
    line(title, { size: 12, bold: true, gap: 18 });
  };

  newPage();
  line("Acompanhamento para a consulta", { size: 18, bold: true, gap: 24 });
  line(`${student.user.name} · ${br(since)} a ${br(today)}`, { size: 11, gap: 16 });
  line("Registros feitos pelo próprio paciente no ApexFit. Não é laudo nem diagnóstico.", {
    size: 9,
    gray: 0.4,
  });

  section("Medicamento, conforme informado pelo paciente");
  if (treatments.length === 0) line("Nenhum registrado.");
  for (const t of treatments) {
    line(
      `${t.productName}, ${t.doseLabel}, ${t.frequency === "DAILY" ? "todos os dias" : "uma vez por semana"}, desde ${br(formatLocalDate(t.startedAt, tz))}${t.endedAt ? ` até ${br(formatLocalDate(t.endedAt, tz))}` : ""}`,
    );
  }

  section(`Aplicações (${applications.length})`);
  if (applications.length === 0) line("Nenhuma registrada no período.");
  for (const a of applications.slice(0, 16)) {
    line(
      `${br(a.localDate)}${a.localTime ? ` às ${a.localTime}` : ""} · ${a.doseLabel} · ${APPLICATION_SITES[a.site as ApplicationSite] ?? a.site}`,
    );
  }

  section("Peso");
  if (student.strengthCareEnrollment?.hideNumbers) line("Não incluído neste relatório.");
  else if (weights.length === 0) line("Nenhuma pesagem no período.");
  else {
    const first = weights[0];
    const last = weights[weights.length - 1];
    line(
      `De ${num(first.weightKg)} kg (${br(first.localDate)}) para ${num(last.weightKg)} kg (${br(last.localDate)}), em ${weights.length} pesagens.`,
    );
  }

  section("Força no treino (carga ajustada pelas repetições)");
  const compared = [...strength.entries()].filter(([, v]) => v.length >= 4);
  if (compared.length === 0) line("Poucos treinos para comparar.");
  for (const [name, values] of compared.slice(0, 10)) {
    const start = (values[0] + values[1]) / 2;
    const end = (values[values.length - 1] + values[values.length - 2]) / 2;
    const pct = Math.round((end / start - 1) * 100);
    line(`${name}: ${pct > 0 ? "+" : ""}${pct}% entre os primeiros e os últimos treinos do período`);
  }

  section("Teste da cadeira (vezes que senta e levanta em 30 segundos)");
  line(chair.length ? chair.map((c) => `${br(c.localDate)}: ${c.repetitions}`).join(" · ") : "Não realizado.");

  section("Sintomas nos dias registrados");
  if (wellness.length === 0) line("Nenhum registro.");
  else {
    const labels: Record<string, string> = {
      LOW_ENERGY: "pouca energia",
      MILD_NAUSEA: "enjoo leve",
      STRONG_NAUSEA: "enjoo forte",
      VOMITING: "vômito",
      DIARRHEA: "diarreia",
      DIZZINESS: "tontura",
      CHEST_PAIN: "dor no peito",
      FAINTING: "desmaio",
      SEVERE_BREATHLESSNESS: "falta de ar forte",
      SEVERE_ABDOMINAL_PAIN: "dor abdominal intensa",
      PERSISTENT_VOMITING: "vômito que não para",
    };
    const counts = new Map<string, number>();
    for (const w of wellness) {
      for (const key of [...w.symptoms, ...w.redFlags]) counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    line(`${wellness.length} dias registrados.`);
    for (const [key, n] of [...counts].sort((a, b) => b[1] - a[1])) {
      line(`${labels[key] ?? key}: ${n} ${n === 1 ? "dia" : "dias"}`);
    }
    const alerts = wellness.filter((w) => w.redFlags.length > 0);
    if (alerts.length) line(`Dias com sinal de alerta: ${alerts.map((a) => br(a.localDate)).join(", ")}`, { bold: true });
  }

  section("Check-in semanal (1 = muito baixo, 5 = muito alto)");
  if (weekly.length === 0) line("Nenhum registro.");
  for (const w of weekly) {
    line(
      `Semana de ${br(w.weekStart)}: apetite ${w.appetite}, energia ${w.energy}, comeu como planejado em ${w.daysAteAsPlanned} de 7 dias`,
    );
  }
  pages.push(page);
  return buildPdfFromStreams(pages);
}
