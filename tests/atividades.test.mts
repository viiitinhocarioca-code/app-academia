import "dotenv/config";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { db } from "../src/lib/db";
import { formatLocalDate } from "../src/lib/timezone";
import {
  ACTIVITY_MODALITIES,
  EXTERNAL_TYPE_MAP,
  manualActivityInput,
  mapExternalType,
} from "../src/modules/activities/contracts";
import {
  createManualActivity,
  getActivity,
  getLinkedWatchData,
  listActivities,
  saveActivity,
  unlinkActivity,
  type NormalizedActivity,
} from "../src/modules/activities/service";
import { importActivityFile, parseActivityFile } from "../src/modules/activities/file-import";
import { readFileSync } from "node:fs";
import { Encoder, Profile } from "@garmin/fitsdk";

const fixture = (name: string) => new Uint8Array(readFileSync(new URL(`./fixtures/atividades/${name}`, import.meta.url)));

const TAG = `teste-atividades-${Date.now()}`;
const TZ = "America/Sao_Paulo";
const ctx = { studentId: "", otherStudentId: "", trainerId: "", trainerUserId: "" };

before(async () => {
  const mk = (s: string, extra: object) =>
    db.user.create({
      data: { name: `Teste ${s}`, email: `${TAG}-${s}@teste.local`, passwordHash: "x", ...extra },
      include: { studentProfile: true, trainerProfile: true },
    });
  const t = await mk("personal", { role: "TRAINER", trainerProfile: { create: {} } });
  const a = await mk("aluno", { role: "STUDENT", studentProfile: { create: { timezone: TZ } } });
  const b = await mk("outro", { role: "STUDENT", studentProfile: { create: { timezone: TZ } } });
  ctx.trainerId = t.trainerProfile!.id;
  ctx.trainerUserId = t.id;
  ctx.studentId = a.studentProfile!.id;
  ctx.otherStudentId = b.studentProfile!.id;
  await db.trainerStudent.create({
    data: { trainerId: ctx.trainerId, studentId: ctx.studentId, status: "ACTIVE" },
  });
});

after(async () => {
  const ids = [ctx.studentId, ctx.otherStudentId].filter(Boolean);
  await db.workoutSession.deleteMany({ where: { studentId: { in: ids } } });
  await db.user.deleteMany({ where: { email: { startsWith: TAG } } });
  await db.$disconnect();
});

function activity(overrides: Partial<NormalizedActivity> = {}): NormalizedActivity {
  return {
    modality: "BIKE_ROAD",
    source: "FILE_IMPORT",
    externalId: `file:${Math.random().toString(36).slice(2)}`,
    startedAt: new Date("2026-12-15T10:00:00.000Z"),
    durationSeconds: 3600,
    distanceM: 30000,
    caloriesSource: null,
    ...overrides,
  };
}

const validManual = {
  modality: "BIKE_ROAD",
  startedAt: "2026-12-20T10:00:00.000Z",
  durationSeconds: 3600,
  distanceKm: 30,
  calories: 700,
  avgHr: 140,
  maxHr: 170,
};

describe("Contratos de atividades", () => {
  it("traduz o tipo de cada fonte para a modalidade do ApexFit", () => {
    assert.equal(mapExternalType("STRAVA", "Ride"), "BIKE_ROAD");
    assert.equal(mapExternalType("STRAVA", "VirtualRide"), "BIKE_INDOOR");
    assert.equal(mapExternalType("FILE_IMPORT", "cycling"), "BIKE_ROAD");
    assert.equal(mapExternalType("STRAVA", "Kitesurf"), "OTHER");
    assert.equal(mapExternalType("STRAVA", null), "OTHER");
  });

  it("recusa valores absurdos no registro manual", () => {
    assert.equal(manualActivityInput.safeParse(validManual).success, true);
    assert.equal(manualActivityInput.safeParse({ ...validManual, durationSeconds: 0 }).success, false);
    assert.equal(manualActivityInput.safeParse({ ...validManual, durationSeconds: 30 * 3600 }).success, false);
    assert.equal(manualActivityInput.safeParse({ ...validManual, avgHr: 400 }).success, false);
    assert.equal(manualActivityInput.safeParse({ ...validManual, distanceKm: -1 }).success, false);
  });

  it("modalidades têm chaves únicas e a tradução só aponta para modalidades existentes", () => {
    const keys = ACTIVITY_MODALITIES.map((m) => m.key);
    assert.equal(new Set(keys).size, keys.length);
    for (const target of Object.values(EXTERNAL_TYPE_MAP)) {
      assert.ok(keys.includes(target), `modalidade inexistente: ${target}`);
    }
  });
});

