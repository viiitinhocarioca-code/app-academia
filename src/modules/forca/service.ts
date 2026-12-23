import { recordAuditLog } from "@/lib/audit";
import type { SessionUser } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  addDaysToLocalDate,
  formatLocalDate,
  getLocalDayOfWeek,
  getWeekDateRange,
  normalizeTimezone,
} from "@/lib/timezone";
import { getHealthDataAccess } from "@/modules/body-evolution/access";
import { createBodyAssessment } from "@/modules/body-evolution/service";
import { createNotification } from "@/modules/notifications/service";
import { assertViewer, getRaioX, type RaioXViewer } from "@/modules/raio-x/service";
import { createRoutineReminder } from "@/modules/reminders/service";
import { HttpError } from "@/modules/tenant/guard";
import { createTrainerPlan } from "@/modules/trainer/service";
import {
  APPLICATION_SITES,
  decideTraining,
  describeHardDays,
  evaluateScreening,
  findHardDays,
  isBlockedProduct,
  MIN_WEEKLY_GAP_DAYS,
  isReadyToIncrease,
  type ApplicationSite,
  type Feeling,
  type RedFlag,
  type ScreeningKey,
  type Symptom,
  type TrainingDecision,
} from "./engine";
import { buildProgramDays, FORCA_PROGRAMS, type ForcaProgram } from "./programs";

const HISTORY_DAYS = 70;

async function getClock(studentId: string, now = new Date()) {
  const student = await db.studentProfile.findUniqueOrThrow({
    where: { id: studentId },
    select: { timezone: true, userId: true, user: { select: { name: true } } },
  });
  const timezone = normalizeTimezone(student.timezone);
  return {
    timezone,
    today: formatLocalDate(now, timezone),
    userId: student.userId,
    name: student.user.name,
  };
}

/** Personais e nutricionistas aprovados e com vínculo ativo. */
async function listCareTeam(studentId: string): Promise<Array<RaioXViewer & { linkUrl: string }>> {
  const [trainers, nutris] = await Promise.all([
    db.trainerStudent.findMany({
      where: { studentId, status: "ACTIVE", trainer: { approvalStatus: "APPROVED" } },
      select: { trainerId: true, trainer: { select: { userId: true } } },
    }),
    db.nutritionistPatient.findMany({
      where: { studentId, status: "ACTIVE", nutritionist: { approvalStatus: "APPROVED" } },
      select: { nutritionistId: true, nutritionist: { select: { userId: true } } },
    }),
  ]);
  return [
    ...trainers.map((t) => ({
      role: "TRAINER" as const,
      professionalId: t.trainerId,
      userId: t.trainer.userId,
      linkUrl: `/personal/alunos/${studentId}`,
    })),
    ...nutris.map((n) => ({
      role: "NUTRITIONIST" as const,
      professionalId: n.nutritionistId,
      userId: n.nutritionist.userId,
      linkUrl: `/nutri/pacientes/${studentId}`,
    })),
  ];
}

async function requireEnrollment(studentId: string) {
  const enrollment = await db.strengthCareEnrollment.findUnique({ where: { studentId } });
  if (!enrollment?.active) {
    throw new HttpError(409, "NOT_ENROLLED", "Responda às perguntas iniciais primeiro.");
  }
  return enrollment;
}

// ─── Aluno ───────────────────────────────────────────────────────

