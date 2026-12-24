import "dotenv/config";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { db } from "../src/lib/db";
import { infrastructureReady } from "../src/modules/saude/flags";
import { PROVIDERS } from "../src/modules/saude/devices";

const TAG = `teste-atividades2-${Date.now()}`;
const TZ = "America/Sao_Paulo";
const ctx = { studentId: "", otherStudentId: "", trainerId: "", nutritionistId: "", nutriUserId: "" };

before(async () => {
  const mk = (s: string, extra: object) =>
    db.user.create({
      data: { name: `Teste ${s}`, email: `${TAG}-${s}@teste.local`, passwordHash: "x", ...extra },
      include: { studentProfile: true, trainerProfile: true, nutritionistProfile: true },
    });
  const t = await mk("personal", { role: "TRAINER", trainerProfile: { create: {} } });
  const a = await mk("aluno", { role: "STUDENT", studentProfile: { create: { timezone: TZ } } });
  const b = await mk("outro", { role: "STUDENT", studentProfile: { create: { timezone: TZ } } });
  ctx.trainerId = t.trainerProfile!.id;
  ctx.studentId = a.studentProfile!.id;
  ctx.otherStudentId = b.studentProfile!.id;
});

after(async () => {
  const ids = [ctx.studentId, ctx.otherStudentId].filter(Boolean);
  await db.runningSession.deleteMany({ where: { studentId: { in: ids } } });
  await db.user.deleteMany({ where: { email: { startsWith: TAG } } });
  await db.$disconnect();
});

describe("Provedor Polar", () => {
  it("só fica pronto com POLAR_CLIENT_ID e POLAR_CLIENT_SECRET", () => {
    const saved = { id: process.env.POLAR_CLIENT_ID, secret: process.env.POLAR_CLIENT_SECRET };
    delete process.env.POLAR_CLIENT_ID;
    delete process.env.POLAR_CLIENT_SECRET;
    assert.equal(infrastructureReady("POLAR"), false);
    process.env.POLAR_CLIENT_ID = "id";
    process.env.POLAR_CLIENT_SECRET = "segredo";
    assert.equal(infrastructureReady("POLAR"), true);
    if (saved.id === undefined) delete process.env.POLAR_CLIENT_ID; else process.env.POLAR_CLIENT_ID = saved.id;
    if (saved.secret === undefined) delete process.env.POLAR_CLIENT_SECRET; else process.env.POLAR_CLIENT_SECRET = saved.secret;
  });

  it("aparece na central de dispositivos ligado à flag POLAR", () => {
    assert.equal(PROVIDERS.POLAR.flag, "POLAR");
    assert.equal(PROVIDERS.POLAR.kind, "OAUTH");
  });
});

import { createHmac } from "node:crypto";
import { Encoder, Profile } from "@garmin/fitsdk";
import { decryptSecret } from "../src/lib/crypto";

type Handler = (url: string, init?: RequestInit) => Response | Promise<Response>;
function mockFetch(handler: Handler) {
  const real = globalThis.fetch;
  const calls: Array<{ url: string; method: string; body?: string }> = [];
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    calls.push({ url, method: init?.method ?? "GET", body: typeof init?.body === "string" ? init.body : undefined });
    return handler(url, init);
  }) as typeof fetch;
  return { calls, restore: () => (globalThis.fetch = real) };
}

const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { "Content-Type": "application/json" } });
const sign = (body: string) => createHmac("sha256", process.env.POLAR_WEBHOOK_SECRET!).update(body).digest("hex");

function fitBytes(start: Date, seconds: number): Uint8Array {
  const encoder = new Encoder();
  type FitMesg = Parameters<typeof encoder.onMesg>[1];
  const mesg = (m: Record<string, unknown>) => m as unknown as FitMesg;
  encoder.onMesg(Profile.MesgNum.FILE_ID, mesg({ manufacturer: "development", product: 1, timeCreated: start, type: "activity" }));
  encoder.onMesg(Profile.MesgNum.SESSION, mesg({
    timestamp: new Date(start.getTime() + seconds * 1000),
    startTime: start,
    sport: "running",
    totalElapsedTime: seconds,
    totalTimerTime: seconds,
    totalDistance: 5000,
    totalCalories: 330,
  }));
  return encoder.close();
}