describe("Serviço de atividades", () => {
  it("registro manual válido cria atividade ativa com calorias informadas", async () => {
    const { activity: a } = await createManualActivity(ctx.studentId, {
      modality: "WALK",
      startedAt: "2026-12-10T12:00:00.000Z",
      durationSeconds: 1800,
      distanceKm: 3,
      calories: 200,
    });
    assert.equal(a.status, "ACTIVE");
    assert.equal(a.source, "MANUAL");
    assert.equal(a.caloriesSource, "MANUAL");
    assert.equal(a.distanceM, 3000);
    await assert.rejects(
      createManualActivity(ctx.studentId, { modality: "WALK", startedAt: "2026-12-10T12:00:00.000Z", durationSeconds: 30 }),
    );
  });

  it("data local segue o fuso do aluno (23:30 em São Paulo continua no mesmo dia)", async () => {
    const { activity: a } = await saveActivity(
      ctx.studentId,
      activity({ startedAt: new Date("2026-12-21T02:30:00.000Z"), modality: "SWIM_POOL", distanceM: 1500 }),
    );
    assert.equal(a.localDate, "2026-12-20");
  });

  it("mesma fonte e mesmo id externo atualiza em vez de duplicar", async () => {
    const base = activity({ externalId: "file:repetido", startedAt: new Date("2026-12-12T10:00:00.000Z") });
    const first = await saveActivity(ctx.studentId, base);
    const second = await saveActivity(ctx.studentId, { ...base, calories: 500, caloriesSource: "DEVICE" });
    assert.equal(first.outcome, "CREATED");
    assert.equal(second.outcome, "UPDATED");
    const count = await db.activitySession.count({ where: { studentId: ctx.studentId, externalId: "file:repetido" } });
    assert.equal(count, 1);
    assert.equal(second.activity.calories, 500);
  });

  it("fontes diferentes da mesma pedalada: fica a de maior prioridade e a outra vira duplicada", async () => {
    const imported = await saveActivity(
      ctx.studentId,
      activity({ startedAt: new Date("2026-12-16T10:00:00.000Z"), durationSeconds: 3600 }),
    );
    const manual = await saveActivity(
      ctx.studentId,
      activity({
        source: "MANUAL",
        externalId: "manual:x1",
        startedAt: new Date("2026-12-16T10:03:00.000Z"),
        durationSeconds: 3500,
        calories: 800,
        caloriesSource: "MANUAL",
      }),
    );
    assert.equal(manual.outcome, "DUPLICATE");
    assert.equal(manual.activity.status, "DUPLICATE");
    assert.equal(manual.activity.duplicateOfId, imported.activity.id);
    const primary = await db.activitySession.findUniqueOrThrow({ where: { id: imported.activity.id } });
    assert.equal(primary.calories, 800, "principal completa campo vazio com a secundária");
  });

  it("na ordem inversa, a importada assume como principal e a manual vira duplicada", async () => {
    const manual = await saveActivity(
      ctx.studentId,
      activity({ source: "MANUAL", externalId: "manual:x2", startedAt: new Date("2026-12-17T10:00:00.000Z") }),
    );
    const imported = await saveActivity(
      ctx.studentId,
      activity({ startedAt: new Date("2026-12-17T10:02:00.000Z"), durationSeconds: 3700 }),
    );
    assert.equal(imported.activity.status, "ACTIVE");
    const oldManual = await db.activitySession.findUniqueOrThrow({ where: { id: manual.activity.id } });
    assert.equal(oldManual.status, "DUPLICATE");
    assert.equal(oldManual.duplicateOfId, imported.activity.id);
  });

  it("musculação do relógio que cruza uma sessão do app se junta a ela e pode ser desvinculada", async () => {
    const session = await db.workoutSession.create({
      data: {
        trainerId: ctx.trainerId,
        studentId: ctx.studentId,
        planVersion: 1,
        prescriptionSnapshot: {},
        status: "COMPLETED",
        startedAt: new Date("2026-12-18T21:00:00.000Z"),
        finishedAt: new Date("2026-12-18T22:00:00.000Z"),
      },
    });
    const watch = await saveActivity(
      ctx.studentId,
      activity({
        modality: "STRENGTH",
        source: "APPLE_HEALTH",
        externalId: "apple:w1",
        startedAt: new Date("2026-12-18T21:05:00.000Z"),
        durationSeconds: 3300,
        distanceM: null,
        avgHr: 128,
        calories: 410,
        caloriesSource: "DEVICE",
      }),
    );
    assert.equal(watch.outcome, "LINKED");
    assert.equal(watch.activity.linkedWorkoutSessionId, session.id);
    const linked = await getLinkedWatchData(ctx.studentId, { workoutSessionId: session.id });
    assert.equal(linked?.avgHr, 128);
    const listed = await listActivities(ctx.studentId, { limit: 50 });
    assert.ok(!listed.items.some((i) => i.id === watch.activity.id), "vinculada não aparece na lista");

    await unlinkActivity(ctx.studentId, watch.activity.id);
    const after = await listActivities(ctx.studentId, { limit: 50 });
    assert.ok(after.items.some((i) => i.id === watch.activity.id));
  });

  it("resumo da semana soma só as ativas da semana atual", async () => {
    const now = new Date();
    await saveActivity(
      ctx.studentId,
      activity({ modality: "HYROX", startedAt: now, durationSeconds: 4000, distanceM: 8000, calories: 900, caloriesSource: "DEVICE" }),
    );
    await saveActivity(
      ctx.studentId,
      activity({
        source: "MANUAL",
        externalId: "manual:dup-semana",
        modality: "HYROX",
        startedAt: new Date(now.getTime() + 60_000),
        durationSeconds: 4100,
        calories: 1000,
        caloriesSource: "MANUAL",
      }),
    );
    const res = await listActivities(ctx.studentId, {});
    assert.equal(res.weekSummary.count, 1);
    assert.equal(res.weekSummary.calories, 900);
    assert.equal(res.weekSummary.durationSeconds, 4000);
    assert.equal(formatLocalDate(now, TZ) >= res.items[0].localDate, true);
  });

  it("aluno não acessa atividade de outro aluno", async () => {
    const { activity: a } = await saveActivity(ctx.studentId, activity({ startedAt: new Date("2026-12-05T10:00:00.000Z") }));
    await assert.rejects(getActivity(ctx.otherStudentId, a.id), /Atividade não encontrada/);
  });
});