export async function getStudentForca(studentId: string, now = new Date()) {
  const { today } = await getClock(studentId, now);
  const week = getWeekDateRange(today);
  const [enrollment, wellness, weekly, treatment, applications, chairTests, protein] =
    await Promise.all([
      db.strengthCareEnrollment.findUnique({ where: { studentId } }),
      db.dailyWellness.findUnique({ where: { studentId_localDate: { studentId, localDate: today } } }),
      db.weeklyStrengthCheckIn.findUnique({
        where: { studentId_weekStart: { studentId, weekStart: week.startDate } },
      }),
      db.medicationTreatment.findFirst({
        where: { studentId, active: true },
        orderBy: { createdAt: "desc" },
      }),
      db.medicationApplication.findMany({
        where: { studentId, deletedAt: null },
        orderBy: [{ localDate: "desc" }, { createdAt: "desc" }],
        take: 8,
      }),
      db.chairStandTest.findMany({
        where: { studentId },
        orderBy: { localDate: "desc" },
        take: 6,
      }),
      db.easyProteinItem.findMany({
        where: {
          studentId,
          nutritionist: { patientLinks: { some: { studentId, status: "ACTIVE" } } },
        },
        orderBy: { createdAt: "asc" },
      }),
    ]);
  const hideNumbers = enrollment?.hideNumbers ?? false;
  return {
    today,
    enrollment: enrollment?.active
      ? {
          needsClearance: enrollment.needsClearance && !enrollment.clearanceConfirmedAt,
          hideNumbers,
        }
      : null,
    wellness: wellness
      ? {
          feeling: wellness.feeling as Feeling,
          symptoms: wellness.symptoms as Symptom[],
          redFlags: wellness.redFlags as RedFlag[],
          decision: wellness.decision as TrainingDecision,
        }
      : null,
    weekly: weekly
      ? { appetite: weekly.appetite, energy: weekly.energy, daysAteAsPlanned: weekly.daysAteAsPlanned }
      : null,
    treatment: treatment
      ? {
          id: treatment.id,
          productName: treatment.productName,
          doseLabel: treatment.doseLabel,
          frequency: treatment.frequency as "WEEKLY" | "DAILY",
          dayOfWeek: treatment.dayOfWeek,
          reminderTime: treatment.reminderTime,
          prescriber: treatment.prescriber,
          nextVisitDate: treatment.nextVisitDate,
          ...getApplicationSchedule(
            {
              frequency: treatment.frequency,
              dayOfWeek: treatment.dayOfWeek,
              startedOn: formatLocalDate(treatment.startedAt),
            },
            applications.filter((a) => a.treatmentId === treatment.id).map((a) => a.localDate),
            today,
          ),
        }
      : null,
    applications: applications.map((a) => ({
      id: a.id,
      localDate: a.localDate,
      localTime: a.localTime,
      site: a.site as ApplicationSite,
      doseLabel: a.doseLabel,
    })),
    chairTests: chairTests.map((c) => ({ localDate: c.localDate, repetitions: c.repetitions })),
    easyProtein: protein.map((p) => ({
      id: p.id,
      name: p.name,
      portion: p.portion,
      proteinGrams: hideNumbers ? null : p.proteinGrams,
    })),
  };
}
export type StudentForcaDTO = Awaited<ReturnType<typeof getStudentForca>>;

/**
 * Próxima data pela receita. Fica vazia quando a última aplicação foi perto demais dela:
 * o app não escolhe outra data, quem decide é o médico ou farmacêutico.
 * Traz também, se houver, a última data prevista sem registro.
 */
export function getApplicationSchedule(
  treatment: { frequency: string; dayOfWeek: number | null; startedOn: string },
  applied: string[],
  today: string,
): { nextDate: string | null; missedDate: string | null } {
  const doneToday = applied.includes(today);
  if (treatment.frequency === "DAILY" || treatment.dayOfWeek === null) {
    const yesterday = addDaysToLocalDate(today, -1);
    return {
      nextDate: doneToday ? addDaysToLocalDate(today, 1) : today,
      missedDate:
        yesterday >= treatment.startedOn && !applied.includes(yesterday) ? yesterday : null,
    };
  }
  const ahead = (treatment.dayOfWeek - getLocalDayOfWeek(today) + 7) % 7;
  const nextDate = addDaysToLocalDate(today, ahead === 0 && doneToday ? 7 : ahead);
  const previous = addDaysToLocalDate(today, ahead - 7);
  const covered = applied.some((d) => d > addDaysToLocalDate(previous, -MIN_WEEKLY_GAP_DAYS));
  const tooClose = applied.some(
    (d) => d < nextDate && d > addDaysToLocalDate(nextDate, -MIN_WEEKLY_GAP_DAYS),
  );
  return {
    nextDate: tooClose ? null : nextDate,
    missedDate: previous >= treatment.startedOn && !covered ? previous : null,
  };
}

