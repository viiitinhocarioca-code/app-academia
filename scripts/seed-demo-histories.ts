import "dotenv/config";
import type { Prisma } from "../src/generated/prisma/client";
import { hashPassword } from "../src/lib/crypto";
import { db } from "../src/lib/db";
import { addDaysToLocalDate, formatLocalDate } from "../src/lib/timezone";
import { evaluateStudentGamification } from "../src/modules/gamification/service";
import { ensureHydrationGoal } from "../src/modules/hydration/service";
import { createRoutineReminder } from "../src/modules/reminders/service";

const TAG = "demo-hist-v1";

function utcFromLocal(localDate: string, hh: number, mm: number): Date {
  const [y, m, d] = localDate.split("-").map(Number);
  // America/Sao_Paulo = UTC-3
  return new Date(Date.UTC(y, m - 1, d, hh + 3, mm, 0, 0));
}

async function main() {
  const studentUser = await db.user.findUnique({
    where: { email: "aluno1@academia.dev" },
    include: { studentProfile: true },
  });
  if (!studentUser?.studentProfile) {
    throw new Error("Aluno demo aluno1@academia.dev não encontrado.");
  }

  const studentId = studentUser.studentProfile.id;
  const userId = studentUser.id;
  const tz = studentUser.studentProfile.timezone || "America/Sao_Paulo";
  const today = formatLocalDate(new Date(), tz);

  const trainerLink = await db.trainerStudent.findFirst({
    where: { studentId, status: "ACTIVE" },
  });
  if (!trainerLink) {
    throw new Error("Vínculo ativo de personal para aluno1@academia.dev não encontrado.");
  }
  const trainerId = trainerLink.trainerId;

  const activePlan = await db.workoutPlan.findFirst({
    where: { studentId, isActive: true, status: "PUBLISHED" },
    orderBy: { publishedAt: "desc" },
    include: {
      days: {
        orderBy: { orderIndex: "asc" },
        include: {
          exercises: {
            orderBy: { orderIndex: "asc" },
            include: {
              exercise: {
                include: {
                  primaryMuscle: true,
                  equipment: true,
                },
              },
            },
          },
        },
      },
    },
  });

  if (!activePlan || activePlan.days.length === 0) {
    throw new Error("Nenhuma ficha publicada encontrada para aluno1@academia.dev.");
  }

  // 1. 10 sessões históricas de musculação com progressão realista de cargas
  const sessionOffsets = [
    { daysAgo: 24, dayIdx: 0, progStep: 0, status: "COMPLETED" as const, durationMin: 48, rating: "ADEQUATE" as const, effort: 7, mood: "Bom", note: "Primeira semana do protocolo, foco na técnica." },
    { daysAgo: 21, dayIdx: 1, progStep: 0, status: "COMPLETED" as const, durationMin: 46, rating: "ADEQUATE" as const, effort: 7, mood: "Ótimo", note: "Boa conexão dorsal e bíceps." },
    { daysAgo: 18, dayIdx: 2, progStep: 0, status: "COMPLETED" as const, durationMin: 54, rating: "TOO_HARD" as const, effort: 9, mood: "Cansado", note: "Treino de pernas intenso, leve fadiga no final." },
    { daysAgo: 15, dayIdx: 0, progStep: 1, status: "COMPLETED" as const, durationMin: 50, rating: "ADEQUATE" as const, effort: 8, mood: "Ótimo", note: "Consegui subir carga no primeiro exercício." },
    { daysAgo: 12, dayIdx: 1, progStep: 1, status: "COMPLETED" as const, durationMin: 49, rating: "ADEQUATE" as const, effort: 7, mood: "Bom", note: "Execução bem controlada." },
    { daysAgo: 10, dayIdx: 2, progStep: 1, status: "PARTIALLY_COMPLETED" as const, durationMin: 34, rating: "TOO_EASY" as const, effort: 6, mood: "Corrido", note: "Precisei sair mais cedo, faltou a última série." },
    { daysAgo: 7, dayIdx: 0, progStep: 2, status: "COMPLETED" as const, durationMin: 52, rating: "ADEQUATE" as const, effort: 8, mood: "Excelente", note: "Melhor marca de volume até agora no treino A." },
    { daysAgo: 5, dayIdx: 1, progStep: 2, status: "COMPLETED" as const, durationMin: 48, rating: "ADEQUATE" as const, effort: 8, mood: "Ótimo", note: "Pegada firme e boa recuperação." },
    { daysAgo: 3, dayIdx: 2, progStep: 2, status: "COMPLETED" as const, durationMin: 56, rating: "TOO_HARD" as const, effort: 9, mood: "Determinado", note: "Progressão sólida nos membros inferiores." },
    { daysAgo: 1, dayIdx: 0, progStep: 3, status: "COMPLETED" as const, durationMin: 51, rating: "ADEQUATE" as const, effort: 8, mood: "Excelente", note: "Evolução clara de carga e repetições." },
  ];

  // Remove qualquer sessão demo incompleta de execução anterior
  await db.workoutSession.deleteMany({
    where: {
      clientSessionUuid: { startsWith: `${TAG}-ws-` },
      feedback: null,
    },
  });

  let seededWorkouts = 0;
  for (let i = 0; i < sessionOffsets.length; i++) {
    const cfg = sessionOffsets[i];
    const uuid = `${TAG}-ws-${i + 1}`;
    const existing = await db.workoutSession.findUnique({ where: { clientSessionUuid: uuid } });
    if (existing) continue;

    const day = activePlan.days[cfg.dayIdx % activePlan.days.length];
    const localDate = addDaysToLocalDate(today, -cfg.daysAgo);
    const startedAt = utcFromLocal(localDate, 18, 15);
    const durationSeconds = cfg.durationMin * 60;
    const finishedAt = new Date(startedAt.getTime() + durationSeconds * 1000);

    let totalVolumeKg = 0;
    const createdSession = await db.workoutSession.create({
      data: {
        trainerId,
        studentId,
        planId: activePlan.id,
        dayId: day.id,
        planVersion: activePlan.version,
        planNameSnapshot: activePlan.name,
        dayLabelSnapshot: `${day.label} — ${day.name}`,
        prescriptionSnapshot: {
          planName: activePlan.name,
          dayLabel: day.label,
          seededForValidation: true,
        } as Prisma.InputJsonValue,
        status: cfg.status,
        machineState: cfg.status === "COMPLETED" ? "COMPLETED" : "PARTIALLY_COMPLETED",
        currentExerciseIndex: Math.max(0, day.exercises.length - 1),
        startedAt,
        finishedAt,
        durationSeconds,
        totalVolumeKg: 0,
        clientSessionUuid: uuid,
      },
    });

    for (let eIdx = 0; eIdx < day.exercises.length; eIdx++) {
      const we = day.exercises[eIdx];
      const baseLoad = we.targetLoadKg && we.targetLoadKg > 0 ? we.targetLoadKg : 20 + eIdx * 10;
      const loadKg = Number((baseLoad + cfg.progStep * 2.5).toFixed(1));
      const prescribedSets = Math.max(1, we.sets || 3);
      const performedSets =
        cfg.status === "PARTIALLY_COMPLETED" && eIdx === day.exercises.length - 1
          ? Math.max(1, prescribedSets - 1)
          : prescribedSets;
      const baseReps = parseInt(String(we.repsRange || "10"), 10) || 10;

      const exSess = await db.exerciseSession.create({
        data: {
          sessionId: createdSession.id,
          exerciseId: we.exerciseId,
          orderIndex: eIdx,
          exerciseNameSnapshot: we.exercise.namePt || we.exercise.nameEn,
          muscleGroupSnapshot: we.exercise.primaryMuscle.namePt,
          equipmentSnapshot: we.exercise.equipment.namePt,
          prescribedSets,
          prescribedReps: we.repsRange || "10-12",
          prescribedTargetLoadKg: baseLoad,
          lastLoadKgSnapshot: Math.max(0, loadKg - 2.5),
          prescribedRestSeconds: we.restSeconds || 60,
          status: performedSets >= prescribedSets ? "COMPLETED" : "IN_PROGRESS",
          completedAt: finishedAt,
        },
      });

      for (let sNum = 1; sNum <= performedSets; sNum++) {
        const reps = Math.max(6, baseReps + (sNum === 1 ? 1 : 0) + (cfg.progStep >= 2 ? 1 : 0));
        totalVolumeKg += loadKg * reps;
        await db.setLog.create({
          data: {
            exerciseSessionId: exSess.id,
            setNumber: sNum,
            reps,
            loadKg,
            completed: true,
            completedAt: new Date(startedAt.getTime() + (eIdx * 8 + sNum * 2) * 60 * 1000),
            restUsedSeconds: we.restSeconds || 60,
            clientMutationId: `${TAG}-set-${i + 1}-${eIdx + 1}-${sNum}`,
          },
        });
      }
    }

    await db.workoutSession.update({
      where: { id: createdSession.id },
      data: { totalVolumeKg: Number(totalVolumeKg.toFixed(1)) },
    });

    await db.workoutFeedback.create({
      data: {
        sessionId: createdSession.id,
        trainerId,
        studentId,
        perceivedEffort: cfg.effort,
        difficultyRating: cfg.rating,
        mood: cfg.mood,
        painReported: false,
        comment: cfg.note,
      },
    });
    seededWorkouts += 1;
  }

  // 2. Nutricionista demo + plano ativo com 4 refeições + 7 dias de logs + Café de hoje
  const nutriEmail = "nutri1@academia.dev";
  let nutriUser = await db.user.findUnique({
    where: { email: nutriEmail },
    include: { nutritionistProfile: true },
  });
  if (!nutriUser) {
    nutriUser = await db.user.create({
      data: {
        name: "Dra. Camila Duarte",
        email: nutriEmail,
        passwordHash: await hashPassword("Nutri@123456"),
        role: "NUTRITIONIST",
        lgpdConsentAt: new Date(),
        nutritionistProfile: {
          create: {
            crn: "CRN-3 48210",
            clinicName: "Clínica ApexFit Nutri",
            bio: "Nutrição esportiva e hipertrofia.",
            approvalStatus: "APPROVED",
          },
        },
      },
      include: { nutritionistProfile: true },
    });
  } else if (!nutriUser.nutritionistProfile) {
    const prof = await db.nutritionistProfile.create({
      data: {
        userId: nutriUser.id,
        crn: "CRN-3 48210",
        clinicName: "Clínica ApexFit Nutri",
        approvalStatus: "APPROVED",
      },
    });
    nutriUser = { ...nutriUser, nutritionistProfile: prof };
  }
  const nutriId = nutriUser.nutritionistProfile!.id;

  const existingNutriLink = await db.nutritionistPatient.findFirst({
    where: { nutritionistId: nutriId, studentId },
  });
  if (!existingNutriLink) {
    await db.nutritionistPatient.create({
      data: { nutritionistId: nutriId, studentId, status: "ACTIVE" },
    });
  }

  let mealPlan = await db.mealPlan.findFirst({
    where: { studentId, status: "PUBLISHED", name: "Plano Hipertrofia Equilibrada" },
    include: { meals: { orderBy: { orderIndex: "asc" } } },
  });
  if (!mealPlan) {
    mealPlan = await db.mealPlan.create({
      data: {
        nutritionistId: nutriId,
        studentId,
        name: "Plano Hipertrofia Equilibrada",
        goal: "Hipertrofia com controle energético e praticidade",
        status: "PUBLISHED",
        version: 1,
        validFrom: addDaysToLocalDate(today, -30),
        validUntil: addDaysToLocalDate(today, 60),
        generalGuidelines: "Priorize boa mastigação e distribua a água ao longo do dia.",
        publishedAt: new Date(),
        meals: {
          create: [
            {
              slotType: "BREAKFAST",
              title: "Café da manhã",
              scheduledTime: "07:30",
              orderIndex: 0,
              modality: "FIXED",
              notes: "Excelente combinação de proteínas e fibras para iniciar o dia.",
              configJson: {
                fixedItems: [
                  { name: "Ovos mexidos", grams: 150 },
                  { name: "Pão integral", grams: 60 },
                  { name: "Mamão papaia", grams: 120 },
                ],
              },
            },
            {
              slotType: "LUNCH",
              title: "Almoço",
              scheduledTime: "12:30",
              orderIndex: 1,
              modality: "FLEXIBLE_GROUPS",
              notes: "Monte sua combinação de carboidratos respeitando a soma de 100%.",
              configJson: {
                groups: [
                  {
                    id: "grp-carb-lunch",
                    label: "Base de carboidratos (soma = 100%)",
                    allowCombination: true,
                    maxChoices: 3,
                    options: [
                      { foodItemId: "demo-arroz", name: "Arroz integral cozido", equivalentPortionGrams: 180 },
                      { foodItemId: "demo-batata", name: "Batata-doce cozida", equivalentPortionGrams: 220 },
                      { foodItemId: "demo-macarrao", name: "Macarrão integral", equivalentPortionGrams: 170 },
                    ],
                  },
                ],
              },
            },
            {
              slotType: "AFTERNOON_SNACK",
              title: "Lanche da tarde",
              scheduledTime: "16:00",
              orderIndex: 2,
              modality: "MULTIPLE_OPTIONS",
              notes: "Escolha uma das opções práticas abaixo.",
              configJson: {
                options: [
                  {
                    id: "opt-iogurte",
                    name: "Opção 1 — Iogurte com frutas",
                    items: [
                      { name: "Iogurte natural proteico", grams: 170 },
                      { name: "Granola sem açúcar", grams: 30 },
                      { name: "Banana prata", grams: 80 },
                    ],
                  },
                  {
                    id: "opt-sanduiche",
                    name: "Opção 2 — Sanduíche natural",
                    items: [
                      { name: "Pão integral", grams: 60 },
                      { name: "Frango desfiado", grams: 90 },
                      { name: "Creme de ricota leve", grams: 25 },
                    ],
                  },
                ],
              },
            },
            {
              slotType: "DINNER",
              title: "Jantar",
              scheduledTime: "20:00",
              orderIndex: 3,
              modality: "FIXED",
              notes: "Refeição leve e nutritiva para boa recuperação noturna.",
              configJson: {
                fixedItems: [
                  { name: "Salmão grelhado", grams: 160 },
                  { name: "Batata-doce assada", grams: 150 },
                  { name: "Brócolis no vapor", grams: 100 },
                ],
              },
            },
          ],
        },
      },
      include: { meals: { orderBy: { orderIndex: "asc" } } },
    });
  }

  let seededMeals = 0;
  for (let daysAgo = 7; daysAgo >= 0; daysAgo--) {
    const localDate = addDaysToLocalDate(today, -daysAgo);
    const maxMeals = daysAgo === 0 ? 1 : daysAgo % 3 === 0 ? 3 : 4;
    for (let mIdx = 0; mIdx < maxMeals; mIdx++) {
      const meal = mealPlan.meals[mIdx];
      const mutId = `${TAG}-ml-${localDate}-${mIdx}`;
      const exists = await db.mealLog.findUnique({ where: { clientMutationId: mutId } });
      if (exists) continue;
      await db.mealLog.create({
        data: {
          studentId,
          mealPlanId: mealPlan.id,
          mealPlanMealId: meal.id,
          planVersion: mealPlan.version,
          mealTitleSnapshot: meal.title,
          localDate,
          loggedTime: meal.scheduledTime ?? "12:00",
          itemsJson: [{ name: "Refeição conforme plano", grams: 250 }],
          isPartial: false,
          clientMutationId: mutId,
        },
      });
      seededMeals += 1;
    }
  }

  // 3. Hidratação — 14 dias anteriores (sem duplicar hoje)
  await ensureHydrationGoal(studentId);
  let seededHydro = 0;
  const dailyVolumes = [2500, 2250, 2750, 2000, 2500, 2600, 1850, 2400, 2700, 2100, 2500, 2300, 2600, 2200];
  for (let daysAgo = 14; daysAgo >= 1; daysAgo--) {
    const localDate = addDaysToLocalDate(today, -daysAgo);
    const total = dailyVolumes[daysAgo % dailyVolumes.length];
    const parts = [Math.round(total * 0.4), Math.round(total * 0.35), total - Math.round(total * 0.4) - Math.round(total * 0.35)];
    const hours = [9, 14, 19];
    for (let p = 0; p < parts.length; p++) {
      const mutId = `${TAG}-hyd-${localDate}-${p}`;
      const exists = await db.hydrationLog.findUnique({ where: { clientMutationId: mutId } });
      if (exists) continue;
      await db.hydrationLog.create({
        data: {
          studentId,
          volumeMl: parts[p],
          containerLabel: p === 0 ? "Garrafa 1L" : "Copo grande",
          localDate,
          loggedAt: utcFromLocal(localDate, hours[p], 15),
          clientMutationId: mutId,
        },
      });
      seededHydro += 1;
    }
  }

  // 4. Corridas — 6 sessões concluídas nas últimas 3 semanas
  const runs = [
    { daysAgo: 20, km: 3.2, mins: 20, env: "TREADMILL" as const, rpe: 6, note: "Soltura leve na esteira." },
    { daysAgo: 16, km: 4.5, mins: 27, env: "STREET" as const, rpe: 7, note: "Ritmo constante no parque." },
    { daysAgo: 13, km: 5.0, mins: 29, env: "STREET" as const, rpe: 8, note: "Primeira marca de 5 km!" },
    { daysAgo: 9, km: 3.8, mins: 22, env: "TREADMILL" as const, rpe: 7, note: "Rodagem regenerativa." },
    { daysAgo: 6, km: 5.4, mins: 31, env: "STREET" as const, rpe: 8, note: "Evolução boa no pace." },
    { daysAgo: 2, km: 6.2, mins: 35, env: "STREET" as const, rpe: 8, note: "Longão da semana concluído." },
  ];
  let seededRuns = 0;
  for (let i = 0; i < runs.length; i++) {
    const r = runs[i];
    const uuid = `${TAG}-run-${i + 1}`;
    const exists = await db.runningSession.findUnique({ where: { clientSessionUuid: uuid } });
    if (exists) continue;
    const localDate = addDaysToLocalDate(today, -r.daysAgo);
    const startedAt = utcFromLocal(localDate, 7, 0);
    const durationSeconds = r.mins * 60;
    await db.runningSession.create({
      data: {
        trainerId,
        studentId,
        localDate,
        environment: r.env,
        workoutType: "CONTINUOUS",
        dataSource: "MANUAL_LOG",
        status: "COMPLETED",
        distanceKm: r.km,
        durationSeconds,
        activeDurationSeconds: durationSeconds,
        startedAt,
        finishedAt: new Date(startedAt.getTime() + durationSeconds * 1000),
        rpe: r.rpe,
        notes: r.note,
        clientSessionUuid: uuid,
      },
    });
    seededRuns += 1;
  }

  // 5. Check-ins diários e sono — últimos 9 dias (hoje fica pendente para testar interação!)
  let seededCheckIns = 0;
  for (let daysAgo = 9; daysAgo >= 1; daysAgo--) {
    const localDate = addDaysToLocalDate(today, -daysAgo);
    const exists = await db.dailyCheckIn.findUnique({
      where: { studentId_localDate: { studentId, localDate } },
    });
    if (exists) continue;
    await db.dailyCheckIn.create({
      data: {
        studentId,
        localDate,
        mood: daysAgo % 3 === 0 ? 5 : 4,
        energyLevel: daysAgo % 4 === 0 ? 3 : 4,
        sleepQuality: daysAgo % 2 === 0 ? 4 : 5,
        sleepHours: daysAgo % 3 === 0 ? 8 : 7.5,
        fatigueLevel: daysAgo % 3 === 0 ? 2 : 3,
        muscleRecovery: daysAgo % 2 === 0 ? 4 : 3,
        motivationLevel: 4,
        notes: daysAgo === 1 ? "Dormi bem e pronto para a semana." : null,
        shareWithTrainer: true,
        clientMutationId: `${TAG}-ci-${localDate}`,
      },
    });
    seededCheckIns += 1;
  }

  // 6. Duas avaliações físicas publicadas (30 dias atrás e 2 dias atrás)
  const assessments = [
    {
      daysAgo: 30,
      version: 1,
      weightKg: 81.4,
      heightCm: 178,
      bmi: 25.7,
      bf: 17.8,
      lean: 66.9,
      chest: 101,
      waist: 86,
      arm: 36.5,
      thigh: 57.5,
      notes: "Avaliação inicial — foco em ganho de massa magra.",
    },
    {
      daysAgo: 2,
      version: 2,
      weightKg: 82.1,
      heightCm: 178,
      bmi: 25.9,
      bf: 16.4,
      lean: 68.6,
      chest: 103,
      waist: 84,
      arm: 37.8,
      thigh: 59,
      notes: "Ótima evolução em 30 dias: +1,7 kg de massa magra e -2 cm de cintura.",
    },
  ];
  let seededAssessments = 0;
  for (const a of assessments) {
    const assessmentDate = addDaysToLocalDate(today, -a.daysAgo);
    const exists = await db.physicalAssessment.findFirst({
      where: { studentId, assessmentDate, version: a.version },
    });
    if (exists) continue;
    await db.physicalAssessment.create({
      data: {
        trainerId,
        studentId,
        version: a.version,
        status: "PUBLISHED",
        assessmentDate,
        nextAssessmentDate: addDaysToLocalDate(today, 28),
        weightKg: a.weightKg,
        heightCm: a.heightCm,
        bmi: a.bmi,
        goal: "Hipertrofia e recomposição corporal",
        notes: a.notes,
        methodology: "Pollock 7 dobras",
        measurementsJson: {
          chestCm: a.chest,
          waistCm: a.waist,
          armRightCm: a.arm,
          thighRightCm: a.thigh,
        },
        compositionJson: {
          bodyFatPct: a.bf,
          leanMassKg: a.lean,
        },
        publishedAt: utcFromLocal(assessmentDate, 10, 0),
      },
    });
    seededAssessments += 1;
  }

  // 7. Hábitos pessoais na rotina (1 hoje pendente + 2 passados concluídos)
  const existingHabits = await db.routineScheduledItem.count({
    where: { studentId, type: "HABIT" },
  });
  if (existingHabits === 0) {
    await db.routineScheduledItem.createMany({
      data: [
        {
          studentId,
          type: "HABIT",
          title: "Mobilidade de ombros 10 min",
          description: "Aquecimento leve antes do treino superior",
          scheduledDate: today,
          scheduledTime: "17:45",
          status: "PENDING",
        },
        {
          studentId,
          type: "HABIT",
          title: "Alongamento posterior 10 min",
          scheduledDate: addDaysToLocalDate(today, -1),
          scheduledTime: "21:00",
          status: "COMPLETED",
          completedAt: utcFromLocal(addDaysToLocalDate(today, -1), 21, 10),
        },
        {
          studentId,
          type: "HABIT",
          title: "Caminhada leve 20 min",
          scheduledDate: addDaysToLocalDate(today, -3),
          scheduledTime: "07:30",
          status: "COMPLETED",
          completedAt: utcFromLocal(addDaysToLocalDate(today, -3), 7, 50),
        },
      ],
    });
  }

  // 8. Lembretes ativos iniciais (Hidratação, Sono e Almoço vinculado ao plano)
  const existingReminders = await db.routineReminder.count({ where: { studentId } });
  if (existingReminders === 0) {
    await createRoutineReminder(userId, studentId, {
      activityType: "HYDRATION",
      title: "Pausa para água!",
      scheduleMode: "INTERVAL",
      intervalMinutes: 60,
      windowStartTime: "08:00",
      windowEndTime: "20:00",
      recurrence: "DAILY",
    });
    await createRoutineReminder(userId, studentId, {
      activityType: "SLEEP",
      title: "Hora de dormir",
      scheduleMode: "FIXED_TIMES",
      times: ["22:30"],
      recurrence: "DAILY",
      allowDuringQuietHours: true,
    });
    const lunch = mealPlan.meals.find((m) => m.slotType === "LUNCH");
    if (lunch) {
      await createRoutineReminder(userId, studentId, {
        activityType: "MEAL",
        targetRefType: "MEAL_PLAN_MEAL",
        targetRefId: lunch.id,
        title: `Lembrete: ${lunch.title}`,
        message: "Está na hora do seu almoço. Confira seu prato.",
        scheduleMode: "FIXED_TIMES",
        times: [lunch.scheduledTime || "12:30"],
        recurrence: "DAILY",
      });
    }
  }

  // 9. Recalcular gamificação real (XP, nível, medalhas e streak)
  await evaluateStudentGamification(studentId, { notify: false });

  console.log(
    JSON.stringify(
      {
        ok: true,
        student: "aluno1@academia.dev",
        nutritionist: "nutri1@academia.dev (Nutri@123456)",
        seededWorkouts,
        seededMeals,
        seededHydro,
        seededRuns,
        seededCheckIns,
        seededAssessments,
      },
      null,
      2,
    ),
  );
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("[SEED_DEMO_HISTORIES_ERROR]", err);
    process.exit(1);
  });