const summary = (id: string, start = "2026-12-20T07:00:00") => ({
  id,
  start_time: start,
  start_time_utc_offset: -180,
  duration: "PT1H30M",
  distance: 42000,
  calories: 900,
  heart_rate: { average: 150, maximum: 178 },
  sport: "CYCLING",
  detailed_sport_info: "ROAD_BIKING",
});

describe("Polar", () => {
  before(() => {
    process.env.POLAR_CLIENT_ID = "polar-id";
    process.env.POLAR_CLIENT_SECRET = "polar-segredo";
    process.env.POLAR_WEBHOOK_SECRET = "segredo-webhook";
  });

  it("resumo da Polar vira atividade com horário UTC e duração ISO 8601", async () => {
    const { parsePolarSummary } = await import("../src/modules/activities/polar");
    const p = parsePolarSummary(summary("AB1"));
    assert.equal(p.startedAt.toISOString(), "2026-12-20T10:00:00.000Z");
    assert.equal(p.durationSeconds, 5400);
    assert.equal(p.distanceM, 42000);
    assert.equal(p.modality, "BIKE_ROAD");
    assert.equal(p.externalId, "polar:AB1");
    assert.equal(p.calories, 900);
    assert.equal(p.caloriesSource, "DEVICE");
    assert.equal(p.avgHr, 150);
    assert.equal(p.maxHr, 178);
  });

  it("conexão: troca o código, registra sem enviar e-mail e grava o token criptografado (409 = já registrado)", async () => {
    const { polarExchange } = await import("../src/modules/activities/polar");
    const m = mockFetch((url) => {
      if (url.includes("/oauth2/token")) return json({ access_token: "tk", token_type: "bearer", expires_in: 31535999, x_user_id: 475 });
      if (url.endsWith("/v3/users")) return json({}, 409);
      return json({}, 404);
    });
    try {
      await polarExchange(ctx.studentId, "codigo", "https://app.teste/retorno");
    } finally {
      m.restore();
    }
    const conn = await db.integrationConnection.findFirstOrThrow({ where: { studentId: ctx.studentId, provider: "POLAR" } });
    assert.equal(conn.status, "CONNECTED");
    assert.equal(conn.externalUserId, "475");
    assert.equal(decryptSecret(conn.accessTokenEncrypted!), "tk");
    const reg = m.calls.find((c) => c.url.endsWith("/v3/users"))!;
    assert.ok(reg.body?.includes(ctx.studentId));
    assert.ok(!reg.body?.includes("@"), "nunca envia e-mail à Polar");
  });

  it("sem consentimento na Polar (403 no registro), a conexão não fica ativa", async () => {
    const { polarExchange } = await import("../src/modules/activities/polar");
    const m = mockFetch((url) => {
      if (url.includes("/oauth2/token")) return json({ access_token: "tk2", x_user_id: 999 });
      if (url.endsWith("/v3/users")) return json({}, 403);
      return json({}, 404);
    });
    try {
      await assert.rejects(polarExchange(ctx.otherStudentId, "c", "https://app.teste/retorno"), (e: { code?: string }) => e.code === "POLAR_CONSENT_REQUIRED");
    } finally {
      m.restore();
    }
    const active = await db.integrationConnection.count({ where: { studentId: ctx.otherStudentId, provider: "POLAR", status: "CONNECTED" } });
    assert.equal(active, 0);
  });

  it("aviso assinado importa o treino (resumo quando não há FIT) e repetir não duplica", async () => {
    const { handlePolarWebhook } = await import("../src/modules/activities/polar");
    const body = JSON.stringify({ event: "EXERCISE", user_id: 475, entity_id: "EX1", timestamp: "2026-12-20T12:00:00Z", url: "https://www.polaraccesslink.com/v3/exercises/EX1" });
    const m = mockFetch((url) => {
      if (url.endsWith("/v3/exercises/EX1/fit")) return new Response("", { status: 404 });
      if (url.endsWith("/v3/exercises/EX1")) return json(summary("EX1"));
      return json({}, 404);
    });
    try {
      const r1 = await handlePolarWebhook(body, { event: "EXERCISE", signature: sign(body) });
      const r2 = await handlePolarWebhook(body, { event: "EXERCISE", signature: sign(body) });
      assert.deepEqual(r1, { status: 200, imported: true });
      assert.equal(r2.status, 200);
    } finally {
      m.restore();
    }
    const rows = await db.activitySession.findMany({ where: { studentId: ctx.studentId, source: "POLAR" } });
    assert.equal(rows.length, 1);
    assert.equal(rows[0].externalId, "polar:EX1");
    assert.equal(rows[0].ownerOnly, false);
  });

  it("aviso com corpo alterado é recusado; PING responde 200; usuário desconhecido responde 200 sem importar", async () => {
    const { handlePolarWebhook } = await import("../src/modules/activities/polar");
    const original = JSON.stringify({ event: "EXERCISE", user_id: 475, entity_id: "EX2" });
    const tampered = JSON.stringify({ event: "EXERCISE", user_id: 475, entity_id: "EX3" });
    const m = mockFetch(() => json(summary("EX3")));
    try {
      assert.equal((await handlePolarWebhook(tampered, { event: "EXERCISE", signature: sign(original) })).status, 401);
      assert.equal((await handlePolarWebhook(tampered, { event: "EXERCISE", signature: null })).status, 401);
      const ping = JSON.stringify({ event: "PING", timestamp: "2026-12-24T10:00:00Z" });
      assert.equal((await handlePolarWebhook(ping, { event: "PING", signature: "qualquer" })).status, 200);
      const unknown = JSON.stringify({ event: "EXERCISE", user_id: 123456789, entity_id: "EX9" });
      assert.deepEqual(await handlePolarWebhook(unknown, { event: "EXERCISE", signature: sign(unknown) }), { status: 200, imported: false });
    } finally {
      m.restore();
    }
    assert.equal(await db.activitySession.count({ where: { externalId: { in: ["polar:EX3", "polar:EX9"] } } }), 0);
  });

  it("com FIT disponível, usa os dados do arquivo e mantém o id da Polar", async () => {
    const { polarImportExercise } = await import("../src/modules/activities/polar");
    const bytes = fitBytes(new Date("2026-12-19T09:00:00.000Z"), 1500);
    const m = mockFetch((url) => (url.endsWith("/v3/exercises/FIT1/fit") ? new Response(Buffer.from(bytes), { status: 200 }) : json({}, 404)));
    try {
      const r = await polarImportExercise(ctx.studentId, "tk", "FIT1");
      assert.equal(r.activity.durationSeconds, 1500);
      assert.equal(r.activity.externalId, "polar:FIT1");
      assert.equal(r.activity.modality, "RUN");
      assert.equal(r.activity.source, "POLAR");
    } finally {
      m.restore();
    }
  });

  it("buscar do relógio sincroniza a Polar; Polar fora do ar vira erro sem derrubar as outras fontes", async () => {
    const { fetchFromDevices } = await import("../src/modules/activities/service");
    let m = mockFetch((url) => {
      if (url.endsWith("/v3/exercises")) return json([summary("LS1", "2026-12-18T06:00:00")]);
      if (url.endsWith("/v3/exercises/LS1/fit")) return new Response("", { status: 404 });
      if (url.endsWith("/v3/exercises/LS1")) return json(summary("LS1", "2026-12-18T06:00:00"));
      return json({}, 404);
    });
    try {
      const res = await fetchFromDevices(ctx.studentId);
      const polar = res.sources.find((s) => s.provider === "POLAR");
      assert.equal(polar?.state, "SYNCED");
      assert.equal(polar?.imported, 1);
    } finally {
      m.restore();
    }
    m = mockFetch(() => new Response("", { status: 503 }));
    try {
      const res = await fetchFromDevices(ctx.studentId);
      assert.equal(res.sources.find((s) => s.provider === "POLAR")?.state, "ERROR");
      assert.ok(res.sources.some((s) => s.provider === "STRAVA"));
    } finally {
      m.restore();
    }
  });

  it("desconectar revoga na Polar e apaga o token local", async () => {
    const { polarDisconnect } = await import("../src/modules/activities/polar");
    const m = mockFetch(() => new Response(null, { status: 204 }));
    try {
      await polarDisconnect(ctx.studentId);
    } finally {
      m.restore();
    }
    assert.ok(m.calls.some((c) => c.method === "DELETE" && c.url.endsWith("/v3/users/475")));
    const conn = await db.integrationConnection.findFirstOrThrow({ where: { studentId: ctx.studentId, provider: "POLAR" } });
    assert.equal(conn.accessTokenEncrypted, null);
    assert.equal(conn.status, "DISCONNECTED");
  });
});