export async function submitScreening(
  studentId: string,
  userId: string,
  input: { isAdult: boolean; answers: Record<ScreeningKey, boolean> },
) {
  if (!input.isAdult) {
    throw new HttpError(403, "ADULTS_ONLY", "Este acompanhamento é só para maiores de 18 anos.");
  }
  const result = evaluateScreening(input.answers);
  const data = {
    active: true,
    screeningJson: input.answers,
    needsClearance: result.needsClearance,
    hideNumbers: result.hideNumbers,
    clearanceConfirmedAt: null,
    clearanceByUserId: null,
    screenedAt: new Date(),
  };
  await db.strengthCareEnrollment.upsert({
    where: { studentId },
    create: { studentId, ...data },
    update: data,
  });
  await recordAuditLog({
    actorUserId: userId,
    action: "FORCA_SCREENING_SUBMITTED",
    entityType: "StudentProfile",
    entityId: studentId,
    metadata: { needsClearance: result.needsClearance },
  });
}

export async function leaveForca(studentId: string) {
  await db.strengthCareEnrollment.updateMany({ where: { studentId }, data: { active: false } });
}

export async function submitWellness(
  studentId: string,
  input: { feeling: Feeling; symptoms: Symptom[]; redFlags: RedFlag[] },
) {
  await requireEnrollment(studentId);
  const { today, name } = await getClock(studentId);
  // Sinal de alerta vale o dia todo: responder de novo não libera o treino.
  const previous = await db.dailyWellness.findUnique({
    where: { studentId_localDate: { studentId, localDate: today } },
  });
  if (previous?.decision === "EMERGENCY") {
    throw new HttpError(
      409,
      "TRAINING_NOT_ADVISED",
      "Hoje você marcou um sinal de alerta. O treino volta amanhã. Procure atendimento médico.",
    );
  }
  const decision = decideTraining(input);
  const data = { ...input, decision };
  await db.dailyWellness.upsert({
    where: { studentId_localDate: { studentId, localDate: today } },
    create: { studentId, localDate: today, ...data },
    update: data,
  });
  if (decision === "REST" || decision === "EMERGENCY") {
    // Diz só o que muda no trabalho deles; os sintomas dependem da autorização do aluno.
    const urgent = decision === "EMERGENCY";
    for (const pro of await listCareTeam(studentId)) {
      await createNotification({
        userId: pro.userId,
        type: "CARE_TEAM_NOTICE",
        title: urgent ? `${name} precisa de atenção hoje` : `${name} vai descansar hoje`,
        body: urgent
          ? "O app orientou procurar atendimento médico e não treinar. Entre em contato."
          : "O app orientou não treinar hoje.",
        linkUrl: pro.linkUrl,
        dedupeKey: `forca-wellness:${decision}:${studentId}:${pro.userId}:${today}`,
      });
    }
  }
  return decision;
}

export async function submitWeeklyCheckIn(
  actor: SessionUser,
  studentId: string,
  input: { appetite: number; energy: number; daysAteAsPlanned: number; weightKg: number | null },
) {
  const enrollment = await requireEnrollment(studentId);
  const { today } = await getClock(studentId);
  const { weightKg, ...answers } = input;
  const weekStart = getWeekDateRange(today).startDate;
  await db.weeklyStrengthCheckIn.upsert({
    where: { studentId_weekStart: { studentId, weekStart } },
    create: { studentId, weekStart, ...answers },
    update: answers,
  });
  if (weightKg && !enrollment.hideNumbers) {
    await createBodyAssessment(actor, studentId, { weightKg, sourceType: "MANUAL_SIMPLE" });
  }
}

