/**
 * Minha Saúde — Fase 4: profissionais, vínculos, painel, visão 360, prescrição validada,
 * acompanhamento mensal, central de feedback, programas e agenda profissional.
 * Toda leitura passa por access.ts; toda visualização de dados do paciente é auditada.
 */
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import type { SessionUser } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";
import { db } from "@/lib/db";
import { addDaysToLocalDate, formatLocalDate, normalizeTimezone } from "@/lib/timezone";
import { notifyHealthEvent } from "./notifications";
import { HttpError } from "@/modules/tenant/guard";
import {
  LINK_ROLES,
  PRO_CATEGORY_KEYS,
  ROLE_CATEGORY_LIMITS,
  getApprovedKinds,
  listViewerPatientIds,
  requireAnyLink,
  requireViewerCategory,
  resolveViewerAccess,
  type LinkRole,
  type ProCategory,
} from "./access";
import {
  LOCAL_DATE,
  LOCAL_TIME,
  PATIENT_TABS,
  prescriptionInput,
  PROFESSIONAL_KINDS,
  PROGRAM_KINDS,
  SYMPTOM_CATALOG,
  type PatientTab,
  type ProfessionalKind,
  type ProgramKind,
  type SymptomCode,
} from "./contracts";
export { PATIENT_TABS, PROFESSIONAL_KINDS, PROGRAM_KINDS, type PatientTab, type ProfessionalKind, type ProgramKind } from "./contracts";
import { getHealthEvolution, getJourney } from "./integrated";
import { buildReport, listDocuments, listExams } from "./management";
import {
  addPrescriptionVersion,
  createTreatment,
  getCalendar,
  listApplications,
  listCheckIns,
  listSymptoms,
  listTreatments,
} from "./service";

// ─── Perfis profissionais ────────────────────────────────────────

export const professionalProfileInput = z.object({
  kind: z.enum(Object.keys(PROFESSIONAL_KINDS) as [ProfessionalKind, ...ProfessionalKind[]]),
  registryType: z.string().trim().min(2).max(30),
  registryNumber: z.string().trim().min(3).max(30),
  registryState: z.string().trim().length(2).toUpperCase().nullable(),
  specialty: z.string().trim().max(80).nullable(),
});

export async function listMyProfessionalProfiles(userId: string) {
  return db.healthProfessionalProfile.findMany({
    where: { userId },
    select: { id: true, kind: true, registryType: true, registryNumber: true, registryState: true, specialty: true, status: true, reviewedAt: true },
  });
}

/** Cadastro fica PENDENTE até o admin conferir o registro. Nada é liberado antes disso. */
export async function requestProfessionalProfile(userId: string, input: z.infer<typeof professionalProfileInput>) {
  const existing = await db.healthProfessionalProfile.findUnique({ where: { userId_kind: { userId, kind: input.kind } } });
  if (existing?.status === "APPROVED") throw new HttpError(409, "ALREADY_APPROVED", "Este perfil já está aprovado.");
  const row = await db.healthProfessionalProfile.upsert({
    where: { userId_kind: { userId, kind: input.kind } },
    create: { userId, ...input, status: "PENDING" },
    update: { ...input, status: "PENDING", reviewedAt: null, reviewedByUserId: null },
  });
  await recordAuditLog({ actorUserId: userId, action: "HEALTH_PRO_PROFILE_REQUESTED", entityType: "HealthProfessionalProfile", entityId: row.id, metadata: { kind: input.kind } });
  return row.id;
}

