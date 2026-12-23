import "dotenv/config";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { db } from "../src/lib/db";
import { getStudentHistoryReport, getStudentHomeData } from "../src/modules/student/service";
import {
  buildProtocolHistoryCsv,
  buildProtocolHistoryReport,
  type ProtocolPlanInput,
  type ProtocolSessionInput,
} from "../src/modules/workouts/protocol-history";
import {
  formatDayTitle,
  getSessionStatusMeta,
  groupSessionsByMonth,
  limitTimelineGroups,
  safeReturnPath,
  sessionDurationMinutes,
  sessionProgressPercent,
  sessionVolumeKg,
  splitDayLabel,
} from "../src/modules/workouts/history-view";
import {
  BACKGROUND_CATALOG,
  GENERIC_BACKGROUND_ID,
  resolveSessionBackground,
} from "../src/modules/workouts/session-backgrounds";

function plan(overrides: Partial<ProtocolPlanInput> = {}): ProtocolPlanInput {
  return {
    id: "plan_1",
    name: "Hipertrofia ABC",
    version: 1,
    status: "PUBLISHED",
    isActive: true,
    startsAt: "2026-12-15T12:00:00.000Z",
    days: [],
    ...overrides,
  };
}

function session(
  id: string,
  startedAt: string,
  overrides: Partial<ProtocolSessionInput> = {},
): ProtocolSessionInput {
  return {
    id,
    planId: "plan_1",
    planName: "Hipertrofia ABC",
    planVersion: 1,
    dayLabel: "Treino A — Peito",
    status: "COMPLETED",
    startedAt,
    durationSeconds: 3000,
    exercises: [
      {
        id: `${id}_ex1`,
        exerciseId: "ex_supino",
        name: "Supino reto",
        muscleGroup: "Peito",
        equipment: "Barra livre",
        status: "COMPLETED",
        prescribedSets: 3,
        prescribedReps: "8-10",
        sets: [1, 2, 3].map((n) => ({ setNumber: n, reps: 10, loadKg: 40 })),
      },
    ],
    ...overrides,
  };
}

describe("Fundos do treino (catálogo e resolução)", () => {
  it("catálogo tem os 8 assets com IDs estáveis e sem ID por letra", () => {
    assert.equal(BACKGROUND_CATALOG.length, 8);
    assert.equal(new Set(BACKGROUND_CATALOG.map((a) => a.id)).size, 8);
    for (const a of BACKGROUND_CATALOG) {
      assert.match(a.id, /^gym\.[a-z0-9-]+$/);
      assert.ok(a.variants.length >= 3);
    }
  });

  it("escolha explícita do personal vence a automática", () => {
    const r = resolveSessionBackground({
      explicitAssetId: "gym.cardio-esteira-remo",
      profile: {
        dayName: "Pernas",
        exercises: [{ name: "Leg press 45°", muscleGroup: "Quadríceps", equipment: "Máquina" }],
      },
    });
    assert.equal(r.id, "gym.cardio-esteira-remo");
    assert.equal(r.source, "explicit");
  });

  it("ID explícito inválido cai na resolução automática", () => {
    const r = resolveSessionBackground({
      explicitAssetId: "gym.nao-existe",
      profile: {
        dayName: "Pernas e ombros",
        exercises: [{ name: "Leg press 45°", muscleGroup: "Quadríceps", equipment: "Máquina articulada" }],
      },
    });
    assert.notEqual(r.source, "explicit");
  });

  it("pernas predominantes resolvem leg press, independente da letra", () => {
    const profile = {
      dayName: "Pernas e ombros",
      exercises: [
        { name: "Agachamento livre com barra", muscleGroup: "Quadríceps", equipment: "Barra livre" },
        { name: "Leg press 45°", muscleGroup: "Quadríceps", equipment: "Máquina articulada" },
        { name: "Mesa flexora", muscleGroup: "Posterior de coxa", equipment: "Máquina articulada" },
        { name: "Desenvolvimento com halteres", muscleGroup: "Ombros", equipment: "Halteres" },
      ],
    };
    assert.equal(resolveSessionBackground({ profile }).id, "gym.leg-press-45");
  });

  it("dados reais do seed (caixa alta, plural) também resolvem leg press", () => {
    const r = resolveSessionBackground({
      profile: {
        dayName: "Pernas e Ombros",
        exercises: [
          { name: "Agachamento Livre com Barra", muscleGroup: "Quadríceps", equipment: "Barra Livre" },
          { name: "Leg Press 45°", muscleGroup: "Quadríceps", equipment: "Máquina Articulada" },
          { name: "Mesa Flexora", muscleGroup: "Posteriores de Coxa", equipment: "Máquina Articulada" },
          { name: "Desenvolvimento com Halteres", muscleGroup: "Ombros", equipment: "Halteres" },
        ],
      },
    });
    assert.equal(r.id, "gym.leg-press-45");
  });

  it("peito resolve banco regulável; costas resolve estação de polia; cardio resolve esteira", () => {
    const one = (name: string, muscleGroup: string, equipment: string) =>
      resolveSessionBackground({ profile: { exercises: [{ name, muscleGroup, equipment }] } }).id;
    assert.equal(one("Supino inclinado", "Peito", "Banco"), "gym.banco-regulavel");
    assert.equal(one("Puxada alta", "Costas", "Polia"), "gym.estacao-polia");
    assert.equal(one("Corrida leve", "Cardio", "Esteira"), "gym.cardio-esteira-remo");
  });

  it("perfil misto/empatado, vazio ou sem catálogo usa academia genérica", () => {
    assert.equal(
      resolveSessionBackground({
        profile: {
          exercises: [
            { name: "Supino", muscleGroup: "Peito", equipment: "Banco" },
            { name: "Puxada", muscleGroup: "Costas", equipment: "Polia" },
          ],
        },
      }).id,
      GENERIC_BACKGROUND_ID,
    );
    assert.equal(resolveSessionBackground({ profile: { exercises: [] } }).id, GENERIC_BACKGROUND_ID);
    assert.equal(resolveSessionBackground({}).id, GENERIC_BACKGROUND_ID);
  });

  it("palavra inteira: 'sombrio' não casa com 'ombro'", () => {
    const r = resolveSessionBackground({
      profile: { exercises: [{ name: "Exercício sombrio", muscleGroup: "Geral", equipment: "Livre" }] },
    });
    assert.equal(r.id, GENERIC_BACKGROUND_ID);
  });
});