export async function submitChairTest(
  studentId: string,
  recordedByUserId: string,
  repetitions: number,
) {
  const { today } = await getClock(studentId);
  await db.chairStandTest.upsert({
    where: { studentId_localDate: { studentId, localDate: today } },
    create: { studentId, localDate: today, repetitions, recordedByUserId },
    update: { repetitions, recordedByUserId },
  });
}

// ─── Aplicações ──────────────────────────────────────────────────

async function stopTreatments(studentId: string) {
  const active = await db.medicationTreatment.findMany({
    where: { studentId, active: true },
    select: { id: true, reminderId: true },
  });
  const reminderIds = active.flatMap((t) => (t.reminderId ? [t.reminderId] : []));
  await db.$transaction([
    db.routineReminder.deleteMany({ where: { id: { in: reminderIds }, studentId } }),
    db.medicationTreatment.updateMany({
      where: { id: { in: active.map((t) => t.id) } },
      data: { active: false, endedAt: new Date(), reminderId: null },
    }),
  ]);
}

export async function startTreatment(
  studentId: string,
  userId: string,
  input: {
    productName: string;
    doseLabel: string;
    frequency: "WEEKLY" | "DAILY";
    dayOfWeek: number | null;
    reminderTime: string;
    prescriber: string | null;
    nextVisitDate: string | null;
    hasPrescription: boolean;
  },
) {
  await requireEnrollment(studentId);
  if (!input.hasPrescription) {
    throw new HttpError(400, "PRESCRIPTION_REQUIRED", "O registro é só para remédio com receita médica.");
  }
  if (isBlockedProduct(input.productName)) {
    throw new HttpError(
      400,
      "PRODUCT_NOT_ALLOWED",
      "Este produto não tem registro na Anvisa ou é manipulado. Fale com seu médico antes de usar.",
    );
  }
  if (input.frequency === "WEEKLY" && input.dayOfWeek === null) {
    throw new HttpError(400, "DAY_REQUIRED", "Escolha o dia da semana da aplicação.");
  }
  await stopTreatments(studentId);
  const { hasPrescription: _confirmed, ...data } = input;
  void _confirmed;
  const treatment = await db.medicationTreatment.create({
    data: { ...data, dayOfWeek: input.frequency === "WEEKLY" ? input.dayOfWeek : null, studentId },
  });
  const reminder = await createRoutineReminder(userId, studentId, {
    activityType: "MEDICATION",
    scheduleMode: "FIXED_TIMES",
    times: [input.reminderTime],
    daysOfWeek: input.frequency === "WEEKLY" ? [input.dayOfWeek!] : undefined,
    recurrence: input.frequency,
  });
  await db.medicationTreatment.update({
    where: { id: treatment.id },
    data: { reminderId: reminder.id },
  });
}

export async function endTreatment(studentId: string) {
  await stopTreatments(studentId);
}

export async function logApplication(
  studentId: string,
  input: {
    localDate: string;
    localTime: string | null;
    site: ApplicationSite;
    notes: string | null;
    clientMutationId: string | null;
  },
): Promise<{ warning: string | null }> {
  const treatment = await db.medicationTreatment.findFirst({
    where: { studentId, active: true },
    orderBy: { createdAt: "desc" },
  });
  if (!treatment) throw new HttpError(409, "NO_TREATMENT", "Cadastre o tratamento primeiro.");
  const { today } = await getClock(studentId);
  if (input.localDate > today || input.localDate < addDaysToLocalDate(today, -60)) {
    throw new HttpError(400, "INVALID_DATE", "Confira a data da aplicação.");
  }
  if (input.clientMutationId) {
    const same = await db.medicationApplication.findUnique({
      where: { clientMutationId: input.clientMutationId },
    });
    if (same?.studentId === studentId) return { warning: null };
  }
  // Semanal: outra aplicação a menos de 5 dias merece conversa com quem prescreveu.
  const gap = treatment.frequency === "WEEKLY" ? MIN_WEEKLY_GAP_DAYS - 1 : 0;
  const close = await db.medicationApplication.findFirst({
    where: {
      studentId,
      deletedAt: null,
      localDate: {
        gte: addDaysToLocalDate(input.localDate, -gap),
        lte: addDaysToLocalDate(input.localDate, gap),
      },
    },
  });
  await db.medicationApplication.create({
    data: { ...input, treatmentId: treatment.id, studentId, doseLabel: treatment.doseLabel },
  });
  return {
    warning: close
      ? "Já havia uma aplicação registrada perto desta data. Se aplicou duas vezes, fale agora com seu médico ou farmacêutico."
      : null,
  };
}

