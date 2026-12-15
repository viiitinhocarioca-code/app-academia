import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { hashPassword } from "../src/lib/crypto";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL não configurada para executar o seed.");
}

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log("Iniciando seed de desenvolvimento...");

  // 1. Grupos Musculares
  const muscleGroupsData = [
    { slug: "peito", namePt: "Peito", nameEn: "Chest", category: "Superior" },
    { slug: "costas", namePt: "Costas", nameEn: "Back", category: "Superior" },
    { slug: "quadriceps", namePt: "Quadríceps", nameEn: "Quadriceps", category: "Inferior" },
    { slug: "posteriores", namePt: "Posteriores de Coxa", nameEn: "Hamstrings", category: "Inferior" },
    { slug: "ombros", namePt: "Ombros", nameEn: "Shoulders", category: "Superior" },
    { slug: "biceps", namePt: "Bíceps", nameEn: "Biceps", category: "Braços" },
    { slug: "triceps", namePt: "Tríceps", nameEn: "Triceps", category: "Braços" },
    { slug: "gluteos", namePt: "Glúteos", nameEn: "Glutes", category: "Inferior" },
    { slug: "panturrilha", namePt: "Panturrilha", nameEn: "Calves", category: "Inferior" },
    { slug: "abdomen", namePt: "Abdômen e Core", nameEn: "Abs & Core", category: "Core" },
  ];

  const muscles: Record<string, string> = {};
  for (const m of muscleGroupsData) {
    const rec = await prisma.muscleGroup.upsert({
      where: { slug: m.slug },
      update: { namePt: m.namePt, nameEn: m.nameEn, category: m.category },
      create: m,
    });
    muscles[m.slug] = rec.id;
  }

  // 2. Equipamentos
  const equipmentsData = [
    { slug: "barra", namePt: "Barra Livre", nameEn: "Barbell" },
    { slug: "halteres", namePt: "Halteres", nameEn: "Dumbbells" },
    { slug: "maquina", namePt: "Máquina Articulada", nameEn: "Machine" },
    { slug: "polia", namePt: "Polia / Cabo", nameEn: "Cable" },
    { slug: "peso-corporal", namePt: "Peso Corporal", nameEn: "Bodyweight" },
    { slug: "banco", namePt: "Banco / Peso Livre", nameEn: "Bench" },
  ];

  const equipments: Record<string, string> = {};
  for (const eq of equipmentsData) {
    const rec = await prisma.equipment.upsert({
      where: { slug: eq.slug },
      update: { namePt: eq.namePt, nameEn: eq.nameEn },
      create: eq,
    });
    equipments[eq.slug] = rec.id;
  }

  // 3. Biblioteca Inicial de 15 Exercícios
  const exercisesData = [
    {
      slug: "supino-reto-barra",
      namePt: "Supino Reto com Barra",
      nameEn: "Barbell Bench Press",
      muscle: "peito",
      equipment: "barra",
      difficulty: "INTERMEDIATE" as const,
      instructions:
        "Deite no banco com os pés firmes no chão, segure a barra na largura dos ombros, desça até tocar levemente o meio do peito e empurre de forma controlada.",
      tips: "Mantenha as escápulas retraídas e os cotovelos a aproximadamente 45° do tronco.",
      hasMedia: true,
    },
    {
      slug: "supino-inclinado-halteres",
      namePt: "Supino Inclinado com Halteres",
      nameEn: "Incline Dumbbell Bench Press",
      muscle: "peito",
      equipment: "halteres",
      difficulty: "INTERMEDIATE" as const,
      instructions:
        "No banco inclinado a 30°, empurre os halteres acima do peitoral superior mantendo punhos neutros e controle excêntrico.",
      tips: "Evite bater os halteres no topo para manter tensão constante.",
      hasMedia: true,
    },
    {
      slug: "crucifixo-polia-cruzada",
      namePt: "Crucifixo na Polia Cruzada",
      nameEn: "Cable Crossover Fly",
      muscle: "peito",
      equipment: "polia",
      difficulty: "BEGINNER" as const,
      instructions:
        "Dê um passo à frente, flexione levemente os cotovelos e una as mãos à frente do peito contraindo o peitoral.",
      tips: "Mantenha o tronco estável sem balançar a lombar.",
      hasMedia: false,
    },
    {
      slug: "puxada-frontal-aberta",
      namePt: "Puxada Frontal Aberta na Polia",
      nameEn: "Wide-Grip Lat Pulldown",
      muscle: "costas",
      equipment: "polia",
      difficulty: "BEGINNER" as const,
      instructions:
        "Segure a barra além da largura dos ombros, puxe em direção à parte superior do peito levando os cotovelos para baixo.",
      tips: "Inicie o movimento deprimindo as escápulas antes de flexionar os braços.",
      hasMedia: true,
    },
    {
      slug: "remada-curvada-barra",
      namePt: "Remada Curvada com Barra",
      nameEn: "Bent-Over Barbell Row",
      muscle: "costas",
      equipment: "barra",
      difficulty: "ADVANCED" as const,
      instructions:
        "Com o tronco inclinado a cerca de 45° e coluna neutra, puxe a barra em direção ao umbigo.",
      tips: "Ative o abdômen e evite arredondar a lombar.",
      hasMedia: false,
    },
    {
      slug: "remada-baixa-triangulo",
      namePt: "Remada Baixa com Triângulo",
      nameEn: "Seated Cable Row",
      muscle: "costas",
      equipment: "polia",
      difficulty: "BEGINNER" as const,
      instructions:
        "Sentado com joelhos semiflexionados, puxe o triângulo até a linha do abdômen fechando as escápulas.",
      tips: "Controle o retorno sem perder a postura ereta.",
      hasMedia: false,
    },
    {
      slug: "agachamento-livre-barra",
      namePt: "Agachamento Livre com Barra",
      nameEn: "Barbell Back Squat",
      muscle: "quadriceps",
      equipment: "barra",
      difficulty: "ADVANCED" as const,
      instructions:
        "Posicione a barra no trapézio, desça flexionando quadril e joelhos até a paralela mantendo os calcanhares no solo.",
      tips: "Empurre os joelhos levemente para fora acompanhando a linha dos pés.",
      hasMedia: true,
    },
    {
      slug: "leg-press-45",
      namePt: "Leg Press 45°",
      nameEn: "45-Degree Leg Press",
      muscle: "quadriceps",
      equipment: "maquina",
      difficulty: "BEGINNER" as const,
      instructions:
        "Apoie toda a lombar no encosto, pés na plataforma na largura dos ombros e empurre sem hiperestender os joelhos.",
      tips: "Não deixe o quadril descolar do banco no final da descida.",
      hasMedia: false,
    },
    {
      slug: "cadeira-extensora",
      namePt: "Cadeira Extensora",
      nameEn: "Leg Extension Machine",
      muscle: "quadriceps",
      equipment: "maquina",
      difficulty: "BEGINNER" as const,
      instructions:
        "Ajuste o rolo acima dos tornozelos, estenda completamente os joelhos segurando 1 segundo no topo.",
      tips: "Segure as manoplas laterais para estabilizar o quadril.",
      hasMedia: true,
    },
    {
      slug: "mesa-flexora",
      namePt: "Mesa Flexora",
      nameEn: "Lying Leg Curl",
      muscle: "posteriores",
      equipment: "maquina",
      difficulty: "BEGINNER" as const,
      instructions:
        "Deitado de bruços, flexione os joelhos trazendo o rolo em direção aos glúteos sem levantar o quadril.",
      tips: "Controle a fase excêntrica em 2 a 3 segundos.",
      hasMedia: false,
    },
    {
      slug: "desenvolvimento-halteres",
      namePt: "Desenvolvimento com Halteres",
      nameEn: "Seated Dumbbell Shoulder Press",
      muscle: "ombros",
      equipment: "halteres",
      difficulty: "INTERMEDIATE" as const,
      instructions:
        "Sentado no banco a 90°, empurre os halteres acima da cabeça mantendo o core contraído.",
      tips: "Não arqueie excessivamente a lombar no topo.",
      hasMedia: true,
    },
    {
      slug: "elevacao-lateral-halteres",
      namePt: "Elevação Lateral com Halteres",
      nameEn: "Dumbbell Lateral Raise",
      muscle: "ombros",
      equipment: "halteres",
      difficulty: "BEGINNER" as const,
      instructions:
        "Eleve os braços lateralmente até a altura dos ombros com cotovelos levemente flexionados.",
      tips: "Conduza o movimento pelos cotovelos, evitando encolher o trapézio.",
      hasMedia: false,
    },
    {
      slug: "rosca-direta-barra",
      namePt: "Rosca Direta com Barra",
      nameEn: "Barbell Bicep Curl",
      muscle: "biceps",
      equipment: "barra",
      difficulty: "BEGINNER" as const,
      instructions:
        "Com cotovelos fixos ao lado do tronco, flexione os braços trazendo a barra até a altura do peito.",
      tips: "Evite impulsionar com o quadril.",
      hasMedia: true,
    },
    {
      slug: "triceps-corda-polia",
      namePt: "Tríceps Corda na Polia",
      nameEn: "Cable Triceps Rope Pushdown",
      muscle: "triceps",
      equipment: "polia",
      difficulty: "BEGINNER" as const,
      instructions:
        "Cotovelos colados ao corpo, estenda completamente os braços abrindo as pontas da corda no final.",
      tips: "Mantenha os ombros baixos durante todo o movimento.",
      hasMedia: true,
    },
    {
      slug: "prancha-abdominal",
      namePt: "Prancha Abdominal Isométrica",
      nameEn: "Forearm Plank",
      muscle: "abdomen",
      equipment: "peso-corporal",
      difficulty: "BEGINNER" as const,
      instructions:
        "Apoie os antebraços e pontas dos pés no solo formando uma linha reta da cabeça aos calcanhares.",
      tips: "Contraia glúteos e abdômen evitando queda do quadril.",
      hasMedia: false,
    },
  ];

  const exerciseMap: Record<string, string> = {};
  for (const ex of exercisesData) {
    const rec = await prisma.exercise.upsert({
      where: { slug: ex.slug },
      update: {
        namePt: ex.namePt,
        nameEn: ex.nameEn,
        primaryMuscleId: muscles[ex.muscle],
        equipmentId: equipments[ex.equipment],
        instructions: ex.instructions,
        tips: ex.tips,
        difficulty: ex.difficulty,
      },
      create: {
        slug: ex.slug,
        namePt: ex.namePt,
        nameEn: ex.nameEn,
        primaryMuscleId: muscles[ex.muscle],
        equipmentId: equipments[ex.equipment],
        instructions: ex.instructions,
        tips: ex.tips,
        difficulty: ex.difficulty,
      },
    });
    exerciseMap[ex.slug] = rec.id;

    const existingMedia = await prisma.exerciseMedia.count({
      where: { exerciseId: rec.id },
    });
    if (existingMedia === 0) {
      await prisma.exerciseMedia.create({
        data: {
          exerciseId: rec.id,
          type: ex.hasMedia ? "ANIMATION" : "IMAGE",
          url: ex.hasMedia
            ? `/media/exercises/${ex.slug}-demo.webp`
            : `/media/exercises/placeholder.svg`,
          sourceName: "ApexFit Seed",
          sourceLicense: "Pendente de geração original",
          isDistributable: false,
          licenseStatus: "PENDING",
          reviewStatus: "PENDING",
          isPrimary: true,
          referenceUrls: [],
        },
      });
    }
  }

  // 4. Usuários (Admin, 2 Personais independentes e 3 Alunos)
  const adminPass = await hashPassword("Admin@123456");
  const trainerPass = await hashPassword("Personal@123456");
  const studentPass = await hashPassword("Aluno@123456");
  const now = new Date();

  await prisma.user.upsert({
    where: { email: "admin@academia.dev" },
    update: {},
    create: {
      email: "admin@academia.dev",
      passwordHash: adminPass,
      name: "Administrador Plataforma",
      role: "ADMIN",
      isActive: true,
      lgpdConsentAt: now,
    },
  });

  const p1User = await prisma.user.upsert({
    where: { email: "personal1@academia.dev" },
    update: {},
    create: {
      email: "personal1@academia.dev",
      passwordHash: trainerPass,
      name: "Rafael Mendes",
      role: "TRAINER",
      isActive: true,
      lgpdConsentAt: now,
      trainerProfile: {
        create: {
          cref: "CREF 014892-G/SP",
          brandName: "RM Performance",
          bio: "Especialista em hipertrofia, periodização de força e biomecânica aplicada.",
        },
      },
    },
    include: { trainerProfile: true },
  });

  const p2User = await prisma.user.upsert({
    where: { email: "personal2@academia.dev" },
    update: {},
    create: {
      email: "personal2@academia.dev",
      passwordHash: trainerPass,
      name: "Camila Duarte",
      role: "TRAINER",
      isActive: true,
      lgpdConsentAt: now,
      trainerProfile: {
        create: {
          cref: "CREF 029411-G/RJ",
          brandName: "Studio CD",
          bio: "Treinamento funcional e condicionamento físico.",
        },
      },
    },
    include: { trainerProfile: true },
  });

  const a1User = await prisma.user.upsert({
    where: { email: "aluno1@academia.dev" },
    update: {},
    create: {
      email: "aluno1@academia.dev",
      passwordHash: studentPass,
      name: "Lucas Ferreira",
      role: "STUDENT",
      isActive: true,
      lgpdConsentAt: now,
      studentProfile: {
        create: {
          heightCm: 178,
          weightKg: 79.4,
          goal: "Hipertrofia e recomposição corporal",
        },
      },
    },
    include: { studentProfile: true },
  });

  const a2User = await prisma.user.upsert({
    where: { email: "aluno2@academia.dev" },
    update: {},
    create: {
      email: "aluno2@academia.dev",
      passwordHash: studentPass,
      name: "Mariana Costa",
      role: "STUDENT",
      isActive: true,
      lgpdConsentAt: now,
      studentProfile: {
        create: {
          heightCm: 165,
          weightKg: 61.2,
          goal: "Ganho de força em membros inferiores",
        },
      },
    },
    include: { studentProfile: true },
  });

  const a3User = await prisma.user.upsert({
    where: { email: "aluno3@academia.dev" },
    update: {},
    create: {
      email: "aluno3@academia.dev",
      passwordHash: studentPass,
      name: "Bruno Almeida",
      role: "STUDENT",
      isActive: true,
      lgpdConsentAt: now,
      studentProfile: {
        create: {
          heightCm: 181,
          weightKg: 86.0,
          goal: "Condicionamento e redução de percentual de gordura",
        },
      },
    },
    include: { studentProfile: true },
  });

  const trainer1Id = p1User.trainerProfile!.id;
  const trainer2Id = p2User.trainerProfile!.id;
  const student1Id = a1User.studentProfile!.id;
  const student2Id = a2User.studentProfile!.id;
  const student3Id = a3User.studentProfile!.id;

  // Vínculos Multitenant
  await prisma.trainerStudent.upsert({
    where: { trainerId_studentId: { trainerId: trainer1Id, studentId: student1Id } },
    update: { status: "ACTIVE" },
    create: { trainerId: trainer1Id, studentId: student1Id, status: "ACTIVE" },
  });
  await prisma.trainerStudent.upsert({
    where: { trainerId_studentId: { trainerId: trainer1Id, studentId: student2Id } },
    update: { status: "ACTIVE" },
    create: { trainerId: trainer1Id, studentId: student2Id, status: "ACTIVE" },
  });
  await prisma.trainerStudent.upsert({
    where: { trainerId_studentId: { trainerId: trainer2Id, studentId: student3Id } },
    update: { status: "ACTIVE" },
    create: { trainerId: trainer2Id, studentId: student3Id, status: "ACTIVE" },
  });

  // 5. Template e Plano ABC para o Aluno 1 (apenas se ainda não existir)
  const existingPlans = await prisma.workoutPlan.count({
    where: { trainerId: trainer1Id, studentId: student1Id },
  });

  if (existingPlans === 0) {
    const template = await prisma.workoutTemplate.create({
      data: {
        trainerId: trainer1Id,
        name: "Hipertrofia ABC Intermediário",
        description: "Divisão clássica em 3 dias focando progressão de carga.",
        goal: "Hipertrofia",
        level: "Intermediário",
        daysPerWeek: 3,
        structureJson: { split: ["A - Peito e Tríceps", "B - Costas e Bíceps", "C - Pernas e Ombros"] },
      },
    });

    const plan = await prisma.workoutPlan.create({
      data: {
        trainerId: trainer1Id,
        studentId: student1Id,
        templateId: template.id,
        name: "Protocolo Hipertrofia ABC",
        goal: "Hipertrofia e progressão de força",
        status: "PUBLISHED",
        publishedAt: now,
        version: 1,
        isActive: true,
        days: {
          create: [
            {
              label: "Treino A",
              name: "Peito, Ombro Anterior e Tríceps",
              dayOfWeek: "Segunda / Quinta",
              orderIndex: 0,
              notes: "Cadência 2-0-1-0 nas séries principais.",
              exercises: {
                create: [
                  {
                    exerciseId: exerciseMap["supino-reto-barra"],
                    orderIndex: 0,
                    sets: 4,
                    repsRange: "8-10",
                    targetLoadKg: 70,
                    restSeconds: 90,
                    rpeTarget: 8,
                    notes: "Pausa breve na base do movimento.",
                  },
                  {
                    exerciseId: exerciseMap["supino-inclinado-halteres"],
                    orderIndex: 1,
                    sets: 3,
                    repsRange: "10-12",
                    targetLoadKg: 26,
                    restSeconds: 75,
                    rpeTarget: 8,
                  },
                  {
                    exerciseId: exerciseMap["crucifixo-polia-cruzada"],
                    orderIndex: 2,
                    sets: 3,
                    repsRange: "12-15",
                    targetLoadKg: 15,
                    restSeconds: 60,
                    rpeTarget: 8.5,
                  },
                  {
                    exerciseId: exerciseMap["triceps-corda-polia"],
                    orderIndex: 3,
                    sets: 3,
                    repsRange: "12-15",
                    targetLoadKg: 25,
                    restSeconds: 60,
                    rpeTarget: 9,
                  },
                ],
              },
            },
            {
              label: "Treino B",
              name: "Costas e Bíceps",
              dayOfWeek: "Terça / Sexta",
              orderIndex: 1,
              exercises: {
                create: [
                  {
                    exerciseId: exerciseMap["puxada-frontal-aberta"],
                    orderIndex: 0,
                    sets: 4,
                    repsRange: "8-12",
                    targetLoadKg: 55,
                    restSeconds: 90,
                  },
                  {
                    exerciseId: exerciseMap["remada-curvada-barra"],
                    orderIndex: 1,
                    sets: 4,
                    repsRange: "8-10",
                    targetLoadKg: 60,
                    restSeconds: 90,
                  },
                  {
                    exerciseId: exerciseMap["remada-baixa-triangulo"],
                    orderIndex: 2,
                    sets: 3,
                    repsRange: "10-12",
                    targetLoadKg: 50,
                    restSeconds: 75,
                  },
                  {
                    exerciseId: exerciseMap["rosca-direta-barra"],
                    orderIndex: 3,
                    sets: 3,
                    repsRange: "10-12",
                    targetLoadKg: 28,
                    restSeconds: 60,
                  },
                ],
              },
            },
            {
              label: "Treino C",
              name: "Pernas e Ombros",
              dayOfWeek: "Quarta / Sábado",
              orderIndex: 2,
              exercises: {
                create: [
                  {
                    exerciseId: exerciseMap["agachamento-livre-barra"],
                    orderIndex: 0,
                    sets: 4,
                    repsRange: "6-8",
                    targetLoadKg: 90,
                    restSeconds: 120,
                  },
                  {
                    exerciseId: exerciseMap["leg-press-45"],
                    orderIndex: 1,
                    sets: 3,
                    repsRange: "10-12",
                    targetLoadKg: 180,
                    restSeconds: 90,
                  },
                  {
                    exerciseId: exerciseMap["mesa-flexora"],
                    orderIndex: 2,
                    sets: 3,
                    repsRange: "10-12",
                    targetLoadKg: 45,
                    restSeconds: 75,
                  },
                  {
                    exerciseId: exerciseMap["desenvolvimento-halteres"],
                    orderIndex: 3,
                    sets: 3,
                    repsRange: "8-10",
                    targetLoadKg: 22,
                    restSeconds: 75,
                  },
                ],
              },
            },
          ],
        },
      },
      include: {
        days: {
          orderBy: { orderIndex: "asc" },
          include: {
            exercises: {
              orderBy: { orderIndex: "asc" },
              include: {
                exercise: {
                  include: { primaryMuscle: true, equipment: true },
                },
              },
            },
          },
        },
      },
    });

    // Criar 2 sessões históricas concluídas com snapshot imutável
    const dayA = plan.days[0];
    const dayB = plan.days[1];

    const session1Start = new Date(Date.now() - 4 * 24 * 60 * 60 * 1000);
    const session1End = new Date(session1Start.getTime() + 52 * 60 * 1000);

    await prisma.workoutSession.create({
      data: {
        trainerId: trainer1Id,
        studentId: student1Id,
        planId: plan.id,
        dayId: dayA.id,
        planVersion: 1,
        status: "COMPLETED",
        startedAt: session1Start,
        finishedAt: session1End,
        durationSeconds: 52 * 60,
        totalVolumeKg: 4680,
        prescriptionSnapshot: {
          planName: plan.name,
          planVersion: 1,
          dayLabel: dayA.label,
          dayName: dayA.name,
          exercises: dayA.exercises.map((item) => ({
            namePt: item.exercise.namePt,
            sets: item.sets,
            repsRange: item.repsRange,
            targetLoadKg: item.targetLoadKg,
          })),
        },
        exercises: {
          create: dayA.exercises.map((item) => ({
            exerciseId: item.exerciseId,
            exerciseNameSnapshot: item.exercise.namePt,
            muscleGroupSnapshot: item.exercise.primaryMuscle.namePt,
            equipmentSnapshot: item.exercise.equipment.namePt,
            orderIndex: item.orderIndex,
            prescribedSets: item.sets,
            prescribedReps: item.repsRange,
            prescribedTargetLoadKg: item.targetLoadKg,
            prescribedRestSeconds: item.restSeconds,
            status: "COMPLETED",
            sets: {
              create: Array.from({ length: item.sets }, (_, idx) => ({
                setNumber: idx + 1,
                reps: 10,
                loadKg: item.targetLoadKg ?? 20,
                rpe: 8,
                completed: true,
              })),
            },
          })),
        },
        feedback: {
          create: {
            trainerId: trainer1Id,
            studentId: student1Id,
            perceivedEffort: 8,
            mood: "Forte",
            painReported: false,
            comment: "Supino subiu muito bem na última série.",
          },
        },
      },
    });

    const session2Start = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
    const session2End = new Date(session2Start.getTime() + 48 * 60 * 1000);

    await prisma.workoutSession.create({
      data: {
        trainerId: trainer1Id,
        studentId: student1Id,
        planId: plan.id,
        dayId: dayB.id,
        planVersion: 1,
        status: "COMPLETED",
        startedAt: session2Start,
        finishedAt: session2End,
        durationSeconds: 48 * 60,
        totalVolumeKg: 5120,
        prescriptionSnapshot: {
          planName: plan.name,
          planVersion: 1,
          dayLabel: dayB.label,
          dayName: dayB.name,
          exercises: dayB.exercises.map((item) => ({
            namePt: item.exercise.namePt,
            sets: item.sets,
            repsRange: item.repsRange,
            targetLoadKg: item.targetLoadKg,
          })),
        },
        exercises: {
          create: dayB.exercises.map((item) => ({
            exerciseId: item.exerciseId,
            exerciseNameSnapshot: item.exercise.namePt,
            muscleGroupSnapshot: item.exercise.primaryMuscle.namePt,
            equipmentSnapshot: item.exercise.equipment.namePt,
            orderIndex: item.orderIndex,
            prescribedSets: item.sets,
            prescribedReps: item.repsRange,
            prescribedTargetLoadKg: item.targetLoadKg,
            prescribedRestSeconds: item.restSeconds,
            status: "COMPLETED",
            sets: {
              create: Array.from({ length: item.sets }, (_, idx) => ({
                setNumber: idx + 1,
                reps: 10,
                loadKg: item.targetLoadKg ?? 30,
                rpe: 8,
                completed: true,
              })),
            },
          })),
        },
        feedback: {
          create: {
            trainerId: trainer1Id,
            studentId: student1Id,
            perceivedEffort: 7,
            mood: "Energizado",
            painReported: false,
            comment: "Boa conexão dorsal na remada.",
          },
        },
      },
    });
  }

  console.log("Seed concluído com sucesso!");
}

main()
  .catch((err) => {
    console.error("Erro ao rodar seed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