describe("Linha do tempo do histórico", () => {
  it("agrupa por mês/ano no fuso do aluno, em ordem decrescente", () => {
    const report = buildProtocolHistoryReport({
      plans: [plan()],
      timeZone: "America/Sao_Paulo",
      sessions: [
        session("a", "2026-11-26T13:00:00.000Z"),
        session("b", "2026-12-21T13:00:00.000Z"),
        // 02:00Z de 01/12 ainda é 30/11 em São Paulo
        session("c", "2026-12-01T02:00:00.000Z"),
      ],
    });
    const groups = groupSessionsByMonth(report.sessions, report.timeZone);
    assert.deepEqual(
      groups.map((g) => g.label),
      ["Dezembro 2026", "Novembro 2026"],
    );
    assert.deepEqual(
      groups[0].entries.map((e) => e.session.id),
      ["b"],
    );
    assert.deepEqual(
      groups[1].entries.map((e) => [e.session.id, e.day, e.monthShort]),
      [
        ["c", "30", "nov"],
        ["a", "26", "nov"],
      ],
    );
  });

  it("virada de ano separa os grupos", () => {
    const report = buildProtocolHistoryReport({
      plans: [plan()],
      sessions: [session("x", "2027-01-03T15:00:00.000Z"), session("y", "2026-12-30T15:00:00.000Z")],
    });
    const groups = groupSessionsByMonth(report.sessions, "America/Sao_Paulo");
    assert.deepEqual(
      groups.map((g) => g.key),
      ["2027-01", "2026-12"],
    );
  });

  it("empate de horário ordena por ID de forma estável", () => {
    const t = "2026-12-10T12:00:00.000Z";
    const report = buildProtocolHistoryReport({
      plans: [plan()],
      sessions: [session("s1", t), session("s3", t), session("s2", t)],
    });
    assert.deepEqual(
      report.sessions.map((s) => s.id),
      ["s3", "s2", "s1"],
    );
  });

  it("paginação incremental mantém cabeçalhos de mês coerentes", () => {
    const report = buildProtocolHistoryReport({
      plans: [plan()],
      sessions: [
        session("1", "2026-12-20T12:00:00.000Z"),
        session("2", "2026-12-19T12:00:00.000Z"),
        session("3", "2026-11-20T12:00:00.000Z"),
      ],
    });
    const groups = groupSessionsByMonth(report.sessions, report.timeZone);
    const page = limitTimelineGroups(groups, 2);
    assert.equal(page.length, 1);
    assert.equal(page[0].entries.length, 2);
    assert.equal(limitTimelineGroups(groups, 3).length, 2);
  });

  it("status reais mapeados sem inferência por horas ou carga", () => {
    assert.equal(getSessionStatusMeta("IN_PROGRESS").label, "Em andamento");
    assert.equal(getSessionStatusMeta("PAUSED").label, "Pausado");
    assert.equal(getSessionStatusMeta("COMPLETED").label, "Concluído");
    assert.equal(getSessionStatusMeta("PARTIALLY_COMPLETED").label, "Parcial");
    assert.equal(getSessionStatusMeta("PAUSED").tone, "blue");
    assert.equal(getSessionStatusMeta("PARTIALLY_COMPLETED").tone, "amber");
  });

  it("progresso protege denominador zero e não passa de 100%", () => {
    assert.equal(sessionProgressPercent(0, 0), 0);
    assert.equal(sessionProgressPercent(5, 0), 0);
    assert.equal(sessionProgressPercent(0, 13), 0);
    assert.equal(sessionProgressPercent(6, 13), 46);
    assert.equal(sessionProgressPercent(15, 13), 100);
  });

  it("duração e volume ausentes viram null (omitidos), nunca inventados", () => {
    assert.equal(sessionDurationMinutes(0), null);
    assert.equal(sessionDurationMinutes(null), null);
    assert.equal(sessionDurationMinutes(3000), 50);
    assert.equal(sessionVolumeKg({ totalVolumeKg: 0 }), null);
    assert.equal(sessionVolumeKg({ totalVolumeKg: 6497.4 }), 6497);
  });

  it("rótulos longos, Unicode e personalizados ficam inteiros", () => {
    assert.deepEqual(splitDayLabel("Treino C — Pernas e ombros"), {
      title: "Treino C",
      subtitle: "Pernas e ombros",
    });
    assert.equal(formatDayTitle("Upper — Superiores 💪 ção"), "Upper · Superiores 💪 ção");
    assert.deepEqual(splitDayLabel("Corrida complementar"), {
      title: "Corrida complementar",
      subtitle: null,
    });
  });

  it("retorno só para caminhos internos do app", () => {
    assert.equal(safeReturnPath("/app/historico?hw=1"), "/app/historico?hw=1");
    assert.equal(safeReturnPath("https://evil.com"), "/app/historico");
    assert.equal(safeReturnPath("//evil.com"), "/app/historico");
    assert.equal(safeReturnPath("/login"), "/app/historico");
    assert.equal(safeReturnPath(null), "/app/historico");
    assert.equal(safeReturnPath("/app"), "/app");
    assert.equal(safeReturnPath("/appx"), "/app/historico");
  });
});