export async function deleteApplication(studentId: string, applicationId: string) {
  const { count } = await db.medicationApplication.updateMany({
    where: { id: applicationId, studentId, deletedAt: null },
    data: { deletedAt: new Date() },
  });
  if (count === 0) throw new HttpError(404, "APPLICATION_NOT_FOUND", "Registro não encontrado.");
}

// ─── Personal e nutricionista ────────────────────────────────────

async function findReadyToIncrease(trainerId: string, studentId: string): Promise<string[]> {
  const plan = await db.workoutPlan.findFirst({
    where: { trainerId, studentId, isActive: true, status: "PUBLISHED" },
    orderBy: { publishedAt: "desc" },
    select: {
      days: {
        select: {
          exercises: {
            select: { exerciseId: true, sets: true, repsRange: true, exercise: { select: { namePt: true } } },
          },
        },
      },
    },
  });
  const planned = plan?.days.flatMap((d) => d.exercises) ?? [];
  if (planned.length === 0) return [];
  const sessions = await db.exerciseSession.findMany({
    where: {
      exerciseId: { in: planned.map((p) => p.exerciseId) },
      sets: { some: { completed: true } },
      session: {
        studentId,
        trainerId,
        sessionMode: "NORMAL",
        status: { in: ["COMPLETED", "PARTIALLY_COMPLETED"] },
      },
    },
    orderBy: { session: { startedAt: "desc" } },
    take: 120,
    select: {
      exerciseId: true,
      sets: { where: { completed: true }, select: { loadKg: true, reps: true } },
    },
  });
  const ready = planned.filter((p) =>
    isReadyToIncrease(
      p.repsRange,
      p.sets,
      sessions.filter((s) => s.exerciseId === p.exerciseId).slice(0, 2).map((s) => s.sets),
    ),
  );
  return [...new Set(ready.map((r) => r.exercise.namePt))];
}

