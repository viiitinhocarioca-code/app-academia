import { Prisma } from "@/generated/prisma/client";
import { recordAuditLog } from "@/lib/audit";
import { db } from "@/lib/db";
import { createNotification } from "@/modules/notifications/service";
import { assertOrgMemberAccess } from "@/modules/organizations/service";
import { HttpError } from "@/modules/tenant/guard";
import { assertNoNutritionConflict } from "./schedule";
import { assertOrganizationCapacity } from "@/modules/organizations/capacity";

export type ClinicalCategory =
  | "TRAINING"
  | "RUNNING"
  | "ASSESSMENTS"
  | "NUTRITION"
  | "HYDRATION"
  | "CHECKINS";

export type NoteVisibility =
  | "PRIVATE"
  | "SELECTED_PROFESSIONALS"
  | "PATIENT"
  | "ADMINISTRATIVE";

/**
 * RBAC estrito de clínica multidisciplinar:
 * - RECEPTIONIST NUNCA acessa prontuários, anamneses, planos alimentares, fotos ou notas privadas.
 * - MANAGER/OWNER veem apenas indicadores agregados (salvo se também possuírem vínculo clínico/share grant).
 */
export async function assertClinicClinicalAccess(
  actorUserId: string,
  orgId: string,
  options?: { allowReceptionist?: boolean },
) {
  const member = await assertOrgMemberAccess(actorUserId, orgId, false);
  if (member.role === "STAFF") throw new HttpError(403,"STAFF_FORBIDDEN","Perfil sem acesso à clínica.");
  if (member.role === "RECEPTIONIST" && !options?.allowReceptionist) {
    throw new HttpError(
      403,
      "RECEPTIONIST_CLINICAL_FORBIDDEN",
      "O perfil de recepção não possui acesso a prontuários, anamneses, planos alimentares ou dados clínicos.",
    );
  }
  return member;
}

export async function updateClinicInstitutionalProfile(
  actorUserId: string,
  orgId: string,
  input: {
    clinicType?: string;
    businessDocument?: string | null;
    openingHoursJson?: Record<string, unknown> | null;
    servicesOffered?: string[];
  },
) {
  await assertOrgMemberAccess(actorUserId, orgId, true);
  return db.organization.update({
    where: { id: orgId },
    data: {
      ...(input.clinicType ? { clinicType: input.clinicType } : {}),
      ...(input.businessDocument !== undefined
        ? { businessDocument: input.businessDocument?.trim().slice(0, 40) || null }
        : {}),
      ...(input.openingHoursJson !== undefined
        ? { openingHoursJson: (input.openingHoursJson ?? undefined) as Prisma.InputJsonValue | undefined }
        : {}),
      ...(input.servicesOffered !== undefined
        ? { servicesOffered: input.servicesOffered.map((s) => s.trim().slice(0, 60)).filter(Boolean) }
        : {}),
    },
  });
}

// ─── Cadastro Único de Pacientes na Clínica ────────────────────────

export async function registerClinicPatient(
  actorUserId: string,
  orgId: string,
  input: { studentId: string; tags?: string[] },
) {
  // Recepção PODE cadastrar pacientes na clínica (atividade administrativa)
  await assertClinicClinicalAccess(actorUserId, orgId, { allowReceptionist: true });
  const student = await db.studentProfile.findUnique({ where: { id: input.studentId } });
  if (!student) {
    throw new HttpError(404, "PATIENT_NOT_FOUND", "Paciente/aluno não encontrado.");
  }
  const row = await db.$transaction(async tx => {
    await assertOrganizationCapacity(tx,orgId,{resource:"patients",studentId:input.studentId});
    return tx.organizationPatient.upsert({
      where: { organizationId_studentId: { organizationId: orgId, studentId: input.studentId } },
      update: { status: "ACTIVE", ...(input.tags ? { tags: input.tags } : {}) },
      create: {
        organizationId: orgId,
        studentId: input.studentId,
        status: "ACTIVE",
        tags: input.tags ?? [],
      },
      include: { student: { select: { id:true, user: { select: { id: true, name: true, email: true } } } } },
    });
  });
  await recordAuditLog({
    actorUserId,
    action: "CLINIC_PATIENT_REGISTERED",
    entityType: "OrganizationPatient",
    entityId: row.id,
    metadata: { organizationId: orgId, studentId: input.studentId },
  });
  return {id:row.id, status:row.status, student:row.student};
}

export async function listClinicPatients(actorUserId: string, orgId: string) {
  const member = await assertClinicClinicalAccess(actorUserId, orgId, { allowReceptionist: true });
  const rows = await db.organizationPatient.findMany({
    where: { organizationId: orgId },
    include: {
      student: {
        select: {
          id: true,
          
          user: { select: { id: true, name: true, email: true } },
        },
      },
    },
    orderBy: { registeredAt: "desc" },
  });
  return {
    myRole: member.role,
    patients: rows.map(({id,status,student})=>({id,status,student})),
  };
}

// ─── Permissões de Compartilhamento Seletivo ───────────────────────

