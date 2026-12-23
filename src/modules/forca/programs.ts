import { db } from "@/lib/db";

/** RASCUNHO: o personal revisa e publica. Fontes e limites em docs/MODULO_FORCA.md. */
interface ProgramExercise {
  slug: string;
  sets: number;
  reps: string;
  rest: number;
}
export interface ForcaProgram {
  key: "START" | "MAINTAIN" | "HOME";
  name: string;
  summary: string;
  effort: string;
  days: Array<{ label: string; name: string; exercises: ProgramExercise[] }>;
}

const ex = (slug: string, sets: number, reps: string, rest: number): ProgramExercise => ({
  slug,
  sets,
  reps,
  rest,
});

const START_DAY: ProgramExercise[] = [
  ex("leg-press-45", 2, "10-12", 90),
  ex("puxada-frontal-aberta", 2, "10-12", 90),
  ex("supino-inclinado-halteres", 2, "10-12", 90),
  ex("mesa-flexora", 2, "10-12", 60),
  ex("remada-baixa-triangulo", 2, "10-12", 60),
  ex("prancha-abdominal", 2, "20-30s", 60),
];
const HOME_DAY: ProgramExercise[] = [
  ex("forca-sentar-levantar-cadeira", 3, "10-15", 60),
  ex("forca-flexao-parede", 3, "8-12", 60),
  ex("forca-remada-elastico", 3, "10-15", 60),
  ex("forca-elevacao-quadril", 3, "10-15", 60),
  ex("prancha-abdominal", 2, "20-30s", 60),
];

export const FORCA_PROGRAMS: ForcaProgram[] = [
  {
    key: "START",
    name: "Força: começando",
    summary: "2 vezes por semana, corpo inteiro. Para quem não treina ou está voltando.",
    effort: "Pare cada série com 3 repetições de sobra.",
    days: [
      { label: "A", name: "Corpo inteiro 1", exercises: START_DAY },
      { label: "B", name: "Corpo inteiro 2", exercises: START_DAY },
    ],
  },
  {
    key: "MAINTAIN",
    name: "Força: mantendo",
    summary: "3 vezes por semana, poucos exercícios. É o modelo principal.",
    effort: "Pare cada série com 2 repetições de sobra.",
    days: [
      {
        label: "A",
        name: "Força",
        exercises: [
          ex("agachamento-livre-barra", 3, "6-8", 120),
          ex("supino-reto-barra", 3, "6-8", 120),
          ex("remada-curvada-barra", 3, "6-8", 90),
          ex("mesa-flexora", 2, "10", 90),
        ],
      },
      {
        label: "B",
        name: "Volume",
        exercises: [
          ex("leg-press-45", 3, "8-10", 120),
          ex("desenvolvimento-halteres", 3, "8-10", 120),
          ex("puxada-frontal-aberta", 3, "8-10", 90),
          ex("prancha-abdominal", 2, "30s", 60),
        ],
      },
      {
        label: "C",
        name: "Leve",
        exercises: [
          ex("agachamento-livre-barra", 2, "8-10", 120),
          ex("supino-inclinado-halteres", 2, "8-10", 120),
          ex("remada-baixa-triangulo", 2, "8-10", 90),
          ex("mesa-flexora", 2, "10", 90),
        ],
      },
    ],
  },
  {
    key: "HOME",
    name: "Força: em casa",
    summary: "3 vezes por semana, com cadeira, parede e elástico.",
    effort: "Pare cada série com 2 a 3 repetições de sobra.",
    days: ["A", "B", "C"].map((label) => ({
      label,
      name: "Corpo inteiro em casa",
      exercises: HOME_DAY,
    })),
  },
];

const HOME_EXERCISES = [
  {
    slug: "forca-sentar-levantar-cadeira",
    namePt: "Sentar e Levantar da Cadeira",
    nameEn: "Chair Sit-to-Stand",
    muscle: "quadriceps",
    equipment: "peso-corporal",
    steps: [
      "Encoste a cadeira na parede e sente na ponta, com os pés na largura do quadril.",
      "Incline o tronco à frente e levante sem usar as mãos, se conseguir.",
      "Sente devagar, controlando a descida.",
    ],
  },
  {
    slug: "forca-flexao-parede",
    namePt: "Flexão na Parede ou no Banco",
    nameEn: "Incline Push-up",
    muscle: "peito",
    equipment: "peso-corporal",
    steps: [
      "Apoie as mãos na parede ou em um banco firme, um pouco além da largura dos ombros.",
      "Desça o peito em direção ao apoio, com o corpo reto.",
      "Empurre até esticar os braços.",
    ],
  },
  {
    slug: "forca-remada-elastico",
    namePt: "Remada com Elástico",
    nameEn: "Band Row",
    muscle: "costas",
    equipment: "elastico",
    steps: [
      "Prenda o elástico em um ponto firme, na altura do umbigo.",
      "Puxe os cotovelos para trás, aproximando as escápulas.",
      "Volte devagar, sem soltar a tensão.",
    ],
  },
  {
    slug: "forca-elevacao-quadril",
    namePt: "Elevação de Quadril no Chão",
    nameEn: "Glute Bridge",
    muscle: "gluteos",
    equipment: "peso-corporal",
    steps: [
      "Deite de costas, com os joelhos dobrados e os pés no chão.",
      "Eleve o quadril até alinhar joelhos, quadril e ombros.",
      "Desça devagar.",
    ],
  },
];

async function ensureHomeExercises() {
  const slugs = HOME_EXERCISES.map((e) => e.slug);
  if ((await db.exercise.count({ where: { slug: { in: slugs } } })) === slugs.length) return;
  await db.equipment.upsert({
    where: { slug: "elastico" },
    update: {},
    create: { slug: "elastico", namePt: "Elástico", nameEn: "Resistance Band" },
  });
  const [muscles, equipment] = await Promise.all([
    db.muscleGroup.findMany(),
    db.equipment.findMany(),
  ]);
  for (const e of HOME_EXERCISES) {
    const muscle = muscles.find((m) => m.slug === e.muscle);
    const gear = equipment.find((g) => g.slug === e.equipment);
    if (!muscle || !gear) continue;
    await db.exercise.upsert({
      where: { slug: e.slug },
      update: {},
      create: {
        slug: e.slug,
        namePt: e.namePt,
        nameEn: e.nameEn,
        primaryMuscleId: muscle.id,
        equipmentId: gear.id,
        instructionStepsPt: e.steps,
        difficulty: "BEGINNER",
      },
    });
  }
}

/** Converte o modelo em dias de ficha com os exercícios do banco. */
export async function buildProgramDays(program: ForcaProgram) {
  if (program.key === "HOME") await ensureHomeExercises();
  const slugs = [...new Set(program.days.flatMap((d) => d.exercises.map((e) => e.slug)))];
  const rows = await db.exercise.findMany({
    where: { slug: { in: slugs }, isActive: true },
    select: { id: true, slug: true },
  });
  const missing = slugs.filter((slug) => !rows.some((r) => r.slug === slug));
  if (missing.length > 0) return { days: null, missing };
  const days = program.days.map((d) => ({
    label: d.label,
    name: d.name,
    notes: `Rascunho para revisão do personal. ${program.effort}`,
    exercises: d.exercises.map((e) => ({
      exerciseId: rows.find((r) => r.slug === e.slug)!.id,
      sets: e.sets,
      repsRange: e.reps,
      restSeconds: e.rest,
      notes: program.effort,
    })),
  }));
  return { days, missing: [] };
}