export async function getProForca(viewer: RaioXViewer, studentId: string, now = new Date()) {
  await assertViewer(viewer, studentId);
  const isTrainer = viewer.role === "TRAINER";
  const access = await getHealthDataAccess(studentId, viewer.role, viewer.professionalId);
  const { today } = await getClock(studentId, now);
  const since = addDaysToLocalDate(today, -HISTORY_DAYS);
  const canTraining = isTrainer || access.training;

  const [enrollment, todayWellness, weekly, wellness, treatment, applications, chairTests, protein, ready] =
    await Promise.all([
      db.strengthCareEnrollment.findUnique({ where: { studentId } }),
      db.dailyWellness.findUnique({ where: { studentId_localDate: { studentId, localDate: today } } }),
      access.symptoms
        ? db.weeklyStrengthCheckIn.findMany({
            where: { studentId },
            orderBy: { weekStart: "desc" },
            take: 4,
          })
        : null,
      access.symptoms && access.medication
        ? db.dailyWellness.findMany({
            where: { studentId, localDate: { gte: since } },
            select: { localDate: true, decision: true },
          })
        : null,
      access.medication
        ? db.medicationTreatment.findFirst({
            where: { studentId, active: true },
            orderBy: { createdAt: "desc" },
          })
        : null,
      access.medication
        ? db.medicationApplication.findMany({
            where: { studentId, deletedAt: null, localDate: { gte: since } },
            orderBy: { localDate: "desc" },
            select: { localDate: true },
          })
        : null,
      canTraining
        ? db.chairStandTest.findMany({ where: { studentId }, orderBy: { localDate: "desc" }, take: 6 })
        : null,
      isTrainer
        ? null
        : db.easyProteinItem.findMany({
            where: { studentId, nutritionistId: viewer.professionalId },
            orderBy: { createdAt: "asc" },
          }),
      isTrainer ? findReadyToIncrease(viewer.professionalId, studentId) : null,
    ]);

  return {
    enrolled: Boolean(enrollment?.active),
    needsClearance: Boolean(
      enrollment?.active && enrollment.needsClearance && !enrollment.clearanceConfirmedAt,
    ),
    /** Só a orientação do dia, sem sintomas. */
    todayDecision: enrollment?.active ? ((todayWellness?.decision as TrainingDecision) ?? null) : null,
    symptomsShared: access.symptoms,
    medicationShared: access.medication,
    weekly:
      weekly?.map((w) => ({
        weekStart: w.weekStart,
        appetite: w.appetite,
        energy: w.energy,
        daysAteAsPlanned: w.daysAteAsPlanned,
      })) ?? null,
    hardDays:
      wellness && applications && applications.length > 0
        ? describeHardDays(
            findHardDays(
              applications.map((a) => a.localDate),
              wellness.map((w) => ({ date: w.localDate, decision: w.decision })),
            ),
          )
        : null,
    treatment: treatment
      ? {
          productName: treatment.productName,
          frequency: treatment.frequency as "WEEKLY" | "DAILY",
          dayOfWeek: treatment.dayOfWeek,
          lastApplication: applications?.[0]?.localDate ?? null,
        }
      : null,
    chairTests:
      chairTests?.map((c) => ({ localDate: c.localDate, repetitions: c.repetitions })) ?? null,
    easyProtein:
      protein?.map((p) => ({
        id: p.id,
        name: p.name,
        portion: p.portion,
        proteinGrams: p.proteinGrams,
      })) ?? null,
    readyToIncrease: ready,
    programs: isTrainer
      ? FORCA_PROGRAMS.map((p) => ({ key: p.key, name: p.name, summary: p.summary }))
      : null,
  };
}
export type ProForcaDTO = Awaited<ReturnType<typeof getProForca>>;

export async function inviteToForca(viewer: RaioXViewer, studentId: string) {
  await assertViewer(viewer, studentId);
  const { userId } = await getClock(studentId);
  const sender = await db.user.findUniqueOrThrow({
    where: { id: viewer.userId },
    select: { name: true },
  });
  const week = Math.floor(Date.now() / (7 * 86_400_000));
  const { created } = await createNotification({
    userId,
    type: "CARE_TEAM_NOTICE",
    title: "Convite para o acompanhamento de força",
    body: `${sender.name} convidou você. São 5 perguntas rápidas para começar.`,
    linkUrl: "/app/forca",
    dedupeKey: `forca-invite:${studentId}:${viewer.userId}:${week}`,
  });
  return created;
}

export async function confirmClearance(viewer: RaioXViewer, studentId: string) {
  await assertViewer(viewer, studentId);
  const { count } = await db.strengthCareEnrollment.updateMany({
    where: { studentId, active: true, needsClearance: true, clearanceConfirmedAt: null },
    data: { clearanceConfirmedAt: new Date(), clearanceByUserId: viewer.userId },
  });
  if (count === 0) throw new HttpError(409, "NOTHING_TO_CONFIRM", "Não há liberação pendente.");
  await recordAuditLog({
    actorUserId: viewer.userId,
    trainerId: viewer.role === "TRAINER" ? viewer.professionalId : null,
    action: "FORCA_CLEARANCE_CONFIRMED",
    entityType: "StudentProfile",
    entityId: studentId,
  });
}