export async function grantCrossProfessionalShare(
  actorUserId: string,
  orgId: string,
  input: {
    studentId: string;
    granteeUserId: string;
    categories: ClinicalCategory[];
    purpose: string;
    expiresAt?: string | null;
  },
) {
  const student = await db.studentProfile.findUnique({ where: { id: input.studentId } });
  if (!student) throw new HttpError(404, "PATIENT_NOT_FOUND", "Paciente não encontrado.");

  const isPatient = student.userId === actorUserId;
  if (input.granteeUserId === actorUserId) {
    throw new HttpError(
      403,
      "SHARE_ESCALATION_FORBIDDEN",
      "Não é permitido conceder acesso a si mesmo.",
    );
  }
  // C-01: paciente deve estar cadastrado nesta organização
  const orgPatient = await db.organizationPatient.findUnique({
    where: { organizationId_studentId: { organizationId: orgId, studentId: input.studentId } },
    select: { id: true, status:true },
  });
  if (!orgPatient || orgPatient.status !== "ACTIVE") {
    throw new HttpError(404, "CLINIC_PATIENT_NOT_FOUND", "Paciente não cadastrado nesta clínica.");
  }
  // C-01: destinatário deve pertencer à mesma organização
  const granteeMember = await db.organizationMember.findUnique({
    where: { organizationId_userId: { organizationId: orgId, userId: input.granteeUserId } },
    select: { id: true, role: true },
  });
  if (!input.purpose.trim() || (input.expiresAt && !(Date.parse(input.expiresAt)>Date.now())))
    throw new HttpError(400,"INVALID_GRANT","Informe a finalidade e uma validade futura.");
  if (!granteeMember || !(await approvedRecipient(orgId,input.granteeUserId))) {
    throw new HttpError(403, "INVALID_GRANTEE", "Destinatário deve ser um profissional desta clínica.");
  }
  if (!isPatient) {
    const member = await assertClinicClinicalAccess(actorUserId, orgId);
    if (member.role !== "TRAINER" && member.role !== "NUTRITIONIST") {
      throw new HttpError(
        403,
        "SHARE_GRANT_FORBIDDEN",
        "Apenas o paciente ou um profissional clínico vinculado pode conceder compartilhamento.",
      );
    }
    // Profissional só pode compartilhar categorias às quais ele próprio já tem acesso legítimo
    const ownAllowed = await getAllowedCategoriesForProfessional(actorUserId, orgId, input.studentId, false);
    const unauthorizedCats = input.categories.filter((c) => !ownAllowed.has(c));
    if (unauthorizedCats.length > 0) {
      throw new HttpError(
        403,
        "SHARE_ESCALATION_FORBIDDEN",
        "Você não pode compartilhar categorias de dados às quais não possui acesso.",
      );
    }
  }

  const grant = await db.crossProfessionalShareGrant.create({
    data: {
      organizationId: orgId,
      studentId: input.studentId,
      grantedByUserId: actorUserId,
      granteeUserId: input.granteeUserId,
      categories: Array.from(new Set(input.categories)),
      purpose: input.purpose.trim().slice(0, 300),
      expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
    },
  });
  await recordAuditLog({
    actorUserId,
    action: "CLINIC_SHARE_GRANTED",
    entityType: "CrossProfessionalShareGrant",
    entityId: grant.id,
    metadata: {
      organizationId: orgId,
      studentId: input.studentId,
      granteeUserId: input.granteeUserId,
      categories: grant.categories,
    },
  });
  return grant;
}

export async function revokeCrossProfessionalShare(actorUserId: string, grantId: string) {
  const grant = await db.crossProfessionalShareGrant.findUnique({ where: { id: grantId } });
  if (!grant) throw new HttpError(404, "GRANT_NOT_FOUND", "Autorização não encontrada.");
  const student = await db.studentProfile.findUnique({ where: { id: grant.studentId } });
  if (grant.grantedByUserId !== actorUserId && student?.userId !== actorUserId) {
    throw new HttpError(403, "FORBIDDEN_REVOKE", "Apenas quem concedeu ou o paciente pode revogar.");
  }
  const updated = await db.crossProfessionalShareGrant.update({
    where: { id: grantId },
    data: { revokedAt: new Date() },
  });
  await recordAuditLog({
    actorUserId,
    action: "CLINIC_SHARE_REVOKED",
    entityType: "CrossProfessionalShareGrant",
    entityId: grant.id,
  });
  return updated;
}

async function approvedRecipient(organizationId:string,userId:string){
  return db.organizationMember.findFirst({
    where:{organizationId,userId,user:{isActive:true},OR:[
      {role:"TRAINER",user:{trainerProfile:{approvalStatus:"APPROVED"}}},
      {role:"NUTRITIONIST",user:{nutritionistProfile:{approvalStatus:"APPROVED"}}}
    ]},select:{id:true}
  });
}