function syntheticFit(): Uint8Array {
  const start = new Date("2026-12-11T09:00:00.000Z");
  const encoder = new Encoder();
  // Os tipos do SDK não descrevem os campos do perfil FIT; a forma segue o README oficial
  type FitMesg = Parameters<typeof encoder.onMesg>[1];
  const mesg = (m: Record<string, unknown>) => m as unknown as FitMesg;
  encoder.onMesg(Profile.MesgNum.FILE_ID, mesg({ manufacturer: "development", product: 1, timeCreated: start, type: "activity" }));
  encoder.onMesg(Profile.MesgNum.SESSION, mesg({
    timestamp: new Date(start.getTime() + 1800_000),
    startTime: start,
    sport: "cycling",
    totalElapsedTime: 1800,
    totalTimerTime: 1800,
    totalDistance: 15000,
    totalCalories: 400,
    avgHeartRate: 140,
    maxHeartRate: 170,
  }));
  return encoder.close();
}

describe("Importação de arquivo", () => {
  it("GPX de pedal: modalidade, distância por GPS, FC e rota", () => {
    const p = parseActivityFile("pedal.gpx", fixture("pedal.gpx"));
    assert.equal(p.modality, "BIKE_ROAD");
    assert.ok(Math.abs((p.distanceM ?? 0) - 444.8) / 444.8 < 0.02, `distância ${p.distanceM}`);
    assert.equal(p.avgHr, 140);
    assert.equal(p.maxHr, 160);
    assert.equal(p.durationSeconds, 120);
    assert.equal((p.routeJson as unknown[]).length, 5);
    assert.ok(p.externalId.startsWith("file:"));
  });

  it("TCX de esteira: corrida sem rota, somando as voltas", () => {
    const p = parseActivityFile("esteira.tcx", fixture("esteira.tcx"));
    assert.equal(p.modality, "RUN");
    assert.equal(p.durationSeconds, 1800);
    assert.equal(p.distanceM, 4500);
    assert.equal(p.calories, 370);
    assert.equal(p.caloriesSource, "DEVICE");
    assert.equal(p.maxHr, 165);
    assert.equal(p.routeJson ?? null, null);
    assert.equal((p.lapsJson as unknown[]).length, 2);
  });

  it("FIT gerado com o SDK oficial: valores da sessão", () => {
    const p = parseActivityFile("treino.fit", syntheticFit());
    assert.equal(p.modality, "BIKE_ROAD");
    assert.equal(p.durationSeconds, 1800);
    assert.equal(p.distanceM, 15000);
    assert.equal(p.calories, 400);
    assert.equal(p.caloriesSource, "DEVICE");
    assert.equal(p.avgHr, 140);
    assert.equal(p.maxHr, 170);
    assert.equal(p.startedAt.toISOString(), "2026-12-11T09:00:00.000Z");
  });

  it("mesmo arquivo enviado duas vezes não duplica", async () => {
    const bytes = fixture("pedal.gpx");
    const first = await importActivityFile(ctx.studentId, "pedal.gpx", bytes);
    const second = await importActivityFile(ctx.studentId, "pedal.gpx", bytes);
    assert.equal(first.outcome, "CREATED");
    assert.equal(second.outcome, "UPDATED");
    assert.equal(first.activity.source, "FILE_IMPORT");
  });

  it("recusa arquivo inválido, vazio ou grande demais", async () => {
    const pdf = new TextEncoder().encode("%PDF-1.4 conteudo qualquer");
    assert.throws(() => parseActivityFile("treino.fit", pdf), /Arquivo inválido ou não reconhecido/);
    assert.throws(() => parseActivityFile("vazio.gpx", new Uint8Array()), /Arquivo inválido ou não reconhecido/);
    await assert.rejects(
      importActivityFile(ctx.studentId, "grande.fit", new Uint8Array(21 * 1024 * 1024)),
      (e: { code?: string }) => e.code === "FILE_TOO_LARGE",
    );
  });
});

