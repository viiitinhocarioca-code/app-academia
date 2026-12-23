import "dotenv/config";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import type { SessionUser } from "../src/lib/auth";
import { db } from "../src/lib/db";
import { decryptSecret, encryptSecret } from "../src/lib/crypto";
import { addDaysToLocalDate, formatLocalDate } from "../src/lib/timezone";
import { runAi, validateAiText } from "../src/modules/saude/ai";
import { patientSummary, setAiConsent } from "../src/modules/saude/assistant";
import * as devices from "../src/modules/saude/devices";
import { listFlags, setFlag } from "../src/modules/saude/flags";
import * as life from "../src/modules/saude/life";
import { buildReport } from "../src/modules/saude/management";
import { extractDocument, matchIndicator } from "../src/modules/saude/ocr";
import { isStable, netWeight, progressToTarget, toGrams } from "../src/modules/saude/scale";
import * as saude from "../src/modules/saude/service";

const code = (expected: string) => (error: unknown) => (error as { code?: string }).code === expected;
const TAG = `teste-saude56-${Date.now()}`;

describe("Minha Saúde — fases 5 e 6", () => {
  let studentId = "";
  let userId = "";
  let admin: SessionUser;
  let today = "";
  const realFetch = globalThis.fetch;
  const savedEnv = { ...process.env };

  before(async () => {
    today = formatLocalDate(new Date(), "America/Sao_Paulo");
    const u = await db.user.create({
      data: { name: "Teste 56", email: `${TAG}-a@teste.local`, passwordHash: "x", role: "STUDENT", studentProfile: { create: {} } },
      include: { studentProfile: true },
    });
    studentId = u.studentProfile!.id;
    userId = u.id;
    const a = await db.user.create({ data: { name: "Admin 56", email: `${TAG}-adm@teste.local`, passwordHash: "x", role: "ADMIN" } });
    admin = { id: a.id, email: a.email, name: a.name, role: "ADMIN", isActive: true, trainerId: null, studentId: null } as SessionUser;
  });

  after(async () => {
    globalThis.fetch = realFetch;
    process.env = savedEnv;
    await db.platformFeatureFlag.deleteMany({ where: { updatedByUserId: admin.id } });
    await db.healthAiUsage.deleteMany({ where: { userId } });
    await db.user.deleteMany({ where: { email: { startsWith: TAG } } });
    await db.$disconnect();
  });

  it("flags: dependentes de terceiros ficam desligadas; só admin altera", async () => {
    delete process.env.STRAVA_CLIENT_ID;
    const flags = await listFlags();
    const strava = flags.find((f) => f.key === "STRAVA")!;
    assert.equal(strava.effective, false);
    assert.equal(flags.find((f) => f.key === "MODEL_3D")!.infrastructureReady, false, "sem GLB oficial, 3D não conta como pronto");
    assert.equal(flags.find((f) => f.key === "FEMALE_HEALTH")!.effective, true);
    await assert.rejects(setFlag({ ...admin, role: "STUDENT" } as SessionUser, "STRAVA", true), code("FORBIDDEN_ROLE"));
  });

  it("IA: desligada por padrão, app segue com resumo determinístico; falha do provedor não quebra", async () => {
    await assert.rejects(runAi(userId, { feature: "PATIENT_SUMMARY", system: "x", text: "y" }, studentId), code("AI_DISABLED"));
    const s = await patientSummary(studentId, userId, "week", false);
    assert.equal(s.generatedBy, "APP");
    assert.ok(s.missing.some((m) => m.includes("hidratação")), "aponta registros ausentes");
    // Liga a flag e um provedor apontado para porta fechada (nenhuma chamada real sai).
    await setFlag(admin, "AI_ASSISTANT", true);
    process.env.AI_PROVIDER = "anthropic";
    process.env.ANTHROPIC_API_KEY = "teste-invalida";
    process.env.ANTHROPIC_BASE_URL = "http://127.0.0.1:9";
    await assert.rejects(runAi(userId, { feature: "PATIENT_SUMMARY", system: "x", text: "y" }, studentId), code("AI_CONSENT_REQUIRED"));
    await setAiConsent(studentId, true);
    await assert.rejects(patientSummary(studentId, userId, "week", true), code("AI_PROVIDER_ERROR"));
    const usage = await db.healthAiUsage.findMany({ where: { userId } });
    assert.ok(usage.some((u) => u.status === "ERROR") && usage.some((u) => u.status === "DISABLED"));
    assert.ok(usage.every((u) => !("text" in u)), "uso registra só metadados");
    await setFlag(admin, "AI_ASSISTANT", false);
    delete process.env.AI_PROVIDER;
  });

  it("IA: validação bloqueia dose, diagnóstico e causalidade", () => {
    assert.equal(validateAiText("Nesta semana você registrou 3 treinos e 2 dias sem água.").ok, true);
    for (const bad of ["Recomendo aumentar a dose", "Você tem diabetes", "use 5 mg", "piorou por causa do medicamento", "o diagnóstico provável"]) {
      assert.equal(validateAiText(bad).ok, false, bad);
    }
  });

  it("OCR: indicador reconhecido sem converter unidade; desligado não processa", async () => {
    assert.equal(matchIndicator("Hemoglobina Glicada (HbA1c)"), "HBA1C");
    assert.equal(matchIndicator("GLICOSE EM JEJUM"), "GLUCOSE");
    assert.equal(matchIndicator("Ferritina"), "CUSTOM");
    const doc = await db.healthDocument.create({
      data: { studentId, category: "EXAM", title: "Laudo", storageKey: `${studentId.toLowerCase()}/${"a".repeat(40)}.pdf`, mimeType: "application/pdf", sizeBytes: 10, sha256: "x" },
    });
    await assert.rejects(extractDocument(studentId, userId, doc.id, "EXAM"), (e: unknown) => ["AI_DISABLED", "ENOENT"].some((c) => String((e as { code?: string }).code).includes(c)));
  });

  it("central de dados: idempotente, atualiza ao mudar, conflito entre fontes e estimativa pendente", async () => {
    const base = { dataType: "WEIGHT" as const, valueNumeric: 80, valueText: null, unit: "kg", measuredAt: new Date().toISOString(), endedAt: null, origin: "DEVICE" as const, metadata: null };
    let r = await devices.ingestRecords(studentId, "WITHINGS", [{ ...base, externalId: "w1" }]);
    assert.equal(r.created, 1);
    r = await devices.ingestRecords(studentId, "WITHINGS", [{ ...base, externalId: "w1" }]);
    assert.equal(r.unchanged, 1, "mesma medição não duplica");
    r = await devices.ingestRecords(studentId, "WITHINGS", [{ ...base, externalId: "w1", valueNumeric: 80.2 }]);
    assert.equal(r.updated, 1);
    r = await devices.ingestRecords(studentId, "APPLE_HEALTHKIT", [{ ...base, externalId: "hk1", valueNumeric: 82 }]);
    assert.equal(r.conflicts, 1, "valores diferentes no mesmo horário viram conflito");
    r = await devices.ingestRecords(studentId, "WITHINGS", [{ ...base, externalId: "bf1", dataType: "BODY_FAT", valueNumeric: 25, unit: "%" }]);
    assert.equal(r.pending, 1, "bioimpedância pede confirmação");
    const list = await devices.listDataRecords(studentId, { status: "PENDING_CONFIRMATION" });
    assert.equal(list[0].isEstimate, true);
    await devices.reviewDataRecord(studentId, list[0].id, "CONFIRMED");
    assert.equal((await devices.listDataRecords(studentId, { status: "PENDING_CONFIRMATION" })).length, 0);
  });

  it("Strava: state assinado, mapeamento fiel, rotação de token e falha do provedor", async () => {
    const state = devices.signOAuthState(studentId);
    assert.equal(devices.verifyOAuthState(state), studentId);
    assert.throws(() => devices.verifyOAuthState(state.replace(/.$/, "x")), code("OAUTH_STATE_INVALID"));
    const m = devices.mapStravaActivity({ id: 7, sport_type: "Run", start_date: "2026-12-20T10:00:00Z", distance: 5000, moving_time: 1500, elapsed_time: 1600, average_heartrate: 150 });
    assert.equal(m.valueNumeric, 5);
    assert.equal((m.metadata as { paceSecPerKm: number }).paceSecPerKm, 300);
    assert.equal((m.metadata as { calories: number | null }).calories, null, "calorias não são estimadas");
    await assert.rejects(devices.stravaSync(studentId), code("STRAVA_NOT_CONNECTED"));
    process.env.STRAVA_CLIENT_ID = "id-teste";
    process.env.STRAVA_CLIENT_SECRET = "segredo-teste";
    await db.integrationConnection.create({
      data: { studentId, provider: "STRAVA", status: "CONNECTED", externalUserId: "99", accessTokenEncrypted: encryptSecret("velho"), refreshTokenEncrypted: encryptSecret("refresh-velho"), tokenExpiresAt: new Date(Date.now() - 1000), scopes: ["activity:read_all"] },
    });
    const calls: string[] = [];
    globalThis.fetch = (async (url: string | URL) => {
      const u = String(url);
      calls.push(u);
      if (u.includes("/oauth/token")) return new Response(JSON.stringify({ access_token: "novo", refresh_token: "refresh-novo", expires_at: Math.floor(Date.now() / 1000) + 3600 }), { status: 200 });
      return new Response(JSON.stringify([{ id: 1, sport_type: "Run", start_date: new Date().toISOString(), distance: 3000, moving_time: 1000, elapsed_time: 1100 }]), { status: 200 });
    }) as typeof fetch;
    const r = await devices.stravaSync(studentId);
    assert.equal(r.created, 1);
    const conn = await db.integrationConnection.findFirstOrThrow({ where: { studentId, provider: "STRAVA" } });
    assert.equal(decryptSecret(conn.refreshTokenEncrypted!), "refresh-novo", "refresh rotacionado e criptografado");
    assert.ok(calls[0].includes("/oauth/token"), "token expirado é renovado antes da leitura");
    const rec = (await devices.listDataRecords(studentId, { provider: "STRAVA" }))[0];
    assert.deepEqual(rec.usagePermissions, devices.STRAVA_PERMISSIONS, "sem IA e sem repasse (regra do provedor)");
    // Provedor fora do ar: conexão vira erro de sincronização, sem derrubar o app.
    globalThis.fetch = (async () => new Response("", { status: 503 })) as typeof fetch;
    await db.integrationConnection.update({ where: { id: conn.id }, data: { tokenExpiresAt: new Date(Date.now() + 3_600_000) } });
    await assert.rejects(devices.stravaSync(studentId), code("STRAVA_ERROR"));
    assert.equal((await db.integrationConnection.findUniqueOrThrow({ where: { id: conn.id } })).status, "SYNC_ERROR");
    globalThis.fetch = realFetch;
    const center = await devices.getDeviceCenter(studentId);
    assert.equal(center.items.find((i) => i.key === "APPLE_HEALTHKIT")!.state, "EXTERNAL_DEPENDENCY", "sem app nativo, nunca aparece conectado");
    await devices.disconnectProvider(studentId, "STRAVA");
    const after = await db.integrationConnection.findUniqueOrThrow({ where: { id: conn.id } });
    assert.equal(after.accessTokenEncrypted, null, "revogação apaga tokens na hora");
  });

  it("ponte nativa: bloqueada sem app; token inválido recusado", async () => {
    await assert.rejects(devices.createBridgeToken(studentId, "APPLE_HEALTHKIT", null), code("BRIDGE_UNAVAILABLE"));
    await assert.rejects(devices.authenticateBridge("hb_invalido"), code("BRIDGE_UNAUTHORIZED"));
    await assert.rejects(devices.authenticateBridge(null), code("BRIDGE_UNAUTHORIZED"));
  });

  it("balança: estabilidade, tara, unidades e progresso sem alterar a prescrição", () => {
    assert.equal(isStable([80, 84, 85, 85, 86]), true);
    assert.equal(isStable([60, 70, 80, 85]), false);
    assert.equal(netWeight(185, 100), 85);
    assert.equal(netWeight(50, 100), 0);
    assert.equal(toGrams(1, "lb"), 453.6);
    assert.deepEqual(progressToTarget(85, 100), { percent: 85, remainingG: 15, exceededG: 0 });
    assert.equal(progressToTarget(110, 100).exceededG, 10);
  });

  it("saúde feminina: desligada por padrão; estimativa só com 3+ ciclos e rotulada", async () => {
    await assert.rejects(life.saveCycle(studentId, userId, { startDate: today, endDate: null, flow: null, notes: null }), code("FEMALE_HEALTH_DISABLED"));
    await life.setFemaleHealth(studentId, true, "CYCLE");
    for (const d of [-84, -56, -28]) await life.saveCycle(studentId, userId, { startDate: addDaysToLocalDate(today, d), endDate: addDaysToLocalDate(today, d + 4), flow: "MODERATE", notes: null });
    const f = await life.getFemaleHealth(studentId, addDaysToLocalDate(today, -90), today);
    assert.equal(f.estimate?.averageDays, 28);
    assert.equal(f.estimate?.date, today);
    assert.ok(f.estimate?.notice.includes("contraceptivo"));
    assert.equal(life.estimateNextStart([today, addDaysToLocalDate(today, -28)]), null, "dois ciclos não bastam");
    await life.saveFemaleLog(studentId, userId, { localDate: today, symptoms: ["CRAMPS"], mood: 3, notes: null });
    await life.saveFemaleLog(studentId, userId, { localDate: today, symptoms: ["CRAMPS", "FATIGUE"], mood: 2, notes: null });
    assert.equal(await db.healthFemaleLog.count({ where: { studentId } }), 1, "um registro por dia, corrigível");
    const tl = await life.femaleCombinedTimeline(studentId, addDaysToLocalDate(today, -30), today);
    assert.ok(tl.days.some((d) => d.menstruation));
    await life.setFemaleHealth(studentId, true, "MENOPAUSE");
    assert.equal((await life.getFemaleHealth(studentId, addDaysToLocalDate(today, -90), today)).estimate, null);
  });

  it("pós-tratamento: encerrar preserva histórico e registra motivo e responsável", async () => {
    const t = await saude.createTreatment(studentId, userId, {
      medicationName: "Medicamento 56",
      activeIngredient: null,
      manufacturer: null,
      presentation: null,
      concentrationMgPerMl: null,
      startedOn: addDaysToLocalDate(today, -60),
      nextVisitDate: null,
      notes: null,
      hasPrescription: true,
      prescription: { prescribedDoseMg: 1, prescribedVolumeMl: null, scheduleType: "DAILY", intervalDays: null, weekday: null, timeOfDay: "08:00", effectiveFrom: addDaysToLocalDate(today, -60), prescriberName: null, notes: null },
    });
    await saude.createApplication(studentId, userId, { treatmentId: t.id, localDate: addDaysToLocalDate(today, -10), localTime: null, doseMg: null, volumeMl: null, site: "NOT_INFORMED", siteNotes: null, lotNumber: null, expiresOn: null, notes: null, stock: null, clientMutationId: null });
    await life.endTreatmentWithReason(studentId, userId, t.id, "COMPLETED", "Dra. Exemplo");
    const post = await life.getPostTreatment(studentId);
    assert.equal(post.items[0].responsible, "Dra. Exemplo");
    assert.equal(post.items[0].reason, "Concluído conforme orientação profissional");
    assert.equal(await db.medicationApplication.count({ where: { treatmentId: t.id, deletedAt: null } }), 1, "histórico preservado");
    assert.ok(post.notice.includes("não sugere"));
  });

  it("hábitos: dia feito e descanso, futuro bloqueado, pausa e mensagem positiva", async () => {
    const id = await life.createHabit(studentId, { name: "Caminhar", kind: "WALK", targetPerWeek: 2 });
    await life.logHabit(studentId, id, today, "DONE");
    await assert.rejects(life.logHabit(studentId, id, addDaysToLocalDate(today, 1), "DONE"), code("FUTURE_DATE"));
    let h = (await life.getHabits(studentId)).habits.find((x) => x.id === id)!;
    assert.equal(h.done, 1);
    assert.ok(!/falh|perd|puni/i.test(h.message));
    await life.logHabit(studentId, id, today, "REST");
    h = (await life.getHabits(studentId)).habits.find((x) => x.id === id)!;
    assert.equal(h.days.find((d) => d.date === today)!.status, "REST");
    await life.updateHabit(studentId, id, { paused: true });
    h = (await life.getHabits(studentId)).habits.find((x) => x.id === id)!;
    assert.equal(h.paused, true);
    // Hábito automático pela hidratação registrada.
    await db.hydrationLog.create({ data: { studentId, volumeMl: 300, containerLabel: "Copo", localDate: today } });
    const auto = await life.createHabit(studentId, { name: "Água", kind: "HYDRATION", targetPerWeek: 7 });
    assert.equal((await life.getHabits(studentId)).habits.find((x) => x.id === auto)!.days.find((d) => d.date === today)!.auto, true);
  });

  it("relatório longitudinal de 365 dias com seções escolhidas", async () => {
    const r = await buildReport(studentId, addDaysToLocalDate(today, -364), today, ["TREATMENT", "APPLICATIONS", "PROGRAMS", "APPOINTMENTS", "FEMALE_HEALTH"]);
    const keys = r.sections.map((s) => s.key);
    assert.ok(keys.includes("FEMALE_HEALTH"), "incluída só porque foi escolhida e está ativa");
    assert.ok(r.sections.find((s) => s.key === "FEMALE_HEALTH")!.lines.length >= 3);
    const without = await buildReport(studentId, addDaysToLocalDate(today, -364), today, ["TREATMENT"]);
    assert.ok(!without.sections.some((s) => s.key === "FEMALE_HEALTH"));
  });
});