describe("Nutricionista vê atividades", () => {
  let nutriA = { id: "", userId: "" };
  let nutriB = { id: "", userId: "" };
  before(async () => {
    const mkNutri = async (s: string) => {
      const u = await db.user.create({
        data: { name: `Teste ${s}`, email: `${TAG}-${s}@teste.local`, passwordHash: "x", role: "NUTRITIONIST", nutritionistProfile: { create: {} } },
        include: { nutritionistProfile: true },
      });
      return { id: u.nutritionistProfile!.id, userId: u.id };
    };
    nutriA = await mkNutri("nutri-a");
    nutriB = await mkNutri("nutri-b");
    await db.nutritionistPatient.create({ data: { nutritionistId: nutriA.id, studentId: ctx.otherStudentId, status: "ACTIVE" } });
  });

  it("vê calorias e resumo, nunca rota nem observações, e não vê ocultas", async () => {
    const { saveActivity } = await import("../src/modules/activities/service");
    const { getNutritionistPatientActivities } = await import("../src/modules/activities/professional");
    const when = new Date(Date.now() - 24 * 3600 * 1000);
    const { activity: seen } = await saveActivity(ctx.otherStudentId, {
      modality: "BIKE_ROAD",
      source: "FILE_IMPORT",
      externalId: "file:nutri-1",
      startedAt: when,
      durationSeconds: 3600,
      distanceM: 30000,
      calories: 750,
      caloriesSource: "DEVICE",
      routeJson: [[-23.5, -46.6, null, 0]],
      notes: "pedal com amigos",
    });
    await db.activitySession.update({ where: { id: seen.id }, data: { routeSharedWithProfessional: true } });
    const { activity: hidden } = await saveActivity(ctx.otherStudentId, {
      modality: "YOGA",
      source: "MANUAL",
      externalId: "manual:nutri-oculta",
      startedAt: new Date(when.getTime() + 5 * 3600_000),
      durationSeconds: 1800,
    });
    await db.activitySession.update({ where: { id: hidden.id }, data: { hiddenFromProfessional: true } });

    const res = await getNutritionistPatientActivities({ nutritionistId: nutriA.id, userId: nutriA.userId }, ctx.otherStudentId, {});
    const item = res.items.find((i) => i.id === seen.id);
    assert.ok(item, "vê a atividade do paciente");
    assert.equal(item!.calories, 750);
    assert.equal(item!.routeJson, null, "rota nunca vai ao nutricionista");
    assert.equal(item!.notes, null, "observações nunca vão ao nutricionista");
    assert.ok(!res.items.some((i) => i.id === hidden.id), "oculta pelo aluno");
    assert.ok(res.weekly.length >= 1);
  });

  it("outro nutricionista e vínculo arquivado recebem 403", async () => {
    const { getNutritionistPatientActivities } = await import("../src/modules/activities/professional");
    await assert.rejects(
      getNutritionistPatientActivities({ nutritionistId: nutriB.id, userId: nutriB.userId }, ctx.otherStudentId, {}),
      (e: { status?: number }) => e.status === 403,
    );
    await db.nutritionistPatient.updateMany({ where: { nutritionistId: nutriA.id, studentId: ctx.otherStudentId }, data: { status: "ARCHIVED" } });
    await assert.rejects(
      getNutritionistPatientActivities({ nutritionistId: nutriA.id, userId: nutriA.userId }, ctx.otherStudentId, {}),
      (e: { status?: number }) => e.status === 403,
    );
  });
});