async function getAllowedCategoriesForProfessional(
  actorUserId: string,
  orgId: string,
  studentId: string,
  includeGrants=true,
): Promise<Set<ClinicalCategory>> {
  const member = await assertClinicClinicalAccess(actorUserId, orgId);
  const allowed = new Set<ClinicalCategory>();
  const now = new Date();

  const [trainer, nutri, grants] = await Promise.all([
    db.trainerProfile.findUnique({ where: { userId: actorUserId } }),
    db.nutritionistProfile.findUnique({ where: { userId: actorUserId } }),
    db.crossProfessionalShareGrant.findMany({
      where: {
        organizationId: orgId,
        studentId,
        granteeUserId: actorUserId,
        revokedAt: null,
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
    }),
  ]);

  if (trainer?.approvalStatus==="APPROVED" && ["OWNER","TRAINER","MANAGER"].includes(member.role)) {
    const link = await db.trainerStudent.findUnique({
      where: { trainerId_studentId: { trainerId: trainer.id, studentId } },
    });
    if (link?.status === "ACTIVE" && !link.endedAt) {
      allowed.add("TRAINING");
      allowed.add("RUNNING");
      allowed.add("ASSESSMENTS");
      allowed.add("CHECKINS");
    }
  }
  if (nutri?.approvalStatus==="APPROVED" && ["OWNER","NUTRITIONIST","MANAGER"].includes(member.role)) {
    const link = await db.nutritionistPatient.findUnique({
      where: { nutritionistId_studentId: { nutritionistId: nutri.id, studentId } },
    });
    if (link?.status === "ACTIVE" && !link.endedAt) {
      allowed.add("NUTRITION");
      allowed.add("HYDRATION");
      allowed.add("ASSESSMENTS");
      allowed.add("CHECKINS");
    }
  }

  if (includeGrants && grants.length && await approvedRecipient(orgId,actorUserId)) for (const g of grants) {
    for (const c of g.categories) {
      allowed.add(c as ClinicalCategory);
    }
  }

  return allowed;
}

// ─── Painel Integrado do Paciente (com atribuição de origem/permissão) ──

export async function getClinicIntegratedPatientView(
  actorUserId: string,
  orgId: string,
  studentId: string,
) {
  const member = await assertClinicClinicalAccess(actorUserId, orgId);
  const orgPatient = await db.organizationPatient.findUnique({
    where: { organizationId_studentId: { organizationId: orgId, studentId } },
    include: { student: { select: { id:true, user: { select: { id: true, name: true, email: true } } } } },
  });
  if (!orgPatient || orgPatient.status !== "ACTIVE") {
    throw new HttpError(404, "CLINIC_PATIENT_NOT_FOUND", "Paciente não cadastrado nesta clínica.");
  }

  const allowed = await getAllowedCategoriesForProfessional(actorUserId, orgId, studentId);

  if (!allowed.size && !(await approvedRecipient(orgId,actorUserId))) {
    throw new HttpError(403,"PATIENT_ACCESS_DENIED","Sem vínculo ou autorização clínica.");
  }
  const authorScope = {isActive:true,orgMemberships:{some:{organizationId:orgId}}};
  // A mesma dupla pode atuar em várias clínicas. O vínculo com o autor não
  // determina a qual organização pertence um registro dos módulos anteriores.
  const consents = await db.clinicRecordConsent.findMany({
    where: { organizationPatientId: orgPatient.id, revokedAt: null },
    select: { source: true, recordId: true },
  });
  const approved = (source: string) => ({
    in: consents.filter(c => c.source === source).map(c => c.recordId),
  });
  const [
    scheduled,
    workouts,
    runs,
    assessments,
    mealPlans,
    hydrationLogs,
    checkIns,
    appointments,
    notes,
    multidisciplinaryPlans,
    shareGrants,
  ] = await Promise.all([
    allowed.has("TRAINING") ? db.workoutPlan.findMany({
      where:{studentId,id:approved("WorkoutPlan"),trainer:{user:authorScope},status:"PUBLISHED",isActive:true},
      select:{id:true,name:true,startsAt:true,trainer:{select:{user:{select:{name:true}}}}},
      orderBy:{startsAt:"desc"},take:10
    }) : [],
    allowed.has("TRAINING")
      ? db.workoutSession.findMany({
          where: { studentId, id:approved("WorkoutSession"), trainer:{user:authorScope} },
          orderBy: { startedAt: "desc" },
          take: 10,
          select: { id: true, planNameSnapshot: true, dayLabelSnapshot: true, status: true, startedAt: true, totalVolumeKg: true },
        })
      : [],
    allowed.has("RUNNING")
      ? db.runningSession.findMany({
          where: { studentId, id:approved("RunningSession"), trainer:{user:authorScope} },
          orderBy: { startedAt: "desc" },
          take: 10,
          select: { id: true, environment: true, distanceKm: true, status: true, startedAt: true },
        })
      : [],
    allowed.has("ASSESSMENTS")
      ? db.physicalAssessment.findMany({
          where: { studentId, id:approved("PhysicalAssessment"), trainer:{user:authorScope},status:"PUBLISHED" },
          orderBy: { assessmentDate: "desc" },
          take: 6,
          select: { id: true, assessmentDate: true, weightKg: true, bmi: true, status: true },
        })
      : [],
    allowed.has("NUTRITION")
      ? db.mealPlan.findMany({
          where: { studentId, id:approved("MealPlan"), nutritionist:{user:authorScope},status:"PUBLISHED" },
          orderBy: { updatedAt: "desc" },
          take: 5,
          select: { id: true, name: true, status: true, version: true, updatedAt: true },
        })
      : [],
    allowed.has("HYDRATION")
      ? db.hydrationLog.findMany({
          where: { studentId, id:approved("HydrationLog"), deletedAt: null },
          orderBy: { loggedAt: "desc" },
          take: 15,
          select: { id: true, volumeMl: true, loggedAt: true },
        })
      : [],
    allowed.has("CHECKINS")
      ? db.dailyCheckIn.findMany({
          where: { studentId, id:approved("DailyCheckIn"), shareWithTrainer:true },
          orderBy: { localDate: "desc" },
          take: 10,
          select: { id: true, localDate: true, mood: true, energyLevel: true, sleepHours: true, motivationLevel: true },
        })
      : [],
    allowed.size ? db.clinicAppointment.findMany({
      where: { organizationId: orgId, studentId },
      orderBy: { startsAt: "desc" },
      take: 15,
      include: { professional: { select: { name: true } } },
    }) : [],
    db.professionalNote.findMany({
      where: {
        organizationId: orgId,
        studentId,
        OR: [
          { authorUserId: actorUserId },
          { visibility: "ADMINISTRATIVE" },

          {
            visibility: "SELECTED_PROFESSIONALS",
            recipientUserIds: { has: actorUserId },
          },
        ],
      },
      orderBy: { createdAt: "desc" },
      take: 30,
      include: { author: { select: { name: true } } },
    }),
    db.multidisciplinaryPlan.findMany({
      where: { organizationId: orgId, studentId,OR:[{createdByUserId:actorUserId},{tasks:{some:{assigneeUserId:actorUserId}}}] },
      include: { tasks: { include: { assignee: { select: { name: true } } }, orderBy: { dueDate: "asc" } } },
      orderBy: { createdAt: "desc" },
    }),
    db.crossProfessionalShareGrant.findMany({
      where: { organizationId: orgId, studentId, grantedByUserId:actorUserId, revokedAt: null },
      include: { grantee: { select: { name: true } } },
    }),
  ]);

  const taskEvents = await db.auditLog.findMany({
    where: {
      entityType: "MultidisciplinaryTask", action: "CLINIC_TASK_STATUS",
      entityId: { in: multidisciplinaryPlans.flatMap(p => p.tasks.map(t => t.id)) },
      metadata: { path: ["orgId"], equals: orgId },
    },
    select: { id:true, entityId:true, createdAt:true, actor:{select:{name:true}}, metadata:true },
    orderBy: { createdAt: "desc" },
  });
  await recordAuditLog({actorUserId,action:"CLINIC_PATIENT_VIEW",entityType:"OrganizationPatient",entityId:orgPatient.id,metadata:{orgId,categories:[...allowed],notes:notes.map(n=>n.id)}});
  return {
    viewerRole: member.role,
    allowedCategories: Array.from(allowed),
    patient: {
      id: orgPatient.student.id,
      name: orgPatient.student.user.name,
      email: orgPatient.student.user.email,
      status: orgPatient.status,
      tags: allowed.size ? orgPatient.tags : [],
    },
    sections: {
      scheduled:{authorized:allowed.has("TRAINING"),source:"Treinos programados",items:scheduled},
      training: { authorized: allowed.has("TRAINING"), source: "Módulo Treinos", items: workouts },
      running: { authorized: allowed.has("RUNNING"), source: "Módulo Corrida", items: runs },
      assessments: { authorized: allowed.has("ASSESSMENTS"), source: "Avaliações Físicas", items: assessments },
      nutrition: { authorized: allowed.has("NUTRITION"), source: "Módulo Nutrição", items: mealPlans },
      hydration: { authorized: allowed.has("HYDRATION"), source: "Hidratação Inteligente", items: hydrationLogs },
      checkins: { authorized: allowed.has("CHECKINS"), source: "Check-in Diário", items: checkIns },
      appointments: { authorized: !!allowed.size, source: "Agenda Compartilhada", items: appointments },
    },
    notes: notes.map(n => ({ ...n, editable: n.authorUserId === actorUserId })),
    multidisciplinaryPlans: multidisciplinaryPlans.map(p => ({
      ...p,
      tasks: p.tasks.map(t => ({
        ...t,
        editable: (t.assigneeUserId ?? p.createdByUserId) === actorUserId && domains[member.role]?.includes(t.domain),
        history: taskEvents.filter(e => e.entityId === t.id).map(e => ({
          id: e.id, at: e.createdAt, author: e.actor?.name,
          status: (e.metadata as Prisma.JsonObject).status,
        })),
      })),
    })),
    shareGrants,
  };
}

// ─── Linha do Tempo Integrada (zero duplicação de registros) ────────

export async function getClinicPatientTimeline(
  actorUserId: string,
  orgId: string,
  studentId: string,
) {
  const view = await getClinicIntegratedPatientView(actorUserId, orgId, studentId);
  const events: Array<{
    id: string;
    at: string;
    category: string;
    title: string;
    source: string;
    visibility: string;
    refId: string;
  }> = [];

  for(const p of view.sections.scheduled.items) events.push({
    id:"plan-"+p.id,at:p.startsAt.toISOString(),category:"TREINO",title:p.name+" · "+p.trainer.user.name,
    source:"WorkoutPlan",visibility:"TRAINING",refId:p.id
  });
  for(const c of view.sections.checkins.items) events.push({
    id:"check-"+c.id,at:c.localDate+"T00:00:00.000Z",category:"CHECK-IN",title:"Check-in de "+view.patient.name,
    source:"DailyCheckIn",visibility:"CHECKINS",refId:c.id
  });
  for(const r of view.sections.running.items) events.push({
    id:"run-"+r.id,at:r.startedAt.toISOString(),category:"CORRIDA",title:r.distanceKm+" km · "+view.patient.name,
    source:"RunningSession",visibility:"RUNNING",refId:r.id
  });
  for (const w of view.sections.training.items) {
    events.push({
      id: `ws-${w.id}`,
      at: w.startedAt.toISOString(),
      category: "TREINO",
      title: `${w.planNameSnapshot ?? "Treino"} ${w.dayLabelSnapshot ?? ""} (${w.status})`.trim(),
      source: "WorkoutSession",
      visibility: "TRAINING",
      refId: w.id,
    });
  }
  for (const a of view.sections.assessments.items) {
    events.push({
      id: `pa-${a.id}`,
      at: `${a.assessmentDate}T00:00:00.000Z`,
      category: "AVALIACAO",
      title: `Avaliação física (${a.status})`,
      source: "PhysicalAssessment",
      visibility: "ASSESSMENTS",
      refId: a.id,
    });
  }
  for (const mp of view.sections.nutrition.items) {
    events.push({
      id: `mp-${mp.id}`,
      at: mp.updatedAt.toISOString(),
      category: "NUTRICAO",
      title: `Plano alimentar: ${mp.name} v${mp.version} (${mp.status})`,
      source: "MealPlan",
      visibility: "NUTRITION",
      refId: mp.id,
    });
  }
  for (const ap of view.sections.appointments.items) {
    events.push({
      id: `ap-${ap.id}`,
      at: ap.startsAt.toISOString(),
      category: "AGENDA",
      title: `${ap.appointmentType} com ${ap.professional.name} (${ap.status})`,
      source: "ClinicAppointment",
      visibility: "ADMINISTRATIVE",
      refId: ap.id,
    });
  }
  for (const n of view.notes) {
    events.push({
      id: `note-${n.id}`,
      at: n.createdAt.toISOString(),
      category: "ANOTACAO",
      title: n.title || `Anotação (${n.category}) por ${n.author.name}`,
      source: "ProfessionalNote",
      visibility: n.visibility,
      refId: n.id,
    });
  }

  return events.sort((a, b) => b.at.localeCompare(a.at));
}

// ─── Plano Multidisciplinar & Tarefas por Domínio ──────────────────

export async function createMultidisciplinaryPlan(
  actorUserId: string,
  orgId: string,
  input: {
    studentId: string;
    title: string;
    sharedObjective: string;
    targetDate?: string | null;
    tasks?: Array<{
      domain: string;
      title: string;
      description?: string | null;
      assigneeUserId?: string | null;
      dueDate?: string | null;
    }>;
  },
) {
  await assertClinicClinicalAccess(actorUserId, orgId);
  // H-01: paciente deve pertencer à organização
  const orgPat = await db.organizationPatient.findUnique({
    where: { organizationId_studentId: { organizationId: orgId, studentId: input.studentId } },
    select: { id: true, status:true },
  });
  if (!orgPat || orgPat.status !== "ACTIVE") {
    throw new HttpError(404, "CLINIC_PATIENT_NOT_FOUND", "Paciente não cadastrado nesta clínica.");
  }
  const permissions=await getAllowedCategoriesForProfessional(actorUserId,orgId,input.studentId,false);
  if(!permissions.size) throw new HttpError(403,"PLAN_FORBIDDEN","É necessário vínculo clínico ativo.");
  for(const task of input.tasks??[]){
    if (!task.assigneeUserId) continue;
    const target=await assertOrgMemberAccess(task.assigneeUserId,orgId);
    if (!domains[target.role]?.includes(task.domain) || (task.domain!=="RECEPTION" &&
        !(await getAllowedCategoriesForProfessional(task.assigneeUserId,orgId,input.studentId,false)).size))
      throw new HttpError(403,"INVALID_ASSIGNEE","Responsável incompatível com o paciente ou a área.");
  }
  return db.multidisciplinaryPlan.create({
    data: {
      organizationId: orgId,
      studentId: input.studentId,
      createdByUserId: actorUserId,
      title: input.title.trim().slice(0, 140),
      sharedObjective: input.sharedObjective.trim().slice(0, 1000),
      targetDate: input.targetDate ? new Date(input.targetDate) : null,
      tasks: input.tasks?.length
        ? {
            create: input.tasks.map((t) => ({
              domain: t.domain,
              title: t.title.trim().slice(0, 140),
              description: t.description?.trim() || null,
              assigneeUserId: t.assigneeUserId ?? null,
              dueDate: t.dueDate ? new Date(t.dueDate) : null,
            })),
          }
        : undefined,
    },
    include: { tasks: true },
  });
}

const domains:Record<string,string[]>={
  TRAINER:["TRAINING","RUNNING","GENERAL"], NUTRITIONIST:["NUTRITION","GENERAL"],
  RECEPTIONIST:["RECEPTION"], OWNER:["GENERAL"],MANAGER:["GENERAL"]
};

export async function updateMultidisciplinaryTaskStatus(
  actorUserId: string,
  orgId: string,
  taskId: string,
  status: string,
) {
  const member = await assertClinicClinicalAccess(actorUserId, orgId, { allowReceptionist: true });
  const task = await db.multidisciplinaryTask.findUnique({
    where: { id: taskId },
    include: { plan: true },
  });
  if (!task || task.plan.organizationId !== orgId) {
    throw new HttpError(404, "TASK_NOT_FOUND", "Tarefa não encontrada.");
  }

  if ((task.assigneeUserId ?? task.plan.createdByUserId) !== actorUserId ||
      !domains[member.role]?.includes(task.domain) ||
      (task.domain!=="RECEPTION" && !(await getAllowedCategoriesForProfessional(actorUserId,orgId,task.plan.studentId,false)).size)) {
    throw new HttpError(
      403,
      "DOMAIN_FORBIDDEN",
      "Você não possui autorização para alterar tarefas fora da sua área de atuação.",
    );
  }

  if (task.status === status) return db.multidisciplinaryTask.findUniqueOrThrow({where:{id:taskId}});
  return db.$transaction(async tx => {
    const changed = await tx.multidisciplinaryTask.updateMany({
      where: { id: taskId, updatedAt: task.updatedAt, plan:{organizationId:orgId} },
      data: { status },
    });
    if (!changed.count) throw new HttpError(409, "STALE_TASK", "A tarefa foi atualizada. Recarregue o painel.");
    await tx.auditLog.create({data: {
      actorUserId, action:"CLINIC_TASK_STATUS", entityType:"MultidisciplinaryTask",
      entityId:taskId, metadata:{orgId,status,previous:task.status},
    }});
    return tx.multidisciplinaryTask.findUniqueOrThrow({ where:{id:taskId} });
  });
}

// ─── Agenda Compartilhada (com bloqueio de conflito de horário) ────

export async function createClinicAppointment(
  actorUserId: string,
  orgId: string,
  input: {
    unitId?: string | null;
    studentId: string;
    professionalUserId: string;
    appointmentType: string;
    startsAt: string;
    endsAt: string;
    notes?: string | null;
  },
) {
  // Recepção pode agendar e gerenciar horários
  await assertClinicClinicalAccess(actorUserId, orgId, { allowReceptionist: true });
  // H-01: valida pertencimento do paciente, profissional e unidade à organização
  const [orgPat, proMember, unitRow] = await Promise.all([
    db.organizationPatient.findUnique({
      where: { organizationId_studentId: { organizationId: orgId, studentId: input.studentId } },
      select: { id: true, status:true },
    }),
    db.organizationMember.findUnique({
      where: { organizationId_userId: { organizationId: orgId, userId: input.professionalUserId } },
      select: { id: true },
    }),
    input.unitId
      ? db.organizationUnit.findUnique({
          where: { id: input.unitId },
          select: { organizationId: true },
        })
      : null,
  ]);
  if (!orgPat || orgPat.status !== "ACTIVE") throw new HttpError(404, "CLINIC_PATIENT_NOT_FOUND", "Paciente não cadastrado nesta clínica.");
  if (!proMember || !await approvedRecipient(orgId,input.professionalUserId)) throw new HttpError(403, "INVALID_PROFESSIONAL", "Profissional não pertence a esta clínica.");
  if (input.unitId && unitRow?.organizationId !== orgId) {
    throw new HttpError(400, "INVALID_UNIT", "Unidade não pertence a esta clínica.");
  }
  const startsAt = new Date(input.startsAt);
  const endsAt = new Date(input.endsAt);
  if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime()) || endsAt <= startsAt) {
    throw new HttpError(400, "INVALID_INTERVAL", "Horário final deve ser posterior ao inicial.");
  }

  const appt = await db.$transaction(
    async (tx) => {
      const conflict = await tx.clinicAppointment.findFirst({
        where: {
          OR:[{professionalUserId:input.professionalUserId},{studentId:input.studentId}],
          status: { in: ["SCHEDULED", "CONFIRMED"] },
          startsAt: { lt: endsAt },
          endsAt: { gt: startsAt },
        },
      });
      if (conflict) {
        throw new HttpError(
          409,
          "SCHEDULE_CONFLICT",
          "Conflito de horário: este profissional já possui atendimento no período selecionado.",
        );
      }
      await assertNoNutritionConflict(tx, input.professionalUserId, input.studentId, startsAt, endsAt);
      return tx.clinicAppointment.create({
        data: {
          organizationId: orgId,
          unitId: input.unitId ?? null,
          studentId: input.studentId,
          professionalUserId: input.professionalUserId,
          appointmentType: input.appointmentType,
          startsAt,
          endsAt,
          notes: input.notes?.trim().slice(0, 400) || null,
          status: "SCHEDULED",
        },
        include: {
          student: { select: { user: { select: { name: true, id: true } } } },
          professional: { select: { name: true } },
        },
      });
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );

  await createNotification({
    userId: appt.student.user.id,
    type: "CLINIC_APPOINTMENT_REMINDER",
    title: "Novo atendimento agendado",
    body: `${appt.appointmentType} agendado para ${startsAt.toLocaleDateString("pt-BR")}.`,
    linkUrl: "/app/rotina",
    dedupeKey: `clinic-appt:${appt.id}`,
  }).catch(() => {});

  return appt;
}