describe("Ponte de dados (Strava e app nativo)", () => {
  it("atividade do Strava vira atividade restrita ao aluno, sem duplicar ao reingerir", async () => {
    const { ingestRecords, mapStravaActivity, STRAVA_PERMISSIONS } = await import("../src/modules/saude/devices");
    const record = mapStravaActivity({
      id: 987654,
      name: "Pedal",
      type: "Ride",
      sport_type: "Ride",
      distance: 42300,
      moving_time: 5100,
      elapsed_time: 5280,
      start_date: "2026-12-09T09:10:00Z",
      average_heartrate: 148,
      max_heartrate: 176,
      calories: 812,
    } as Parameters<typeof mapStravaActivity>[0]);
    await ingestRecords(ctx.studentId, "STRAVA", [record], [...STRAVA_PERMISSIONS]);
    await ingestRecords(ctx.studentId, "STRAVA", [record], [...STRAVA_PERMISSIONS]);
    const rows = await db.activitySession.findMany({ where: { studentId: ctx.studentId, source: "STRAVA" } });
    assert.equal(rows.length, 1);
    assert.equal(rows[0].modality, "BIKE_ROAD");
    assert.equal(rows[0].ownerOnly, true);
    assert.equal(rows[0].calories, 812);
    assert.equal(rows[0].caloriesSource, "DEVICE");
    assert.equal(rows[0].distanceM, 42300);
    assert.equal(rows[0].avgHr, 148);
    assert.ok(rows[0].healthDataRecordId);
  });

  it("natação vinda do app nativo (Apple Saúde) entra como atividade normal", async () => {
    const { ingestRecords } = await import("../src/modules/saude/devices");
    await ingestRecords(ctx.studentId, "APPLE_HEALTHKIT", [
      {
        externalId: "hk:swim-1",
        dataType: "ACTIVITY",
        valueNumeric: 1.5,
        valueText: "swimming",
        unit: "km",
        measuredAt: "2026-12-08T11:00:00.000Z",
        endedAt: "2026-12-08T11:40:00.000Z",
        origin: "DEVICE",
        metadata: { sport: "swimming", distanceKm: 1.5, elapsedSeconds: 2400, calories: 350 },
      },
    ]);
    const row = await db.activitySession.findFirstOrThrow({ where: { studentId: ctx.studentId, source: "APPLE_HEALTH", externalId: "hk:swim-1" } });
    assert.equal(row.modality, "SWIM_POOL");
    assert.equal(row.ownerOnly, false);
    assert.equal(row.durationSeconds, 2400);
    assert.equal(row.distanceM, 1500);
  });
});