describe("Relatório: divisões livres, semana e CSV", () => {
  it("suporta mais de 6 divisões e nomes personalizados, sem depender de letra", () => {
    const labels = ["Upper", "Lower", "Full body", "Treino G — Core", "Treino H", "I", "J — Mobilidade", "Corrida"];
    const sessions = labels.map((l, i) =>
      session(`d${i}`, `2026-12-${String(10 + i).padStart(2, "0")}T12:00:00.000Z`, { dayLabel: l }),
    );
    const report = buildProtocolHistoryReport({
      plans: [plan({ days: labels.map((l, i) => ({ id: `day${i}`, label: l, name: "" })) })],
      sessions,
    });
    assert.equal(report.sessions.length, 8);
    assert.equal(report.protocols[0].dayLabels.length >= 8, true);
  });

  it("renomear a divisão no plano não reclassifica sessões antigas (usa snapshot)", () => {
    const report = buildProtocolHistoryReport({
      plans: [plan({ days: [{ id: "d1", label: "Treino A", name: "Novo nome" }] })],
      sessions: [session("old", "2026-12-10T12:00:00.000Z", { dayLabel: "Treino A — Peito antigo" })],
    });
    assert.equal(report.sessions[0].dayLabel, "Treino A — Peito antigo");
  });

  it("sessão de protocolo removido não recebe semana de outro protocolo", () => {
    const report = buildProtocolHistoryReport({
      plans: [plan()],
      sessions: [
        session("ok", "2026-12-16T12:00:00.000Z"),
        session("orfa", "2026-10-01T12:00:00.000Z", {
          planId: null,
          planName: "Protocolo antigo",
          planVersion: 3,
        }),
      ],
    });
    const orfa = report.sessions.find((s) => s.id === "orfa");
    const ok = report.sessions.find((s) => s.id === "ok");
    assert.equal(orfa?.weekKnown, false);
    assert.equal(ok?.weekKnown, true);
    assert.equal(report.sessions.length, 2);
  });

  it("filtro sessionId devolve só aquela sessão, com grupos musculares reais", () => {
    const report = buildProtocolHistoryReport({
      plans: [plan()],
      sessions: [session("a", "2026-12-10T12:00:00.000Z"), session("b", "2026-12-11T12:00:00.000Z")],
      filters: { sessionId: "b" },
    });
    assert.equal(report.sessions.length, 1);
    assert.equal(report.sessions[0].id, "b");
    assert.deepEqual(report.sessions[0].muscleGroups, ["Peito"]);
  });

  it("carga zero registrada difere de série não registrada", () => {
    const s = session("z", "2026-12-10T12:00:00.000Z", {
      exercises: [
        {
          id: "z1",
          exerciseId: "ex_barra",
          name: "Barra fixa",
          muscleGroup: "Costas",
          equipment: "Peso corporal",
          status: "PARTIAL",
          prescribedSets: 3,
          prescribedReps: "8",
          sets: [{ setNumber: 1, reps: 8, loadKg: 0 }],
        },
        {
          id: "z2",
          exerciseId: "ex_rosca",
          name: "Rosca direta",
          muscleGroup: "Bíceps",
          equipment: "Barra",
          status: "PENDING",
          prescribedSets: 3,
          prescribedReps: "10",
          sets: [],
        },
      ],
    });
    const report = buildProtocolHistoryReport({ plans: [plan()], sessions: [s] });
    const [barra, rosca] = report.sessions[0].exercises;
    assert.equal(barra.sets.length, 1);
    assert.equal(barra.sets[0].loadKg, 0);
    assert.equal(rosca.sets.length, 0);
    assert.equal(report.sessions[0].completedSetsTotal, 1);
    assert.equal(report.sessions[0].prescribedSetsTotal, 6);
  });

  it("CSV neutraliza injeção de fórmula e preserva números negativos", () => {
    const s = session("csv", "2026-12-10T12:00:00.000Z", {
      planName: "=HYPERLINK(\"http://x\")",
      dayLabel: "+cmd|' /C calc'!A0",
      exercises: [
        {
          id: "c1",
          exerciseId: "e1",
          name: "@SUM(A1)",
          muscleGroup: "Peito",
          equipment: "-evil",
          status: "COMPLETED",
          prescribedSets: 1,
          prescribedReps: "10",
          sets: [{ setNumber: 1, reps: 10, loadKg: 20, notes: "=1+1" }],
        },
      ],
    });
    const report = buildProtocolHistoryReport({ plans: [plan()], sessions: [s] });
    const csv = buildProtocolHistoryCsv(report);
    const dataLine = csv.split("\n").find((l) => l.includes("SUM")) ?? "";
    assert.ok(dataLine.includes("'@SUM(A1)"), dataLine);
    assert.ok(dataLine.includes("'-evil"), dataLine);
    assert.ok(dataLine.includes("'=1+1"), dataLine);
    assert.ok(dataLine.includes("'+cmd"), dataLine);
    assert.ok(!/(^|;)=HYPERLINK/.test(dataLine), dataLine);
    assert.ok(dataLine.includes("'=HYPERLINK"), dataLine);
  });
});

