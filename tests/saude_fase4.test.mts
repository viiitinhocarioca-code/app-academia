import "dotenv/config";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import type { SessionUser } from "../src/lib/auth";
import { db } from "../src/lib/db";
import { addDaysToLocalDate, formatLocalDate, getLocalDayOfWeek } from "../src/lib/timezone";
import { resolveViewerAccess } from "../src/modules/saude/access";
import * as pro from "../src/modules/saude/pro";
import * as saude from "../src/modules/saude/service";

const code = (expected: string) => (error: unknown) => (error as { code?: string }).code === expected;
const TAG = `teste-saude4-${Date.now()}`;

function asViewer(u: { id: string; email: string; name: string }, extra: Partial<SessionUser> = {}): SessionUser {
  return { id: u.id, email: u.email, name: u.name, role: "STUDENT", isActive: true, trainerId: null, studentId: null, ...extra } as SessionUser;
}

describe("Minha Saúde — fase 4 (profissionais e clínicas)", () => {
  let studentId = "";
  let patientUser = { id: "", email: "", name: "" };
  let otherStudentId = "";
  let doctor: SessionUser;
  let doctor2: SessionUser;
  let coach: SessionUser;
  let family: SessionUser;
  let admin: SessionUser;
  let orgId = "";
  let today = "";

  const rx = () => ({
    prescribedDoseMg: 2.5,
    prescribedVolumeMl: null,
    scheduleType: "WEEKLY" as const,
    intervalDays: null,
    weekday: getLocalDayOfWeek(today),
    timeOfDay: "08:00",
    effectiveFrom: addDaysToLocalDate(today, -7),
    prescriberName: null,
    notes: null,
  });

  before(async () => {
    today = formatLocalDate(new Date(), "America/Sao_Paulo");
    const mk = (s: string, role: "STUDENT" | "ADMIN" = "STUDENT", student = false) =>
      db.user.create({
        data: { name: `Teste ${s}`, email: `${TAG}-${s}@teste.local`, passwordHash: "x", role, ...(student ? { studentProfile: { create: {} } } : {}) },
        include: { studentProfile: true },
      });
    const p = await mk("paciente", "STUDENT", true);
    const o = await mk("outro", "STUDENT", true);
    studentId = p.studentProfile!.id;
    patientUser = { id: p.id, email: p.email, name: p.name };
    otherStudentId = o.studentProfile!.id;
    const d1 = await mk("medico");
    const d2 = await mk("medico2");
    const c = await mk("assessor");
    const f = await mk("familiar");
    const a = await mk("admin", "ADMIN");
    doctor = asViewer(d1);
    doctor2 = asViewer(d2);
    coach = asViewer(c);
    family = asViewer(f);
    admin = asViewer(a, { role: "ADMIN" });
    const org = await db.organization.create({ data: { name: "Clínica Teste", slug: `${TAG}-clinica` } });
    orgId = org.id;
    await db.organizationMember.createMany({
      data: [
        { organizationId: orgId, userId: d1.id, role: "OWNER" },
        { organizationId: orgId, userId: d2.id, role: "STAFF" },
      ],
    });
    await db.organizationPatient.create({ data: { organizationId: orgId, studentId } });
  });

  after(async () => {
    await db.organization.deleteMany({ where: { id: orgId } });
    await db.user.deleteMany({ where: { email: { startsWith: TAG } } });
    await db.$disconnect();
  });

  it("registro pendente não convida; admin aprova e só então o profissional atua", async () => {
    await pro.requestProfessionalProfile(doctor.id, { kind: "DOCTOR", registryType: "CRM", registryNumber: "123456", registryState: "SP", specialty: "Endocrinologia" });
    await assert.rejects(pro.proInvitePatient(doctor, { email: patientUser.email, role: "DOCTOR", message: null }), code("PROFILE_NOT_APPROVED"));
    const profile = await db.healthProfessionalProfile.findFirstOrThrow({ where: { userId: doctor.id } });
    await assert.rejects(pro.adminReviewProfessionalProfile(doctor, profile.id, "APPROVED"), code("FORBIDDEN_ROLE"));
    assert.equal(await pro.adminReviewProfessionalProfile(admin, profile.id, "APPROVED"), "APPROVED");
    for (const [v, kind] of [[doctor2, "DOCTOR"], [coach, "RUNNING_COACH"]] as const) {
      await pro.requestProfessionalProfile(v.id, { kind, registryType: kind === "DOCTOR" ? "CRM" : "CREF", registryNumber: "999999", registryState: "RJ", specialty: null });
      const pr = await db.healthProfessionalProfile.findFirstOrThrow({ where: { userId: v.id } });
      await pro.adminReviewProfessionalProfile(admin, pr.id, "APPROVED");
    }
  });

  it("convite fica pendente; sem aceite o paciente nem aparece; aceite libera só o escolhido", async () => {
    const res = await pro.proInvitePatient(doctor, { email: patientUser.email, role: "DOCTOR", message: "Acompanhamento" });
    assert.deepEqual(res, { ok: true });
    assert.deepEqual(await pro.proInvitePatient(doctor, { email: "nao-existe@teste.local", role: "DOCTOR", message: null }), { ok: true }, "resposta igual (não revela conta)");
    await assert.rejects(pro.proPatientTab(doctor, studentId, "symptoms"), code("PATIENT_NOT_FOUND"));
    const links = await pro.listPatientLinks(studentId);
    assert.equal(links[0].status, "INVITED");
    assert.deepEqual(links[0].categories, []);
    await pro.patientRespondLink(studentId, patientUser.id, links[0].id, { action: "ACCEPT", categories: ["SYMPTOMS"] });
    const ok = await pro.proPatientTab(doctor, studentId, "symptoms");
    assert.ok("items" in (ok as object));
    await assert.rejects(pro.proPatientTab(doctor, studentId, "treatments"), code("CATEGORY_NOT_AUTHORIZED"));
    const access = await resolveViewerAccess(doctor, studentId);
    assert.equal(access.canPrescribe, false, "sem categoria de tratamento não prescreve");
  });

  it("médico autorizado registra tratamento validado; versões nunca sobrescrevem", async () => {
    const link = (await pro.listPatientLinks(studentId))[0];
    await pro.patientRespondLink(studentId, patientUser.id, link.id, { action: "UPDATE", categories: ["SYMPTOMS", "MEDICATION"] });
    const tid = await pro.proCreateTreatment(doctor, studentId, {
      medicationName: "Medicamento Pro",
      activeIngredient: "Princípio",
      presentation: "Caneta",
      manufacturer: null,
      concentrationMgPerMl: null,
      startedOn: addDaysToLocalDate(today, -7),
      nextVisitDate: null,
      notes: null,
      prescription: rx(),
    });
    let v = await db.healthPrescriptionVersion.findMany({ where: { treatmentId: tid }, orderBy: { version: "asc" } });
    assert.equal(v[0].source, "PROFESSIONAL_VALIDATED");
    assert.equal(v[0].createdByUserId, doctor.id);
    await pro.proAddPrescriptionVersion(doctor, studentId, tid, { ...rx(), prescribedDoseMg: 5, effectiveFrom: today });
    v = await db.healthPrescriptionVersion.findMany({ where: { treatmentId: tid }, orderBy: { version: "asc" } });
    assert.equal(v.length, 2);
    assert.equal(Number(v[0].prescribedDoseMg), 2.5, "versão anterior preservada");
    assert.equal(v[1].source, "PROFESSIONAL_VALIDATED");
    const patientView = await saude.getTreatmentDetail(studentId, tid);
    assert.equal(patientView.currentVersion?.source, "PROFESSIONAL_VALIDATED", "app do paciente recebe a versão validada");
  });

  it("assessor de corrida não prescreve nem recebe tratamento, mesmo convidado", async () => {
    await pro.proInvitePatient(coach, { email: patientUser.email, role: "RUNNING_COACH", message: null });
    const link = (await pro.listPatientLinks(studentId)).find((l) => l.role === "RUNNING_COACH")!;
    await assert.rejects(
      pro.patientRespondLink(studentId, patientUser.id, link.id, { action: "ACCEPT", categories: ["RUNNING", "MEDICATION"] }),
      code("CATEGORY_NOT_ALLOWED"),
    );
    await pro.patientRespondLink(studentId, patientUser.id, link.id, { action: "ACCEPT", categories: ["RUNNING"] });
    const tid = (await db.medicationTreatment.findFirstOrThrow({ where: { studentId } })).id;
    await assert.rejects(pro.proAddPrescriptionVersion(coach, studentId, tid, rx()), code("CATEGORY_NOT_AUTHORIZED"));
    assert.ok(await pro.proPatientTab(coach, studentId, "running"));
  });

  it("mesma clínica não concede acesso: colega sem vínculo próprio não vê o paciente", async () => {
    await assert.rejects(pro.proPatientTab(doctor2, studentId, "overview"), code("PATIENT_NOT_FOUND"));
    await assert.rejects(pro.proMonthly(doctor2, studentId, { from: addDaysToLocalDate(today, -30), to: today }), code("PATIENT_NOT_FOUND"));
    const dash = await pro.proDashboard(doctor2);
    assert.equal(dash.patients.length, 0);
  });

  it("administrador da plataforma não tem acesso clínico por padrão", async () => {
    await assert.rejects(pro.proPatientTab(admin, studentId, "overview"), code("PATIENT_NOT_FOUND"));
  });

  it("anotação privada não vaza para outro profissional; nota ao paciente aparece no histórico", async () => {
    await pro.proAddNote(doctor, studentId, { title: "Interna", body: "Nota privada do médico", visibility: "PRIVATE" });
    const coachHistory = (await pro.proPatientTab(coach, studentId, "history")) as { notes: Array<{ body: string }> };
    assert.ok(!coachHistory.notes.some((n) => n.body.includes("privada")));
    const docHistory = (await pro.proPatientTab(doctor, studentId, "history")) as { notes: Array<{ body: string }> };
    assert.ok(docHistory.notes.some((n) => n.body.includes("privada")));
  });

  it("central de feedback: sintoma aparece, resposta chega ao paciente sem expor a nota interna", async () => {
    const s = await saude.createSymptom(studentId, patientUser.id, {
      symptomCode: "NAUSEA",
      customLabel: null,
      intensity: "MODERATE",
      localDate: today,
      localTime: null,
      durationMinutes: null,
      impactActivities: false,
      impactEating: true,
      notes: null,
    });
    const fb = await pro.proFeedback(doctor, { from: addDaysToLocalDate(today, -7), to: today });
    const item = fb.items.find((i) => i.sourceId === s.id)!;
    assert.ok(item);
    await pro.proReviewFeedback(doctor, { sourceType: "SYMPTOM", sourceId: s.id, status: "SEEN", note: "nota interna", reply: "Obrigado por registrar, falamos na consulta.", taskTitle: "Rever na consulta", taskDueDate: today });
    const replies = await pro.patientReplies(studentId);
    assert.equal(replies[0].reply, "Obrigado por registrar, falamos na consulta.");
    assert.ok(!JSON.stringify(replies).includes("nota interna"));
    // Assessor sem categoria de sintomas não vê nem revisa.
    const coachFb = await pro.proFeedback(coach, { from: addDaysToLocalDate(today, -7), to: today });
    assert.ok(!coachFb.items.some((i) => i.sourceId === s.id));
    await assert.rejects(pro.proReviewFeedback(coach, { sourceType: "SYMPTOM", sourceId: s.id, status: "SEEN" }), code("CATEGORY_NOT_AUTHORIZED"));
  });

  it("agenda profissional aparece no calendário do paciente, que confirma presença", async () => {
    const id = await pro.proCreateAppointment(doctor, studentId, { kind: "MEDICAL", title: "Retorno", localDate: addDaysToLocalDate(today, 3), localTime: "10:00", location: null, notes: null });
    const cal = await saude.getCalendar(studentId, today, addDaysToLocalDate(today, 10));
    assert.ok(cal.events.some((e) => e.refId === id));
    await pro.patientConfirmAppointment(studentId, id);
    assert.ok((await db.healthAppointment.findUniqueOrThrow({ where: { id } })).confirmedAt);
    await assert.rejects(pro.proCreateAppointment(doctor2, studentId, { kind: "MEDICAL", title: "X", localDate: today, localTime: null, location: null, notes: null }), code("PATIENT_NOT_FOUND"));
  });

  it("programa: profissional vinculado cria; outro paciente é recusado; colega STAFF não cria modelo da clínica", async () => {
    const id = await pro.saveProgram(doctor, {
      studentId,
      organizationId: orgId,
      kind: "MEDICATION_FOLLOWUP",
      name: "Acompanhamento 90 dias",
      description: null,
      durationDays: 90,
      startDate: today,
      isTemplate: false,
      goals: [{ label: "Consultas mensais", target: "3" }],
      plannedAppointments: 3,
      plannedCheckinsPerWeek: 3,
    });
    assert.ok((await pro.listPatientPrograms(studentId, patientUser.id)).some((p) => p.id === id));
    await assert.rejects(
      pro.saveProgram(doctor, { studentId: otherStudentId, organizationId: null, kind: "CUSTOM", name: "Nope", description: null, durationDays: 30, startDate: null, isTemplate: false, goals: [], plannedAppointments: null, plannedCheckinsPerWeek: null }),
      code("PATIENT_NOT_FOUND"),
    );
    await assert.rejects(
      pro.saveProgram(doctor2, { studentId: null, organizationId: orgId, kind: "CUSTOM", name: "Modelo", description: null, durationDays: 30, startDate: null, isTemplate: true, goals: [], plannedAppointments: null, plannedCheckinsPerWeek: null }),
      code("ORG_FORBIDDEN"),
    );
  });

  it("familiar convidado pelo paciente vê só o autorizado; revogação é imediata", async () => {
    await pro.patientInvite(studentId, patientUser.id, { email: family.email, role: "FAMILY", categories: ["CHECKINS"] });
    assert.ok(await pro.proPatientTab(family, studentId, "checkins"));
    await assert.rejects(pro.proPatientTab(family, studentId, "symptoms"), code("CATEGORY_NOT_AUTHORIZED"));
    const link = (await pro.listPatientLinks(studentId)).find((l) => l.role === "FAMILY")!;
    await pro.patientRespondLink(studentId, patientUser.id, link.id, { action: "REVOKE" });
    await assert.rejects(pro.proPatientTab(family, studentId, "checkins"), code("PATIENT_NOT_FOUND"));
    // Médico também perde tudo na hora ao revogar.
    const doc = (await pro.listPatientLinks(studentId)).find((l) => l.role === "DOCTOR")!;
    await pro.patientRespondLink(studentId, patientUser.id, doc.id, { action: "REVOKE" });
    await assert.rejects(pro.proPatientTab(doctor, studentId, "symptoms"), code("PATIENT_NOT_FOUND"));
    const events = await db.healthConsentEvent.findMany({ where: { studentId }, orderBy: { createdAt: "asc" } });
    assert.ok(events.filter((e) => e.action === "REVOKED").length >= 2);
  });

  it("paciente convidando profissional não aprovado recebe a mesma mensagem genérica", async () => {
    await assert.rejects(
      pro.patientInvite(studentId, patientUser.id, { email: `${TAG}-outro@teste.local`, role: "DOCTOR", categories: [] }),
      code("PROFESSIONAL_NOT_FOUND"),
    );
  });

  it("toda leitura de dados do paciente fica auditada", async () => {
    const n = await db.auditLog.count({ where: { action: "HEALTH_PATIENT_DATA_VIEWED", entityId: studentId } });
    assert.ok(n >= 4);
  });
});