export async function listClinicAppointments(
  actorUserId: string,
  orgId: string,
  filters?: { unitId?: string; professionalUserId?: string; from?: string; to?: string },
) {
  await assertClinicClinicalAccess(actorUserId, orgId, { allowReceptionist: true });
  return db.clinicAppointment.findMany({
    omit:{notes:true},
    where: {
      organizationId: orgId,
      ...(filters?.unitId ? { unitId: filters.unitId } : {}),
      ...(filters?.professionalUserId ? { professionalUserId: filters.professionalUserId } : {}),
      ...(filters?.from || filters?.to
        ? {
            startsAt: {
              ...(filters?.from ? { gte: new Date(filters.from) } : {}),
              ...(filters?.to ? { lte: new Date(filters.to) } : {}),
            },
          }
        : {}),
    },
    include: {
      student: { select: { id: true, user: { select: { name: true } } } },
      professional: { select: { id: true, name: true } },
      unit: { select: { id: true, name: true } },
    },
    orderBy: { startsAt: "asc" },
    take: 200,
  });
}

export async function updateClinicAppointmentStatus(
  actorUserId: string,
  orgId: string,
  appointmentId: string,
  status: "CONFIRMED" | "COMPLETED" | "CANCELLED" | "NO_SHOW" | "RESCHEDULED",
  interval?: {startsAt?:string; endsAt?:string},
) {
  await assertClinicClinicalAccess(actorUserId, orgId, { allowReceptionist: true });
  const appt = await db.clinicAppointment.findUnique({ where: { id: appointmentId } });
  if (!appt || appt.organizationId !== orgId) {
    throw new HttpError(404, "APPOINTMENT_NOT_FOUND", "Agendamento não encontrado.");
  }
  const result=await db.$transaction(async tx=>{
    if(!["SCHEDULED","CONFIRMED"].includes(appt.status))
      throw new HttpError(409,"CLOSED","Atendimento encerrado.");
    let dates={};
    if(status==="RESCHEDULED"){
      const startsAt=new Date(interval?.startsAt??"");
      const endsAt=new Date(interval?.endsAt??"");
      if(!(endsAt>startsAt))throw new HttpError(400,"INVALID_INTERVAL","Revise os horários.");
      const conflict=await tx.clinicAppointment.findFirst({where:{
        id:{not:appointmentId},status:{in:["SCHEDULED","CONFIRMED"]},
        OR:[{professionalUserId:appt.professionalUserId},{studentId:appt.studentId}],
        startsAt:{lt:endsAt},endsAt:{gt:startsAt}
      }});
      if(conflict)throw new HttpError(409,"SCHEDULE_CONFLICT","Conflito de horário.");
      await assertNoNutritionConflict(tx, appt.professionalUserId, appt.studentId, startsAt, endsAt);
      dates={startsAt,endsAt};
    }
    const changed=await tx.clinicAppointment.updateMany({
      where:{id:appointmentId,organizationId:orgId,updatedAt:appt.updatedAt},
      data:{status:status==="RESCHEDULED"?"SCHEDULED":status,...dates}
    });
    if(!changed.count)throw new HttpError(409,"STALE","Atualize a agenda antes de continuar.");
    await tx.auditLog.create({data:{actorUserId,action:"CLINIC_APPOINTMENT_"+status,entityType:"ClinicAppointment",entityId:appointmentId,
      metadata:{orgId,previousStart:appt.startsAt.toISOString(),previousEnd:appt.endsAt.toISOString()}}});
    return tx.clinicAppointment.findUniqueOrThrow({where:{id:appointmentId},omit:{notes:true}});
  },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});
  return result;
}