describe("Dados do relógio na corrida", () => {
  it("corrida do relógio no mesmo horário de uma corrida do app fica vinculada e é encontrada pela corrida", async () => {
    const { saveActivity, getLinkedWatchData } = await import("../src/modules/activities/service");
    const start = new Date("2026-12-15T09:00:00.000Z");
    const run = await db.runningSession.create({
      data: {
        trainerId: ctx.trainerId,
        studentId: ctx.studentId,
        localDate: "2026-12-15",
        environment: "STREET",
        status: "COMPLETED",
        startedAt: start,
        finishedAt: new Date(start.getTime() + 1800_000),
        durationSeconds: 1800,
        distanceKm: 5,
      },
    });
    const { activity, outcome } = await saveActivity(ctx.studentId, {
      modality: "RUN",
      source: "APPLE_HEALTH",
      externalId: "hk:run-linked",
      startedAt: new Date(start.getTime() + 60_000),
      durationSeconds: 1750,
      distanceM: 5000,
      avgHr: 158,
      calories: 380,
      caloriesSource: "DEVICE",
    });
    assert.equal(outcome, "LINKED");
    assert.equal(activity.linkedRunningSessionId, run.id);
    const linked = await getLinkedWatchData(ctx.studentId, { runningSessionId: run.id });
    assert.equal(linked?.avgHr, 158);
    assert.equal(await getLinkedWatchData(ctx.otherStudentId, { runningSessionId: run.id }), null, "outro aluno não vê");
  });
});