describe("Buscar do relógio", () => {
  it("sem nenhuma conexão, todas as fontes aparecem como não conectadas", async () => {
    const { fetchFromDevices } = await import("../src/modules/activities/service");
    const res = await fetchFromDevices(ctx.otherStudentId);
    assert.ok(res.sources.length >= 3);
    assert.ok(res.sources.every((s) => s.state === "NOT_CONNECTED" && s.imported === 0));
  });

  it("com Strava conectado, busca e cria a atividade; ponte nativa ativa aparece como automática", async () => {
    const { fetchFromDevices } = await import("../src/modules/activities/service");
    const { encryptSecret } = await import("../src/lib/crypto");
    const { createHash } = await import("node:crypto");
    process.env.STRAVA_CLIENT_ID = "id-teste";
    process.env.STRAVA_CLIENT_SECRET = "segredo-teste";
    await db.integrationConnection.create({
      data: {
        studentId: ctx.otherStudentId,
        provider: "STRAVA",
        status: "CONNECTED",
        externalUserId: "77",
        accessTokenEncrypted: encryptSecret("token"),
        refreshTokenEncrypted: encryptSecret("refresh"),
        tokenExpiresAt: new Date(Date.now() + 3600_000),
        scopes: ["activity:read_all"],
      },
    });
    await db.healthDeviceToken.create({
      data: { studentId: ctx.otherStudentId, provider: "APPLE_HEALTHKIT", tokenHash: createHash("sha256").update(`${TAG}-hb`).digest("hex") },
    });
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify([
          { id: 5550001, sport_type: "Swim", start_date: "2026-12-07T08:00:00Z", distance: 2000, moving_time: 2400, elapsed_time: 2500 },
        ]),
        { status: 200 },
      )) as typeof fetch;
    try {
      const res = await fetchFromDevices(ctx.otherStudentId);
      const strava = res.sources.find((s) => s.provider === "STRAVA");
      const apple = res.sources.find((s) => s.provider === "APPLE_HEALTH");
      assert.equal(strava?.state, "SYNCED");
      assert.equal(strava?.imported, 1);
      assert.equal(apple?.state, "AUTOMATIC");
      const row = await db.activitySession.findFirstOrThrow({ where: { studentId: ctx.otherStudentId, source: "STRAVA" } });
      assert.equal(row.modality, "SWIM_POOL");
    } finally {
      globalThis.fetch = realFetch;
      delete process.env.STRAVA_CLIENT_ID;
      delete process.env.STRAVA_CLIENT_SECRET;
    }
  });
});

describe("Personal vê atividades", () => {
  it("vê manual e importada, não vê Strava nem oculta; rota só se o aluno permitir; acesso auditado", async () => {
    const { getTrainerStudentActivities } = await import("../src/modules/activities/professional");
    const recent = new Date(Date.now() - 2 * 24 * 3600 * 1000);
    const visible = await saveActivity(
      ctx.studentId,
      activity({
        modality: "BIKE_MTB",
        startedAt: recent,
        routeJson: [[-23.5, -46.6, null, 0]],
        calories: 600,
        caloriesSource: "DEVICE",
      }),
    );
    const hidden = await saveActivity(
      ctx.studentId,
      activity({ modality: "YOGA", startedAt: new Date(recent.getTime() + 3 * 3600_000), distanceM: null }),
    );
    await db.activitySession.update({ where: { id: hidden.activity.id }, data: { hiddenFromProfessional: true } });
    const strava = await saveActivity(
      ctx.studentId,
      activity({ modality: "DANCE", source: "STRAVA", externalId: "strava:prof", startedAt: new Date(recent.getTime() + 6 * 3600_000), ownerOnly: true }),
    );

    const viewer = { trainerId: ctx.trainerId, userId: ctx.trainerUserId };
    const res = await getTrainerStudentActivities(viewer, ctx.studentId, {});
    const ids = res.items.map((i) => i.id);
    assert.ok(ids.includes(visible.activity.id));
    assert.ok(!ids.includes(hidden.activity.id), "oculta pelo aluno");
    assert.ok(!ids.includes(strava.activity.id), "Strava restrito ao aluno");
    const item = res.items.find((i) => i.id === visible.activity.id)!;
    assert.equal(item.routeJson, null, "rota oculta por padrão");
    assert.ok(res.weekly.length >= 1);

    await db.activitySession.update({ where: { id: visible.activity.id }, data: { routeSharedWithProfessional: true } });
    const res2 = await getTrainerStudentActivities(viewer, ctx.studentId, {});
    assert.ok(res2.items.find((i) => i.id === visible.activity.id)!.routeJson);

    const audit = await db.auditLog.count({
      where: { action: "STUDENT_ACTIVITIES_VIEWED", entityId: ctx.studentId },
    });
    assert.ok(audit >= 2);
  });

  it("outro personal e vínculo arquivado recebem 403", async () => {
    const { getTrainerStudentActivities } = await import("../src/modules/activities/professional");
    const other = await db.user.create({
      data: { name: "Teste outro personal", email: `${TAG}-personal2@teste.local`, passwordHash: "x", role: "TRAINER", trainerProfile: { create: {} } },
      include: { trainerProfile: true },
    });
    await assert.rejects(
      getTrainerStudentActivities({ trainerId: other.trainerProfile!.id, userId: other.id }, ctx.studentId, {}),
      (e: { status?: number }) => e.status === 403,
    );
    await db.trainerStudent.update({
      where: { trainerId_studentId: { trainerId: ctx.trainerId, studentId: ctx.studentId } },
      data: { status: "ARCHIVED" },
    });
    try {
      await assert.rejects(
        getTrainerStudentActivities({ trainerId: ctx.trainerId, userId: ctx.trainerUserId }, ctx.studentId, {}),
        (e: { status?: number }) => e.status === 403,
      );
    } finally {
      await db.trainerStudent.update({
        where: { trainerId_studentId: { trainerId: ctx.trainerId, studentId: ctx.studentId } },
        data: { status: "ACTIVE" },
      });
    }
  });
});