describe("Isolamento por aluno no serviço de histórico", () => {
  it("ID de sessão de outro aluno não retorna dados", async () => {
    const any = await db.workoutSession.findFirst({ select: { id: true, studentId: true } });
    if (!any) {
      console.warn("Sem sessões no banco de desenvolvimento: teste de isolamento ignorado.");
      return;
    }
    const own = await getStudentHistoryReport(any.studentId, { sessionId: any.id });
    assert.ok(own.sessions.length <= 1);
    const foreign = await getStudentHistoryReport("aluno_inexistente_teste", { sessionId: any.id });
    assert.equal(foreign.sessions.length, 0);
  });
});

describe("Home: atividade recente e evolução de cargas", () => {
  it("devolve só treinos concluídos, no máximo 4, do mais recente ao mais antigo", async () => {
    const any = await db.workoutSession.findFirst({
      where: { status: "COMPLETED" },
      select: { studentId: true },
    });
    if (!any) {
      console.warn("Sem sessões concluídas no banco de desenvolvimento: teste ignorado.");
      return;
    }
    const home = await getStudentHomeData(any.studentId);
    assert.ok(home.recentCompleted.length <= 4);
    assert.ok(home.recentCompleted.length >= 1);
    const ids = home.recentCompleted.map((s) => s.id);
    const rows = await db.workoutSession.findMany({
      where: { id: { in: ids } },
      select: { id: true, status: true, studentId: true },
    });
    for (const r of rows) {
      assert.equal(r.status, "COMPLETED");
      assert.equal(r.studentId, any.studentId);
    }
    const times = home.recentCompleted.map((s) => new Date(s.startedAt).getTime());
    assert.deepEqual([...times].sort((a, b) => b - a), times);
  });

  it("gráfico só aparece com 2+ pontos reais de carga positiva", async () => {
    const any = await db.workoutSession.findFirst({ select: { studentId: true } });
    if (!any) return;
    const home = await getStudentHomeData(any.studentId);
    const prev = home.evolutionPreview;
    if (prev) {
      assert.ok(prev.points.length >= 2 && prev.points.length <= 6);
      assert.ok(prev.points.every((p) => p.maxLoadKg > 0));
    }
  });
});