// ─── Anotações Profissionais com Visibilidade Estrita ──────────────

export async function createProfessionalNote(
  actorUserId: string,
  orgId: string,
  input: {
    studentId: string;
    category: string;
    visibility: NoteVisibility;
    title?: string | null;
    body: string;
    purpose?: string | null;
    recipientUserIds?: string[];
  },
) {
  const member = await assertClinicClinicalAccess(actorUserId, orgId, { allowReceptionist: true });
  const orgPat = await db.organizationPatient.findUnique({
    where: { organizationId_studentId: { organizationId: orgId, studentId: input.studentId } },
    select: { id: true, status:true },
  });
  if (!orgPat || orgPat.status !== "ACTIVE") {
    throw new HttpError(404, "CLINIC_PATIENT_NOT_FOUND", "Paciente não cadastrado nesta clínica.");
  }
  if (member.role === "RECEPTIONIST" && input.visibility !== "ADMINISTRATIVE") {
    throw new HttpError(
      403,
      "RECEPTIONIST_NOTE_FORBIDDEN",
      "A recepção pode criar apenas anotações administrativas.",
    );
  }
  if(input.visibility==="ADMINISTRATIVE" && input.category!=="ADMINISTRATIVE")
    throw new HttpError(400,"INVALID_CATEGORY","Use apenas informações administrativas.");
  if(input.visibility!=="ADMINISTRATIVE" && !(await approvedRecipient(orgId,actorUserId)) &&
     !(await getAllowedCategoriesForProfessional(actorUserId,orgId,input.studentId,false)).size)
    throw new HttpError(403,"NOTE_DENIED","Sem acesso clínico.");
  if(input.visibility==="SELECTED_PROFESSIONALS"){
    if(!input.purpose?.trim() || !input.recipientUserIds?.length)
      throw new HttpError(400,"MISSING_RECIPIENT","Indique a finalidade e os destinatários.");
    for(const id of input.recipientUserIds)
      if(!(await approvedRecipient(orgId,id))) throw new HttpError(403,"INVALID_RECIPIENT","Destinatário indisponível.");
  }
  const note = await db.professionalNote.create({
    data: {
      organizationId: orgId,
      studentId: input.studentId,
      authorUserId: actorUserId,
      category: input.category,
      visibility: input.visibility,
      title: input.title?.trim().slice(0, 120) || null,
      body: input.body.trim().slice(0, 3000),
      purpose: input.purpose?.trim().slice(0, 200) || null,
      recipientUserIds:
        input.visibility === "SELECTED_PROFESSIONALS"
          ? Array.from(new Set(input.recipientUserIds ?? []))
          : [],
    },
  });
  await recordAuditLog({
    actorUserId,
    action: "CLINIC_NOTE_CREATED",
    entityType: "ProfessionalNote",
    entityId: note.id,
    metadata: { visibility: note.visibility, category: note.category, organizationId: orgId },
  });
  return note;
}