/** Cria a ficha em RASCUNHO: só chega ao aluno depois que o personal revisa e publica. */
export async function applyForcaProgram(
  viewer: RaioXViewer,
  studentId: string,
  key: ForcaProgram["key"],
): Promise<{ planId: string }> {
  if (viewer.role !== "TRAINER") {
    throw new HttpError(403, "FORBIDDEN_ROLE", "Somente o personal prescreve treinos.");
  }
  await assertViewer(viewer, studentId);
  const program = FORCA_PROGRAMS.find((p) => p.key === key)!;
  const { days, missing } = await buildProgramDays(program);
  if (!days) {
    throw new HttpError(
      409,
      "EXERCISES_MISSING",
      `Faltam exercícios na biblioteca: ${missing.join(", ")}.`,
    );
  }
  const plan = await createTrainerPlan({
    trainerId: viewer.professionalId,
    actorUserId: viewer.userId,
    studentId,
    name: `${program.name} (rascunho)`,
    goal: "Manter a força durante o emagrecimento",
    status: "DRAFT",
    days,
  });
  return { planId: plan.id };
}

export async function addEasyProtein(
  viewer: RaioXViewer,
  studentId: string,
  input: { name: string; portion: string; proteinGrams: number | null },
) {
  if (viewer.role !== "NUTRITIONIST") {
    throw new HttpError(403, "FORBIDDEN_ROLE", "Somente o nutricionista edita esta lista.");
  }
  await assertViewer(viewer, studentId);
  const count = await db.easyProteinItem.count({
    where: { studentId, nutritionistId: viewer.professionalId },
  });
  if (count >= 20) throw new HttpError(400, "LIST_FULL", "A lista aceita até 20 itens.");
  await db.easyProteinItem.create({
    data: { ...input, studentId, nutritionistId: viewer.professionalId },
  });
}

export async function removeEasyProtein(viewer: RaioXViewer, studentId: string, itemId: string) {
  await assertViewer(viewer, studentId);
  await db.easyProteinItem.deleteMany({
    where: { id: itemId, studentId, nutritionistId: viewer.professionalId },
  });
}

export async function recordChairTestByPro(
  viewer: RaioXViewer,
  studentId: string,
  repetitions: number,
) {
  await assertViewer(viewer, studentId);
  await submitChairTest(studentId, viewer.userId, repetitions);
}

// ─── Alarme de força (processo em segundo plano) ─────────────────

let lastAlarmDay = "";

/** Uma vez por dia, a partir das 8h: avisa quem pode ver que peso e força caem juntos. */
export async function notifyStrengthAlarms(now = new Date(), force = false): Promise<number> {
  const today = formatLocalDate(now);
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "America/Sao_Paulo",
      hour: "2-digit",
      hourCycle: "h23",
    }).format(now),
  );
  if (!force && (today === lastAlarmDay || hour < 8)) return 0;
  lastAlarmDay = today;

  const enrollments = await db.strengthCareEnrollment.findMany({
    where: { active: true },
    select: { studentId: true, student: { select: { user: { select: { name: true } } } } },
  });
  const period = Math.floor(now.getTime() / (14 * 86_400_000));
  let sent = 0;
  for (const { studentId, student } of enrollments) {
    for (const pro of await listCareTeam(studentId)) {
      try {
        const raioX = await getRaioX(pro, studentId, now);
        if (!raioX.strengthAlarm) continue;
        const { created } = await createNotification({
          userId: pro.userId,
          type: "STRENGTH_ALERT",
          title: `Alarme de força: ${student.user.name}`,
          body: "O peso e a força caíram juntos nas últimas semanas. Abra o Raio-X para ver.",
          linkUrl: pro.linkUrl,
          dedupeKey: `forca-alarm:${studentId}:${pro.userId}:${period}`,
        });
        if (created) sent += 1;
      } catch (error) {
        console.warn("[FORCA_ALARM_WARNING]", studentId, error instanceof Error ? error.message : error);
      }
    }
  }
  return sent;
}

export { APPLICATION_SITES };