export async function adminListProfessionalProfiles(status?: string) {
  const rows = await db.healthProfessionalProfile.findMany({
    where: status ? { status } : {},
    orderBy: { createdAt: "desc" },
    take: 200,
    include: { user: { select: { name: true, email: true } } },
  });
  return rows.map((r) => ({
    id: r.id,
    name: r.user.name,
    email: r.user.email,
    kind: r.kind,
    registry: `${r.registryType} ${r.registryNumber}${r.registryState ? `/${r.registryState}` : ""}`,
    specialty: r.specialty,
    status: r.status,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function adminReviewProfessionalProfile(admin: SessionUser, id: string, status: "APPROVED" | "SUSPENDED") {
  if (admin.role !== "ADMIN") throw new HttpError(403, "FORBIDDEN_ROLE", "Somente administradores.");
  const row = await db.healthProfessionalProfile.update({
    where: { id },
    data: { status, reviewedByUserId: admin.id, reviewedAt: new Date() },
  });
  await recordAuditLog({ actorUserId: admin.id, action: `HEALTH_PRO_PROFILE_${status}`, entityType: "HealthProfessionalProfile", entityId: id });
  return row.status;
}

// ─── Vínculos (lado do paciente e do profissional) ───────────────

function linkDTO(l: Prisma.HealthCareLinkGetPayload<{ include: { professional: { select: { name: true } } } }>) {
  return {
    id: l.id,
    role: l.role,
    roleLabel: LINK_ROLES[l.role as LinkRole] ?? l.role,
    professionalName: l.professional.name,
    status: l.status,
    categories: l.categories,
    allowedCategories: ROLE_CATEGORY_LIMITS[l.role as LinkRole] ?? [],
    message: l.message,
    createdAt: l.createdAt.toISOString(),
    acceptedAt: l.acceptedAt?.toISOString() ?? null,
  };
}
export type CareLinkDTO = ReturnType<typeof linkDTO>;

export async function listPatientLinks(studentId: string) {
  const rows = await db.healthCareLink.findMany({
    where: { studentId, status: { in: ["INVITED", "ACTIVE"] } },
    orderBy: { createdAt: "desc" },
    include: { professional: { select: { name: true } } },
  });
  return rows.map(linkDTO);
}

function sanitizeCategories(role: LinkRole, categories: string[]): ProCategory[] {
  const limit = new Set(ROLE_CATEGORY_LIMITS[role]);
  const out = Array.from(new Set(categories)).filter((c): c is ProCategory => limit.has(c as ProCategory));
  if (out.length !== new Set(categories).size) {
    throw new HttpError(400, "CATEGORY_NOT_ALLOWED", "Categoria não disponível para este perfil.");
  }
  return out;
}

async function consent(studentId: string, linkId: string, proUserId: string, action: string, categories: string[], actorUserId: string) {
  await db.healthConsentEvent.create({
    data: { studentId, grantId: linkId, granteeUserId: `USER:${proUserId}`, action, categories, actorUserId },
  });
}

/** Paciente convida um profissional (ou familiar) pelo e-mail da conta. É o próprio consentimento. */
export async function patientInvite(
  studentId: string,
  actorUserId: string,
  input: { email: string; role: LinkRole; categories: string[] },
) {
  const pro = await db.user.findUnique({ where: { email: input.email.trim().toLowerCase() }, select: { id: true } });
  // Mensagem genérica: não revela se o e-mail existe.
  const notFound = new HttpError(404, "PROFESSIONAL_NOT_FOUND", "Não encontramos um profissional habilitado com este e-mail.");
  if (!pro || pro.id === actorUserId) throw notFound;
  if (input.role !== "FAMILY") {
    const kinds = await getApprovedKinds(pro.id);
    if (!kinds.has(input.role)) throw notFound;
  }
  const categories = sanitizeCategories(input.role, input.categories);
  const link = await db.healthCareLink.upsert({
    where: { professionalUserId_studentId_role: { professionalUserId: pro.id, studentId, role: input.role } },
    create: { professionalUserId: pro.id, studentId, role: input.role, status: "ACTIVE", categories, invitedByUserId: actorUserId, acceptedAt: new Date() },
    update: { status: "ACTIVE", categories, acceptedAt: new Date(), revokedAt: null },
  });
  await consent(studentId, link.id, pro.id, "GRANTED", categories, actorUserId);
  return link.id;
}

/** Profissional aprovado convida um paciente (conta existente). Nada é liberado até o aceite. */
export async function proInvitePatient(viewer: SessionUser, input: { email: string; role: LinkRole; message: string | null }) {
  if (input.role === "FAMILY") throw new HttpError(400, "INVALID_ROLE", "Familiares são convidados pelo paciente.");
  const kinds = await getApprovedKinds(viewer.id);
  if (!kinds.has(input.role)) throw new HttpError(403, "PROFILE_NOT_APPROVED", "Seu registro profissional ainda não foi aprovado.");
  const user = await db.user.findUnique({ where: { email: input.email.trim().toLowerCase() }, include: { studentProfile: true } });
  // Resposta igual com ou sem conta: evita descobrir quem usa o app.
  if (!user?.studentProfile || user.id === viewer.id) return { ok: true };
  const existing = await db.healthCareLink.findUnique({
    where: { professionalUserId_studentId_role: { professionalUserId: viewer.id, studentId: user.studentProfile.id, role: input.role } },
  });
  if (existing?.status === "ACTIVE") return { ok: true };
  await db.healthCareLink.upsert({
    where: { professionalUserId_studentId_role: { professionalUserId: viewer.id, studentId: user.studentProfile.id, role: input.role } },
    create: { professionalUserId: viewer.id, studentId: user.studentProfile.id, role: input.role, status: "INVITED", categories: [], invitedByUserId: viewer.id, message: input.message },
    update: { status: "INVITED", categories: [], message: input.message, revokedAt: null, acceptedAt: null },
  });
  await notifyHealthEvent(user.studentProfile.id, "TEAM", {
    title: "Novo convite de acompanhamento",
    body: "Um profissional convidou você para acompanhamento. Revise em Minha saúde › Minha equipe.",
    linkUrl: "/app/saude/equipe",
  });
  return { ok: true };
}

export async function patientRespondLink(
  studentId: string,
  actorUserId: string,
  linkId: string,
  input: { action: "ACCEPT" | "DECLINE" | "UPDATE" | "REVOKE"; categories?: string[] },
) {
  const link = await db.healthCareLink.findFirst({ where: { id: linkId, studentId } });
  if (!link) throw new HttpError(404, "LINK_NOT_FOUND", "Vínculo não encontrado.");
  const role = link.role as LinkRole;
  if (input.action === "DECLINE" || input.action === "REVOKE") {
    await db.healthCareLink.update({
      where: { id: link.id },
      data: { status: input.action === "DECLINE" ? "DECLINED" : "REVOKED", categories: [], revokedAt: new Date() },
    });
    await consent(studentId, link.id, link.professionalUserId, "REVOKED", [], actorUserId);
    return;
  }
  if (input.action === "ACCEPT" && link.status !== "INVITED") throw new HttpError(409, "LINK_NOT_PENDING", "Convite já respondido.");
  if (input.action === "UPDATE" && link.status !== "ACTIVE") throw new HttpError(409, "LINK_NOT_ACTIVE", "Vínculo inativo.");
  const categories = sanitizeCategories(role, input.categories ?? []);
  await db.healthCareLink.update({
    where: { id: link.id },
    data: { status: "ACTIVE", categories, acceptedAt: link.acceptedAt ?? new Date() },
  });
  await consent(studentId, link.id, link.professionalUserId, input.action === "ACCEPT" ? "GRANTED" : "UPDATED", categories, actorUserId);
}

// ─── Painel profissional ─────────────────────────────────────────

async function patientBasics(studentIds: string[]) {
  const rows = await db.studentProfile.findMany({
    where: { id: { in: studentIds } },
    select: { id: true, timezone: true, user: { select: { name: true } } },
  });
  return new Map(rows.map((r) => [r.id, { name: r.user.name, timezone: normalizeTimezone(r.timezone) }]));
}

export async function proDashboard(viewer: SessionUser, opts: { q?: string } = {}) {
  const ids = await listViewerPatientIds(viewer);
  const basics = await patientBasics(ids);
  const since = new Date(Date.now() - 7 * 86_400_000);
  const sinceDate = formatLocalDate(since);
  const patients = [];
  const totals = { checkins: 0, symptoms: 0, exams: 0, activeTreatments: 0, withNewRecords: 0 };
  for (const id of ids) {
    const name = basics.get(id)?.name ?? "Paciente";
    if (opts.q && !name.toLowerCase().includes(opts.q.toLowerCase())) continue;
    const access = await resolveViewerAccess(viewer, id);
    const c = access.categories;
    const [checkins, symptoms, exams, treatments, apps] = await Promise.all([
      c.has("CHECKINS") ? db.healthDailyCheckIn.count({ where: { studentId: id, localDate: { gte: sinceDate } } }) : 0,
      c.has("SYMPTOMS") ? db.healthSymptomRecord.count({ where: { studentId: id, deletedAt: null, localDate: { gte: sinceDate }, symptomCode: { not: "NONE" } } }) : 0,
      c.has("EXAMS") ? db.healthExam.count({ where: { studentId: id, deletedAt: null, createdAt: { gte: since } } }) : 0,
      c.has("MEDICATION") ? db.medicationTreatment.count({ where: { studentId: id, active: true, pausedAt: null } }) : 0,
      c.has("MEDICATION") ? db.medicationApplication.count({ where: { studentId: id, deletedAt: null, createdAt: { gte: since } } }) : 0,
    ]);
    const newRecords = checkins + symptoms + exams + apps;
    totals.checkins += checkins;
    totals.symptoms += symptoms;
    totals.exams += exams;
    totals.activeTreatments += treatments;
    if (newRecords > 0) totals.withNewRecords += 1;
    patients.push({ id, name, roles: access.roles, categories: [...c], newRecords, checkins, symptoms, exams, activeTreatments: treatments });
  }
  const now = new Date();
  const [clinicAppts, healthAppts, pendingFeedback] = await Promise.all([
    db.clinicAppointment.findMany({
      where: { professionalUserId: viewer.id, startsAt: { gte: now }, status: { in: ["SCHEDULED", "CONFIRMED"] } },
      orderBy: { startsAt: "asc" },
      take: 10,
      select: { id: true, studentId: true, startsAt: true, appointmentType: true, status: true },
    }),
    db.healthAppointment.findMany({
      where: { createdByUserId: viewer.id, status: "SCHEDULED", localDate: { gte: formatLocalDate(now) } },
      orderBy: [{ localDate: "asc" }, { localTime: "asc" }],
      take: 10,
    }),
    db.healthProFeedbackReview.count({ where: { professionalUserId: viewer.id, taskTitle: { not: null }, taskDone: false } }),
  ]);
  return {
    totals: { patients: ids.length, activeFollowUp: patients.filter((p) => p.categories.length > 0).length, ...totals, openTasks: pendingFeedback },
    patients: patients.sort((a, b) => b.newRecords - a.newRecords || a.name.localeCompare(b.name)),
    upcoming: [
      ...clinicAppts.map((a) => ({ id: a.id, studentId: a.studentId, patient: basics.get(a.studentId)?.name ?? "Paciente", when: a.startsAt.toISOString(), title: a.appointmentType, source: "CLINIC" })),
      ...healthAppts.map((a) => ({ id: a.id, studentId: a.studentId, patient: basics.get(a.studentId)?.name ?? "Paciente", when: `${a.localDate}T${a.localTime ?? "00:00"}`, title: a.title, source: "PRO" })),
    ].sort((a, b) => a.when.localeCompare(b.when)),
  };
}

// ─── Visão 360 ───────────────────────────────────────────────────

const TAB_CATEGORY: Partial<Record<PatientTab, ProCategory>> = {
  treatments: "MEDICATION",
  applications: "MEDICATION",
  body: "WEIGHT",
  symptoms: "SYMPTOMS",
  checkins: "CHECKINS",
  nutrition: "NUTRITION",
  hydration: "HYDRATION",
  training: "TRAINING",
  running: "RUNNING",
  exams: "EXAMS",
  documents: "DOCUMENTS",
  reports: "REPORTS",
};

const JOURNEY_CATEGORY: Record<string, ProCategory | null> = {
  TREATMENT: "MEDICATION",
  APPLICATION: "MEDICATION",
  APPOINTMENT: null,
  BODY: "WEIGHT",
  CHECKIN: "CHECKINS",
  SYMPTOM: "SYMPTOMS",
  WORKOUT: "TRAINING",
  RUN: "RUNNING",
  MEAL: "NUTRITION",
};

export async function proPatientTab(viewer: SessionUser, studentId: string, tab: PatientTab, range?: { from: string; to: string }) {
  const required = TAB_CATEGORY[tab];
  const access = required ? await requireViewerCategory(viewer, studentId, required) : await requireAnyLink(viewer, studentId);
  const basics = (await patientBasics([studentId])).get(studentId)!;
  const today = formatLocalDate(new Date(), basics.timezone);
  const from = range?.from ?? addDaysToLocalDate(today, -29);
  const to = range?.to ?? today;
  await recordAuditLog({ actorUserId: viewer.id, action: "HEALTH_PATIENT_DATA_VIEWED", entityType: "StudentProfile", entityId: studentId, metadata: { tab } });
  const c = access.categories;
  switch (tab) {
    case "overview":
      return {
        patient: basics.name,
        roles: access.roles,
        categories: [...c],
        canPrescribe: access.canPrescribe,
        tabs: PATIENT_TABS.filter((t) => !TAB_CATEGORY[t] || c.has(TAB_CATEGORY[t]!) || (t === "body" && c.has("COMPOSITION"))),
      };
    case "treatments":
      return { items: await listTreatments(studentId), canPrescribe: access.canPrescribe };
    case "applications":
      return await listApplications(studentId, { from, to, take: 100 });
    case "body": {
      const evo = await getHealthEvolution(studentId, from, to);
      return { weight: c.has("WEIGHT") ? evo.weight : [], metrics: c.has("COMPOSITION") ? evo.metrics : [] };
    }
    case "symptoms":
      return await listSymptoms(studentId, from, to);
    case "checkins":
      return { items: await listCheckIns(studentId, from, to) };
    case "nutrition": {
      const [logs, difficulties] = await Promise.all([
        db.mealLog.findMany({ where: { studentId, localDate: { gte: from, lte: to } }, orderBy: { localDate: "desc" }, take: 200, select: { id: true, localDate: true, mealTitleSnapshot: true, status: true, isPartial: true } }),
        db.healthMealDifficulty.findMany({ where: { studentId, deletedAt: null, localDate: { gte: from, lte: to } }, orderBy: { localDate: "desc" } }),
      ]);
      return { logs, difficulties: difficulties.map((d) => ({ id: d.id, localDate: d.localDate, mealTitle: d.mealTitle, reasons: d.reasons, notes: d.notes })) };
    }
    case "hydration": {
      const rows = await db.hydrationLog.groupBy({ by: ["localDate"], where: { studentId, deletedAt: null, localDate: { gte: from, lte: to } }, _sum: { volumeMl: true } });
      const goal = await db.hydrationGoal.findUnique({ where: { studentId }, select: { dailyTargetMl: true } });
      return { days: rows.map((r) => ({ date: r.localDate, ml: r._sum.volumeMl ?? 0 })).sort((a, b) => a.date.localeCompare(b.date)), targetMl: goal?.dailyTargetMl ?? null };
    }
    case "training": {
      const sessions = await db.workoutSession.findMany({
        where: { studentId, status: { in: ["COMPLETED", "PARTIALLY_COMPLETED"] }, startedAt: { gte: new Date(`${from}T00:00:00Z`) } },
        orderBy: { startedAt: "desc" },
        take: 100,
        select: { id: true, startedAt: true, dayLabelSnapshot: true, status: true, durationSeconds: true, totalVolumeKg: true, feedback: { select: { perceivedEffort: true, difficultyRating: true, comment: true, painReported: true } } },
      });
      return { items: sessions.map((s) => ({ ...s, startedAt: s.startedAt.toISOString() })) };
    }
    case "running": {
      const runs = await db.runningSession.findMany({
        where: { studentId, status: "COMPLETED", localDate: { gte: from, lte: to } },
        orderBy: { localDate: "desc" },
        take: 100,
        select: { id: true, localDate: true, distanceKm: true, durationSeconds: true, movingDurationSeconds: true, rpe: true, feedbackComment: true, environment: true },
      });
      return {
        items: runs.map((r) => ({
          ...r,
          paceSecPerKm: r.distanceKm > 0 ? Math.round((r.movingDurationSeconds ?? r.durationSeconds) / r.distanceKm) : null,
        })),
      };
    }
    case "exams":
      return { items: await listExams(studentId) };
    case "documents":
      return await listDocuments(studentId);
    case "appointments": {
      const cal = await getCalendar(studentId, from, addDaysToLocalDate(to, 60));
      // Sem a categoria de tratamento, o profissional vê só consultas, não a agenda do medicamento.
      return { events: cal.events.filter((e) => e.type === "APPOINTMENT" || c.has("MEDICATION")) };
    }
    case "reports": {
      const cats = (["TREATMENT", "APPLICATIONS", "SYMPTOMS", "CHECKINS", "BODY", "TRAINING", "NUTRITION", "HYDRATION", "EXAMS"] as const).filter((rc) =>
        ({ TREATMENT: "MEDICATION", APPLICATIONS: "MEDICATION", SYMPTOMS: "SYMPTOMS", CHECKINS: "CHECKINS", BODY: "WEIGHT", TRAINING: "TRAINING", NUTRITION: "NUTRITION", HYDRATION: "HYDRATION", EXAMS: "EXAMS" } as const)[rc] &&
        c.has(({ TREATMENT: "MEDICATION", APPLICATIONS: "MEDICATION", SYMPTOMS: "SYMPTOMS", CHECKINS: "CHECKINS", BODY: "WEIGHT", TRAINING: "TRAINING", NUTRITION: "NUTRITION", HYDRATION: "HYDRATION", EXAMS: "EXAMS" } as const)[rc]),
      );
      return cats.length ? await buildReport(studentId, from, to, [...cats]) : { sections: [] };
    }
    case "history": {
      const j = await getJourney(studentId, from, to);
      const events = j.events.filter((e) => {
        const need = JOURNEY_CATEGORY[e.category];
        return need === null ? true : c.has(need);
      });
      // Anotações: só as do próprio autor, as endereçadas a ele ou as visíveis ao paciente. Nunca as privadas de outros.
      const notes = await db.professionalNote.findMany({
        where: {
          studentId,
          OR: [{ authorUserId: viewer.id }, { visibility: "SELECTED_PROFESSIONALS", recipientUserIds: { has: viewer.id } }, { visibility: "PATIENT" }],
        },
        orderBy: { createdAt: "desc" },
        take: 50,
        select: { id: true, title: true, body: true, category: true, visibility: true, createdAt: true, author: { select: { name: true } } },
      });
      return { events: events.map((e) => ({ ...e, href: null })), notes: notes.map((n) => ({ ...n, author: n.author.name, createdAt: n.createdAt.toISOString() })) };
    }
  }
}

export async function proAddNote(viewer: SessionUser, studentId: string, input: { title: string | null; body: string; visibility: "PRIVATE" | "PATIENT" }) {
  await requireAnyLink(viewer, studentId);
  const note = await db.professionalNote.create({
    data: { studentId, authorUserId: viewer.id, category: "CLINICAL", visibility: input.visibility, title: input.title, body: input.body.slice(0, 4000) },
  });
  return note.id;
}

// ─── Prescrição profissional ─────────────────────────────────────

export const proTreatmentInput = z.object({
  medicationName: z.string().trim().min(2).max(120),
  activeIngredient: z.string().trim().max(120).nullable(),
  presentation: z.string().trim().max(160).nullable(),
  manufacturer: z.string().trim().max(120).nullable(),
  concentrationMgPerMl: z.number().positive().max(10000).nullable(),
  startedOn: LOCAL_DATE,
  nextVisitDate: LOCAL_DATE.nullable(),
  notes: z.string().trim().max(1000).nullable(),
  prescription: prescriptionInput,
});

async function requirePrescriber(viewer: SessionUser, studentId: string) {
  const access = await requireViewerCategory(viewer, studentId, "MEDICATION");
  if (!access.canPrescribe) {
    throw new HttpError(403, "NOT_A_PRESCRIBER", "Somente médico com registro aprovado e vínculo autorizado pode registrar prescrições.");
  }
}

async function markValidated(treatmentId: string, viewer: SessionUser) {
  const last = await db.healthPrescriptionVersion.findFirst({ where: { treatmentId }, orderBy: { version: "desc" } });
  if (last) {
    await db.healthPrescriptionVersion.update({
      where: { id: last.id },
      data: { source: "PROFESSIONAL_VALIDATED", createdByUserId: viewer.id, prescriberName: last.prescriberName ?? viewer.name },
    });
  }
}

/** Médico registra tratamento: nova linha, versão 1 "validada por profissional", autor identificado. */
export async function proCreateTreatment(viewer: SessionUser, studentId: string, input: z.infer<typeof proTreatmentInput>) {
  await requirePrescriber(viewer, studentId);
  const detail = await createTreatment(studentId, viewer.id, {
    ...input,
    hasPrescription: true,
    prescription: { ...input.prescription, prescriberName: input.prescription.prescriberName ?? viewer.name },
  });
  await markValidated(detail.id, viewer);
  await recordAuditLog({ actorUserId: viewer.id, action: "HEALTH_PRESCRIPTION_CREATED", entityType: "MedicationTreatment", entityId: detail.id });
  return detail.id;
}

/** Nova versão da prescrição: nunca sobrescreve a anterior. */
export async function proAddPrescriptionVersion(viewer: SessionUser, studentId: string, treatmentId: string, p: z.infer<typeof prescriptionInput>) {
  await requirePrescriber(viewer, studentId);
  await addPrescriptionVersion(studentId, viewer.id, treatmentId, { ...p, prescriberName: p.prescriberName ?? viewer.name });
  await markValidated(treatmentId, viewer);
  await recordAuditLog({ actorUserId: viewer.id, action: "HEALTH_PRESCRIPTION_VERSIONED", entityType: "MedicationTreatment", entityId: treatmentId });
}

// ─── Acompanhamento mensal (comparação de períodos) ──────────────

function avg(values: Array<number | null>): number | null {
  const v = values.filter((x): x is number => x !== null);
  return v.length ? Number((v.reduce((s, x) => s + x, 0) / v.length).toFixed(2)) : null;
}

async function periodSummary(studentId: string, c: Set<ProCategory>, from: string, to: string) {
  const evo = await getHealthEvolution(studentId, from, to);
  const [checkins, symptoms, apps, cal, runs, exams] = await Promise.all([
    c.has("CHECKINS") ? listCheckIns(studentId, from, to) : Promise.resolve([]),
    c.has("SYMPTOMS") ? listSymptoms(studentId, from, to) : Promise.resolve({ items: [], showSafetyNotice: false }),
    c.has("MEDICATION") ? db.medicationApplication.count({ where: { studentId, deletedAt: null, localDate: { gte: from, lte: to } } }) : Promise.resolve(null),
    c.has("MEDICATION") ? getCalendar(studentId, from, to) : Promise.resolve(null),
    c.has("RUNNING") ? db.runningSession.findMany({ where: { studentId, status: "COMPLETED", localDate: { gte: from, lte: to } }, select: { distanceKm: true, durationSeconds: true, movingDurationSeconds: true, physiologicalJson: true } }) : Promise.resolve([]),
    c.has("EXAMS") ? db.healthExam.count({ where: { studentId, deletedAt: null, performedOn: { gte: from, lte: to } } }) : Promise.resolve(null),
  ]);
  const dist = runs.reduce((s, r) => s + r.distanceKm, 0);
  const time = runs.reduce((s, r) => s + (r.movingDurationSeconds ?? r.durationSeconds), 0);
  const deviceCalories = runs
    .map((r) => (r.physiologicalJson as { caloriesKcal?: number } | null)?.caloriesKcal)
    .filter((v): v is number => typeof v === "number");
  return {
    from,
    to,
    weight: c.has("WEIGHT") ? evo.weightSummary : null,
    composition: c.has("COMPOSITION") ? evo.metrics.map((m) => ({ label: m.label, unit: m.unit, last: m.points[m.points.length - 1] ?? null })) : null,
    workouts: c.has("TRAINING") ? evo.complementary.workouts : null,
    runs: c.has("RUNNING") ? runs.length : null,
    distanceKm: c.has("RUNNING") ? Number(dist.toFixed(2)) : null,
    avgPaceSecPerKm: c.has("RUNNING") && dist > 0 ? Math.round(time / dist) : null,
    deviceCaloriesKcal: c.has("RUNNING") && deviceCalories.length ? Math.round(deviceCalories.reduce((s, x) => s + x, 0)) : null,
    mealLogs: c.has("NUTRITION") ? evo.complementary.mealLogs : null,
    hydrationAvgMl: c.has("HYDRATION") ? evo.complementary.hydrationAvgMl : null,
    applications: apps,
    unconfirmedApplications: cal ? cal.events.filter((e) => e.type === "APPLICATION_UNCONFIRMED").length : null,
    symptoms: c.has("SYMPTOMS") ? symptoms.items.filter((s) => s.symptomCode !== "NONE").length : null,
    sleepAvg: c.has("CHECKINS") ? avg(checkins.map((x) => x.sleep)) : null,
    energyAvg: c.has("CHECKINS") ? avg(checkins.map((x) => x.energy)) : null,
    wellbeingAvg: c.has("CHECKINS") ? avg(checkins.map((x) => x.wellbeing)) : null,
    appetiteAvg: c.has("CHECKINS") ? avg(checkins.map((x) => x.appetite)) : null,
    satietyAvg: c.has("CHECKINS") ? avg(checkins.map((x) => x.satiety)) : null,
    checkinDays: c.has("CHECKINS") ? checkins.length : null,
    exams,
  };
}

export async function proMonthly(viewer: SessionUser, studentId: string, a: { from: string; to: string }, b?: { from: string; to: string }) {
  const access = await requireAnyLink(viewer, studentId);
  await recordAuditLog({ actorUserId: viewer.id, action: "HEALTH_PATIENT_DATA_VIEWED", entityType: "StudentProfile", entityId: studentId, metadata: { tab: "monthly" } });
  return {
    current: await periodSummary(studentId, access.categories, a.from, a.to),
    previous: b ? await periodSummary(studentId, access.categories, b.from, b.to) : null,
    note: "Comparação descritiva dos registros. Não estabelece causa nem classificação de risco.",
  };
}

// ─── Central de feedback ─────────────────────────────────────────

export interface FeedbackItem {
  sourceType: string;
  sourceId: string;
  studentId: string;
  patient: string;
  category: ProCategory;
  date: string;
  title: string;
  detail: string | null;
  review: { status: string; note: string | null; reply: string | null; taskTitle: string | null; taskDueDate: string | null; taskDone: boolean } | null;
}

export async function proFeedback(viewer: SessionUser, opts: { from: string; to: string; category?: ProCategory; pendingOnly?: boolean }) {
  const ids = await listViewerPatientIds(viewer);
  const basics = await patientBasics(ids);
  const items: FeedbackItem[] = [];
  const want = (cat: ProCategory) => !opts.category || opts.category === cat;
  const fromInstant = new Date(`${opts.from}T00:00:00Z`);
  for (const id of ids) {
    const access = await resolveViewerAccess(viewer, id);
    const c = access.categories;
    const patient = basics.get(id)?.name ?? "Paciente";
    if (c.has("TRAINING") && want("TRAINING")) {
      const fb = await db.workoutFeedback.findMany({ where: { studentId: id, createdAt: { gte: fromInstant } }, include: { session: { select: { dayLabelSnapshot: true } } }, take: 100 });
      for (const f of fb)
        items.push({ sourceType: "WORKOUT_FEEDBACK", sourceId: f.id, studentId: id, patient, category: "TRAINING", date: f.createdAt.toISOString().slice(0, 10), title: `Treino: ${f.session.dayLabelSnapshot ?? "sessão"} · esforço ${f.perceivedEffort}/10`, detail: [f.difficultyRating, f.painReported ? "relatou dor" : null, f.comment].filter(Boolean).join(" · ") || null, review: null });
    }
    if (c.has("RUNNING") && want("RUNNING")) {
      const runs = await db.runningSession.findMany({ where: { studentId: id, status: "COMPLETED", localDate: { gte: opts.from, lte: opts.to }, OR: [{ rpe: { not: null } }, { feedbackComment: { not: null } }] }, take: 100 });
      for (const r of runs)
        items.push({ sourceType: "RUN", sourceId: r.id, studentId: id, patient, category: "RUNNING", date: r.localDate, title: `Corrida ${r.distanceKm.toLocaleString("pt-BR", { maximumFractionDigits: 2 })} km${r.rpe ? ` · esforço ${r.rpe}/10` : ""}`, detail: r.feedbackComment, review: null });
    }
    if (c.has("NUTRITION") && want("NUTRITION")) {
      const ds = await db.healthMealDifficulty.findMany({ where: { studentId: id, deletedAt: null, localDate: { gte: opts.from, lte: opts.to } } });
      for (const d of ds) items.push({ sourceType: "MEAL_DIFFICULTY", sourceId: d.id, studentId: id, patient, category: "NUTRITION", date: d.localDate, title: `Dificuldade: ${d.mealTitle}`, detail: [d.reasons.join(", "), d.notes].filter(Boolean).join(" · "), review: null });
    }
    if (c.has("CHECKINS") && want("CHECKINS")) {
      const cs = await db.healthDailyCheckIn.findMany({ where: { studentId: id, localDate: { gte: opts.from, lte: opts.to } } });
      for (const x of cs)
        items.push({ sourceType: "CHECKIN", sourceId: x.id, studentId: id, patient, category: "CHECKINS", date: x.localDate, title: `Check-in · bem-estar ${x.wellbeing ?? "-"}/5 · energia ${x.energy ?? "-"}/5`, detail: x.notes, review: null });
    }
    if (c.has("SYMPTOMS") && want("SYMPTOMS")) {
      const ss = await db.healthSymptomRecord.findMany({ where: { studentId: id, deletedAt: null, localDate: { gte: opts.from, lte: opts.to }, symptomCode: { not: "NONE" } } });
      for (const s of ss)
        items.push({ sourceType: "SYMPTOM", sourceId: s.id, studentId: id, patient, category: "SYMPTOMS", date: s.localDate, title: `Sintoma: ${s.customLabel ?? SYMPTOM_CATALOG[s.symptomCode as SymptomCode] ?? s.symptomCode} (${s.intensity === "SEVERE" ? "intensa" : s.intensity === "MODERATE" ? "moderada" : "leve"})`, detail: s.notes, review: null });
    }
    if (c.has("MEDICATION") && want("MEDICATION")) {
      const apps = await db.medicationApplication.findMany({ where: { studentId: id, deletedAt: null, localDate: { gte: opts.from, lte: opts.to }, OR: [{ notes: { not: null } }, { divergenceNote: { not: null } }] } });
      for (const a of apps) items.push({ sourceType: "APPLICATION", sourceId: a.id, studentId: id, patient, category: "MEDICATION", date: a.localDate, title: "Observação em aplicação", detail: [a.notes, a.divergenceNote].filter(Boolean).join(" · "), review: null });
    }
  }
  const reviews = await db.healthProFeedbackReview.findMany({ where: { professionalUserId: viewer.id } });
  const byKey = new Map(reviews.map((r) => [`${r.sourceType}:${r.sourceId}`, r]));
  for (const it of items) {
    const r = byKey.get(`${it.sourceType}:${it.sourceId}`);
    it.review = r ? { status: r.status, note: r.note, reply: r.reply, taskTitle: r.taskTitle, taskDueDate: r.taskDueDate, taskDone: r.taskDone } : null;
  }
  const filtered = items
    .filter((i) => i.date >= opts.from && i.date <= opts.to)
    .filter((i) => !opts.pendingOnly || !i.review || (i.review.taskTitle && !i.review.taskDone));
  return { items: filtered.sort((a, b) => b.date.localeCompare(a.date)), disclaimer: "Central de acompanhamento. Não é serviço de emergência nem monitoramento em tempo real." };
}

const SOURCE_CATEGORY: Record<string, ProCategory> = {
  WORKOUT_FEEDBACK: "TRAINING",
  RUN: "RUNNING",
  MEAL_DIFFICULTY: "NUTRITION",
  CHECKIN: "CHECKINS",
  SYMPTOM: "SYMPTOMS",
  APPLICATION: "MEDICATION",
};

async function sourceStudent(sourceType: string, sourceId: string): Promise<string | null> {
  switch (sourceType) {
    case "WORKOUT_FEEDBACK":
      return (await db.workoutFeedback.findUnique({ where: { id: sourceId }, select: { studentId: true } }))?.studentId ?? null;
    case "RUN":
      return (await db.runningSession.findUnique({ where: { id: sourceId }, select: { studentId: true } }))?.studentId ?? null;
    case "MEAL_DIFFICULTY":
      return (await db.healthMealDifficulty.findUnique({ where: { id: sourceId }, select: { studentId: true } }))?.studentId ?? null;
    case "CHECKIN":
      return (await db.healthDailyCheckIn.findUnique({ where: { id: sourceId }, select: { studentId: true } }))?.studentId ?? null;
    case "SYMPTOM":
      return (await db.healthSymptomRecord.findUnique({ where: { id: sourceId }, select: { studentId: true } }))?.studentId ?? null;
    case "APPLICATION":
      return (await db.medicationApplication.findUnique({ where: { id: sourceId }, select: { studentId: true } }))?.studentId ?? null;
    default:
      return null;
  }
}

export const reviewInput = z.object({
  sourceType: z.enum(Object.keys(SOURCE_CATEGORY) as [string, ...string[]]),
  sourceId: z.string().min(1),
  status: z.enum(["SEEN", "DONE"]).optional(),
  note: z.string().trim().max(2000).nullable().optional(),
  reply: z.string().trim().max(2000).nullable().optional(),
  taskTitle: z.string().trim().max(160).nullable().optional(),
  taskDueDate: LOCAL_DATE.nullable().optional(),
  taskDone: z.boolean().optional(),
});

export async function proReviewFeedback(viewer: SessionUser, input: z.infer<typeof reviewInput>) {
  const studentId = await sourceStudent(input.sourceType, input.sourceId);
  if (!studentId) throw new HttpError(404, "SOURCE_NOT_FOUND", "Registro não encontrado.");
  await requireViewerCategory(viewer, studentId, SOURCE_CATEGORY[input.sourceType]);
  const data = {
    ...(input.status ? { status: input.status } : {}),
    ...(input.note !== undefined ? { note: input.note } : {}),
    ...(input.reply !== undefined ? { reply: input.reply, repliedAt: input.reply ? new Date() : null } : {}),
    ...(input.taskTitle !== undefined ? { taskTitle: input.taskTitle } : {}),
    ...(input.taskDueDate !== undefined ? { taskDueDate: input.taskDueDate } : {}),
    ...(input.taskDone !== undefined ? { taskDone: input.taskDone } : {}),
  };
  await db.healthProFeedbackReview.upsert({
    where: { professionalUserId_sourceType_sourceId: { professionalUserId: viewer.id, sourceType: input.sourceType, sourceId: input.sourceId } },
    create: { professionalUserId: viewer.id, studentId, sourceType: input.sourceType, sourceId: input.sourceId, ...data },
    update: data,
  });
  if (input.reply) {
    await notifyHealthEvent(studentId, "TEAM", { title: "Retorno da sua equipe", body: "Um profissional respondeu um registro seu. Veja em Minha saúde.", linkUrl: "/app/saude/retornos" });
  }
}

/** Paciente vê as respostas que os profissionais deixaram (nunca as notas internas). */
export async function patientReplies(studentId: string) {
  const rows = await db.healthProFeedbackReview.findMany({
    where: { studentId, reply: { not: null } },
    orderBy: { repliedAt: "desc" },
    take: 50,
  });
  const pros = await db.user.findMany({ where: { id: { in: rows.map((r) => r.professionalUserId) } }, select: { id: true, name: true } });
  const nameOf = new Map(pros.map((p) => [p.id, p.name]));
  return rows.map((r) => ({ id: r.id, professional: nameOf.get(r.professionalUserId) ?? "Profissional", sourceType: r.sourceType, reply: r.reply!, repliedAt: r.repliedAt?.toISOString() ?? null }));
}

// ─── Programas de acompanhamento ─────────────────────────────────

export const programInput = z.object({
  studentId: z.string().min(1).nullable(),
  organizationId: z.string().min(1).nullable(),
  kind: z.enum(Object.keys(PROGRAM_KINDS) as [ProgramKind, ...ProgramKind[]]),
  name: z.string().trim().min(3).max(120),
  description: z.string().trim().max(2000).nullable(),
  durationDays: z.number().int().min(7).max(730),
  startDate: LOCAL_DATE.nullable(),
  isTemplate: z.boolean(),
  goals: z.array(z.object({ label: z.string().trim().min(2).max(120), target: z.string().trim().max(60).nullable() })).max(20),
  plannedAppointments: z.number().int().min(0).max(100).nullable(),
  plannedCheckinsPerWeek: z.number().int().min(0).max(7).nullable(),
});

async function assertOrgManager(userId: string, organizationId: string) {
  const m = await db.organizationMember.findUnique({ where: { organizationId_userId: { organizationId, userId } } });
  if (!m || !["OWNER", "MANAGER"].includes(m.role)) throw new HttpError(403, "ORG_FORBIDDEN", "Sem permissão nesta organização.");
}

export async function saveProgram(viewer: SessionUser, input: z.infer<typeof programInput>, programId?: string) {
  if (input.organizationId) await assertOrgManager(viewer.id, input.organizationId);
  if (input.studentId) await requireAnyLink(viewer, input.studentId);
  if (!input.studentId && !input.isTemplate) throw new HttpError(400, "PROGRAM_TARGET", "Escolha um paciente ou marque como modelo.");
  if (programId) {
    const own = await db.healthCareProgram.findFirst({ where: { id: programId, ownerUserId: viewer.id } });
    if (!own) throw new HttpError(404, "PROGRAM_NOT_FOUND", "Programa não encontrado.");
  }
  const data = {
    studentId: input.studentId,
    organizationId: input.organizationId,
    kind: input.kind,
    name: input.name,
    description: input.description,
    durationDays: input.durationDays,
    startDate: input.startDate,
    isTemplate: input.isTemplate,
    goalsJson: input.goals as Prisma.InputJsonValue,
    plannedAppointments: input.plannedAppointments,
    plannedCheckinsPerWeek: input.plannedCheckinsPerWeek,
    status: input.studentId ? "ACTIVE" : "DRAFT",
    responsibleUserIds: [viewer.id],
  };
  const row = programId
    ? await db.healthCareProgram.update({ where: { id: programId }, data })
    : await db.healthCareProgram.create({ data: { ...data, ownerUserId: viewer.id } });
  return row.id;
}

export async function listProPrograms(viewer: SessionUser) {
  const rows = await db.healthCareProgram.findMany({
    where: { OR: [{ ownerUserId: viewer.id }, { responsibleUserIds: { has: viewer.id } }] },
    orderBy: { updatedAt: "desc" },
    take: 100,
  });
  return rows.map(programDTO);
}

function programDTO(p: Prisma.HealthCareProgramGetPayload<object>) {
  return {
    id: p.id,
    studentId: p.studentId,
    kind: p.kind,
    kindLabel: PROGRAM_KINDS[p.kind as ProgramKind] ?? p.kind,
    name: p.name,
    description: p.description,
    durationDays: p.durationDays,
    startDate: p.startDate,
    endDate: p.startDate ? addDaysToLocalDate(p.startDate, p.durationDays - 1) : null,
    status: p.status,
    isTemplate: p.isTemplate,
    goals: (p.goalsJson as Array<{ label: string; target: string | null }>) ?? [],
    plannedAppointments: p.plannedAppointments,
    plannedCheckinsPerWeek: p.plannedCheckinsPerWeek,
    ownedByPatient: false,
  };
}
export type ProgramDTO = ReturnType<typeof programDTO>;

export async function listPatientPrograms(studentId: string, userId: string) {
  const rows = await db.healthCareProgram.findMany({ where: { studentId, isTemplate: false }, orderBy: { createdAt: "desc" } });
  return rows.map((r) => ({ ...programDTO(r), ownedByPatient: r.ownerUserId === userId }));
}

/** O próprio usuário pode criar um programa pessoal (ex.: manutenção de hábitos). */
export async function patientCreateProgram(studentId: string, userId: string, input: Omit<z.infer<typeof programInput>, "studentId" | "organizationId" | "isTemplate">) {
  const row = await db.healthCareProgram.create({
    data: {
      studentId,
      ownerUserId: userId,
      kind: input.kind,
      name: input.name,
      description: input.description,
      durationDays: input.durationDays,
      startDate: input.startDate,
      goalsJson: input.goals as Prisma.InputJsonValue,
      plannedAppointments: input.plannedAppointments,
      plannedCheckinsPerWeek: input.plannedCheckinsPerWeek,
      status: "ACTIVE",
    },
  });
  return row.id;
}

// ─── Agenda profissional ─────────────────────────────────────────

export const proAppointmentInput = z.object({
  kind: z.enum(["MEDICAL", "NUTRITION", "ASSESSMENT", "EXAM", "CUSTOM"]),
  title: z.string().trim().min(2).max(120),
  localDate: LOCAL_DATE,
  localTime: LOCAL_TIME.nullable(),
  location: z.string().trim().max(160).nullable(),
  notes: z.string().trim().max(1000).nullable(),
});

/** Profissional vinculado agenda um compromisso que aparece no calendário do paciente. */
export async function proCreateAppointment(viewer: SessionUser, studentId: string, input: z.infer<typeof proAppointmentInput>) {
  await requireAnyLink(viewer, studentId);
  const a = await db.healthAppointment.create({
    data: { studentId, ...input, professionalName: viewer.name, createdByUserId: viewer.id },
  });
  await db.healthRecordRevision.create({
    data: { studentId, actorUserId: viewer.id, entityType: "APPOINTMENT", entityId: a.id, action: "CREATE", afterJson: JSON.parse(JSON.stringify(a)) },
  });
  await notifyHealthEvent(studentId, "TEAM", { title: "Novo compromisso de saúde", body: "Um profissional agendou um compromisso. Confira no calendário.", linkUrl: "/app/saude/calendario" });
  return a.id;
}

export async function proUpdateAppointment(
  viewer: SessionUser,
  appointmentId: string,
  patch: { status?: "SCHEDULED" | "DONE" | "CANCELED"; localDate?: string; localTime?: string | null },
) {
  const a = await db.healthAppointment.findFirst({ where: { id: appointmentId, createdByUserId: viewer.id } });
  if (!a) throw new HttpError(404, "APPOINTMENT_NOT_FOUND", "Compromisso não encontrado.");
  await requireAnyLink(viewer, a.studentId);
  const after = await db.healthAppointment.update({
    where: { id: appointmentId },
    data: { ...patch, ...(patch.localDate || patch.localTime !== undefined ? { confirmedAt: null } : {}) },
  });
  await db.healthRecordRevision.create({
    data: { studentId: a.studentId, actorUserId: viewer.id, entityType: "APPOINTMENT", entityId: a.id, action: "UPDATE", beforeJson: JSON.parse(JSON.stringify(a)), afterJson: JSON.parse(JSON.stringify(after)) },
  });
}

/** Paciente confirma presença. */
export async function patientConfirmAppointment(studentId: string, appointmentId: string) {
  const a = await db.healthAppointment.findFirst({ where: { id: appointmentId, studentId } });
  if (!a) throw new HttpError(404, "APPOINTMENT_NOT_FOUND", "Compromisso não encontrado.");
  await db.healthAppointment.update({ where: { id: appointmentId }, data: { confirmedAt: new Date() } });
}

export { PRO_CATEGORY_KEYS };