export async function editClinicNote(actorUserId: string, orgId: string, input: {
  noteId: string; body: string; updatedAt: string;
}) {
  const member = await assertClinicClinicalAccess(actorUserId, orgId, {allowReceptionist:true});
  const body = input.body.trim();
  if (body.length < 2 || body.length > 3000 || !Number.isFinite(Date.parse(input.updatedAt)))
    throw new HttpError(400, "INVALID_NOTE", "Revise o texto e a versão da anotação.");
  const note = await db.professionalNote.findFirst({
    where: {
      id:input.noteId, organizationId:orgId, authorUserId:actorUserId,
      student:{organizationPatients:{some:{organizationId:orgId,status:"ACTIVE"}}},
    },
    select:{id:true,studentId:true,visibility:true},
  });
  if (!note || (note.visibility !== "ADMINISTRATIVE" && (member.role === "RECEPTIONIST" ||
    (!(await approvedRecipient(orgId,actorUserId)) && !(await getAllowedCategoriesForProfessional(actorUserId,orgId,note.studentId,false)).size))))
    throw new HttpError(403, "NOTE_EDIT_FORBIDDEN", "Somente o autor autorizado pode editar a anotação.");
  return db.$transaction(async tx => {
    const changed = await tx.professionalNote.updateMany({
      where: {id:note.id, organizationId:orgId, authorUserId:actorUserId, updatedAt:new Date(input.updatedAt)},
      data: {body},
    });
    if (!changed.count) throw new HttpError(409,"STALE_NOTE","A anotação mudou. Recarregue antes de editar.");
    await tx.auditLog.create({data:{
      actorUserId,action:"CLINIC_NOTE_EDITED",entityType:"ProfessionalNote",entityId:note.id,
      metadata:{orgId,previousVersion:input.updatedAt,visibility:note.visibility},
    }});
    return {ok:true};
  });
}