describe("Home e exportação", () => {
  it("atividade recente mistura treino concluído e atividade livre, do mais novo ao mais antigo", async () => {
    const { getStudentHomeData } = await import("../src/modules/student/service");
    const yesterday = new Date(Date.now() - 24 * 3600 * 1000);
    await db.workoutSession.create({
      data: {
        trainerId: ctx.trainerId,
        studentId: ctx.studentId,
        planVersion: 1,
        prescriptionSnapshot: {},
        dayLabelSnapshot: "Treino B — Costas",
        status: "COMPLETED",
        startedAt: yesterday,
        finishedAt: new Date(yesterday.getTime() + 3600_000),
        durationSeconds: 3600,
      },
    });
    const { activity: soccer } = await saveActivity(
      ctx.studentId,
      activity({ modality: "SOCCER", startedAt: new Date(Date.now() + 5 * 60_000), durationSeconds: 5400, distanceM: 7000 }),
    );
    const home = await getStudentHomeData(ctx.studentId);
    const recent = home.recentCompleted;
    assert.equal(recent[0].kind, "ACTIVITY");
    assert.equal(recent[0].id, soccer.id);
    assert.equal(recent[0].href, `/app/atividades/${soccer.id}`);
    assert.ok(recent.some((r) => r.kind === "WORKOUT" && r.dayLabel === "Treino B — Costas"));
    assert.ok(recent.length <= 4);
    for (let i = 1; i < recent.length; i++) {
      assert.ok(new Date(recent[i - 1].startedAt) >= new Date(recent[i].startedAt));
    }
  });

  it("exportação LGPD inclui todas as atividades do aluno, inclusive ocultas e excluídas", async () => {
    const { buildActivitiesExport } = await import("../src/modules/activities/service");
    const total = await db.activitySession.count({ where: { studentId: ctx.studentId } });
    const exported = await buildActivitiesExport(ctx.studentId);
    assert.equal(exported.length, total);
    assert.ok(exported.length > 0);
  });
});

describe("Revisão final", () => {
  it("reimportar não desfaz a modalidade corrigida pelo aluno", async () => {
    const { updateActivity } = await import("../src/modules/activities/service");
    const bytes = fixture("esteira.tcx");
    const first = await importActivityFile(ctx.otherStudentId, "esteira.tcx", bytes);
    await updateActivity(ctx.otherStudentId, first.activity.id, { modality: "ELLIPTICAL" });
    const again = await importActivityFile(ctx.otherStudentId, "esteira.tcx", bytes);
    assert.equal(again.activity.modality, "ELLIPTICAL");
  });

  it("importar de novo um arquivo cuja atividade foi excluída traz a atividade de volta", async () => {
    const { deleteActivity } = await import("../src/modules/activities/service");
    const bytes = fixture("pedal.gpx");
    const first = await importActivityFile(ctx.otherStudentId, "pedal.gpx", bytes);
    await deleteActivity(ctx.otherStudentId, first.activity.id);
    const again = await importActivityFile(ctx.otherStudentId, "pedal.gpx", bytes);
    assert.equal(again.activity.status, "ACTIVE");
    const listed = await listActivities(ctx.otherStudentId, { limit: 50 });
    assert.ok(listed.items.some((i) => i.id === first.activity.id));
  });
});