describe("Revisão final (entrega 2)", () => {
  it("sincronizar de novo não baixa outra vez os treinos da Polar já importados", async () => {
    const { polarExchange, polarSync } = await import("../src/modules/activities/polar");
    process.env.POLAR_CLIENT_ID = "polar-id";
    process.env.POLAR_CLIENT_SECRET = "polar-segredo";
    let m = mockFetch((url) => {
      if (url.includes("/oauth2/token")) return json({ access_token: "tk-r", x_user_id: 8080 });
      if (url.endsWith("/v3/users")) return json({}, 200);
      return json({}, 404);
    });
    try {
      await polarExchange(ctx.otherStudentId, "c", "https://app.teste/retorno");
    } finally {
      m.restore();
    }
    const list = [summary("RS1", "2026-12-10T06:00:00"), summary("RS2", "2026-12-11T06:00:00")];
    const handler: Handler = (url) => {
      if (url.endsWith("/v3/exercises")) return json(list);
      if (url.endsWith("/fit")) return new Response("", { status: 404 });
      const id = url.split("/").pop()!;
      return json(list.find((e) => e.id === id) ?? {}, list.some((e) => e.id === id) ? 200 : 404);
    };
    m = mockFetch(handler);
    try {
      const first = await polarSync(ctx.otherStudentId);
      assert.equal(first.created, 2);
    } finally {
      m.restore();
    }
    m = mockFetch(handler);
    try {
      const second = await polarSync(ctx.otherStudentId);
      assert.equal(second.created, 0);
      assert.equal(m.calls.filter((c) => /\/v3\/exercises\/RS\d/.test(c.url)).length, 0, "não baixa de novo o que já foi importado");
    } finally {
      m.restore();
    }
  });
});