export async function listPatientClinicNotes(actorUserId:string, organizationId:string) {
  const patient = await db.organizationPatient.findFirst({
    where:{organizationId,status:"ACTIVE",student:{userId:actorUserId}},
    select:{id:true,studentId:true},
  });
  if(!patient) throw new HttpError(403,"CLINIC_PATIENT_DENIED","Vínculo de paciente indisponível.");
  const notes = await db.professionalNote.findMany({
    where:{organizationId,studentId:patient.studentId,visibility:"PATIENT"},
    select:{id:true,title:true,body:true,author:{select:{name:true}},updatedAt:true},
    orderBy:{updatedAt:"desc"},
  });
  if(notes.length) await recordAuditLog({
    actorUserId,action:"CLINIC_NOTES_READ",entityType:"OrganizationPatient",entityId:patient.id,
    metadata:{organizationId,notes:notes.map(n=>n.id)},
  });
  return notes;
}

// ─── Dashboard Institucional (somente indicadores agregados) ───────

export async function getClinicDashboard(actorUserId: string, orgId: string) {
  const member = await assertClinicClinicalAccess(actorUserId,orgId,{allowReceptionist:true});
  const now = new Date();
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 86400_000);

  const [
    activeProfessionals,
    activePatients,
    scheduledAppointments,
    completedCount,
    noShowCount,
    pendingTasks,
    byProfessional,
  ] = await Promise.all([
    db.organizationMember.count({
      where: { organizationId: orgId, role: { in: ["TRAINER", "NUTRITIONIST"] } },
    }),
    db.organizationPatient.count({ where: { organizationId: orgId, status: "ACTIVE" } }),
    db.clinicAppointment.count({
      where: { organizationId: orgId, status: { in: ["SCHEDULED", "CONFIRMED"] }, startsAt: { gte: now } },
    }),
    db.clinicAppointment.count({
      where: { organizationId: orgId, status: "COMPLETED", startsAt: { gte: thirtyDaysAgo, lte: now } },
    }),
    db.clinicAppointment.count({
      where: { organizationId: orgId, status: "NO_SHOW", startsAt: { gte: thirtyDaysAgo, lte: now } },
    }),
    db.multidisciplinaryTask.count({
      where: { plan: { organizationId: orgId }, status: { in: ["PENDING", "IN_PROGRESS"] } },
    }),
    db.clinicAppointment.groupBy({
      by: ["professionalUserId"],
      where: { organizationId: orgId, startsAt: { gte: thirtyDaysAgo, lte: now } },
      _count: { id: true },
    }),
  ]);

  const totalAttendedOrMissed = completedCount + noShowCount;
  return {
    myRole: member.role,
    kpis: {
      activeProfessionals,
      activePatients,
      scheduledAppointments,
      completedLast30Days: completedCount,
      noShowLast30Days: noShowCount,
      noShowRatePct:
        totalAttendedOrMissed > 0
          ? Number(((noShowCount / totalAttendedOrMissed) * 100).toFixed(1))
          : 0,
      pendingFollowUpTasks: pendingTasks,
    },
    distributionByProfessional: byProfessional.map((b) => ({
      professionalUserId: b.professionalUserId,
      appointmentsLast30Days: b._count.id,
    })),
    privacyNotice:
      "Indicadores agregados institucionais — zero acesso automático a prontuários clínicos individuais.",
  };
}
