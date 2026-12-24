export type ExerciseCoverSlug =
  | "supino-reto-barra"
  | "supino-inclinado-halteres"
  | "crucifixo-polia-cruzada"
  | "triceps-corda-polia"
  | "puxada-frontal-aberta"
  | "remada-curvada-barra"
  | "remada-baixa-triangulo"
  | "rosca-direta-barra"
  | "agachamento-livre-barra"
  | "leg-press-45"
  | "mesa-flexora"
  | "desenvolvimento-halteres"
  | "flexao-lateral-45"
  | "kettlebell-windmill"
  | "cadeira-extensora"
  | "elevacao-lateral-halteres"
  | "prancha-abdominal"
  | "levantamento-terra-barra"
  | "stiff-barra"
  | "afundo-halteres"
  | "flexao-bracos"
  | "crucifixo-reto-halteres"
  | "rosca-martelo-halteres"
  | "barra-fixa-pronada"
  | "triceps-testa-barra"
  | "rosca-scott-barra"
  | "remada-unilateral-halter"
  | "rosca-concentrada-halter"
  | "panturrilha-sentado-maquina"
  | "cadeira-flexora"
  | "paralelas-peitoral"
  | "encolhimento-halteres"
  | "elevacao-pernas-barra-fixa";

export interface HeroBackdropAsset {
  basePath: "/detalhes-treino-assets/fundos" | "/treinos-assets/fundos";
  name:
    | "cabecalho-supino"
    | "banco-regulavel"
    | "estacao-polia"
    | "leg-press-45"
    | "academia";
}

export interface WorkoutDetailExercise {
  id: string;
  exerciseId: string;
  name: string;
  englishName: string;
  muscleGroup: string;
  equipment: string;
  sets: number;
  repsRange: string;
  targetLoadKg: number | null;
  restSeconds: number;
  notes: string | null;
  instructions: string[];
  hasAuthorizedMedia?: boolean;
  mediaUrl?: string | null;
}

export interface WorkoutDetailDay {
  id: string;
  label: string;
  name: string;
  notes: string | null;
  activeSessionId: string | null;
  planId: string;
  planName: string;
  planVersion: number;
  trainerName: string;
  exercises: WorkoutDetailExercise[];
}

/**
 * Mapeamento exato por ID estável do catálogo (verificado no PostgreSQL).
 * Nunca associar ilustrações por índice, letra A/B/C ou grupo muscular isolado.
 */
export const EXERCISE_COVER_BY_ID: Readonly<Record<string, ExerciseCoverSlug>> = {
  // Base (4/4)
  cmxo57ja7000gjgohcv2sp2wc: "supino-reto-barra",
  cmxo57jay000ijgohd9uxhb5i: "supino-inclinado-halteres",
  cmxo57jb8000kjgoh2wmkx5r8: "crucifixo-polia-cruzada",
  cmxo57jdw0016jgohcxm43on6: "triceps-corda-polia",
  // Lote 01 (10/10)
  cmxo57jbi000mjgoh2rytxiwu: "puxada-frontal-aberta",
  cmxo57jbt000ojgohhrn0dnem: "remada-curvada-barra",
  cmxo57jc1000qjgohwck4zhep: "remada-baixa-triangulo",
  cmxo57jdp0014jgohud2bonxh: "rosca-direta-barra",
  cmxo57jca000sjgoh36cs1vq0: "agachamento-livre-barra",
  cmxo57jck000ujgohvyv53rei: "leg-press-45",
  cmxo57jd3000yjgohwc90l3kv: "mesa-flexora",
  cmxo57jdb0010jgoh2oed8qsm: "desenvolvimento-halteres",
  cmxo5u1cv0003igoh7fos22kv: "flexao-lateral-45",
  cmxo5u88d01ewigohtuo9soaq: "kettlebell-windmill",
  // Lote 02 (10/10)
  cmxo57jcu000wjgohuukdlkyn: "cadeira-extensora",
  cmxo57jdi0012jgohknvwm80r: "elevacao-lateral-halteres",
  cmxo57je50018jgohzrecw8me: "prancha-abdominal",
  cmxo5u29j0064igoh2mkmcz8u: "levantamento-terra-barra",
  cmxo5u2sv00aaigohr8m9shjn: "stiff-barra",
  cmxo5u5fm00v1igohe9gvgsqz: "afundo-halteres",
  cmxo5u9c101neigoh4z895fgu: "flexao-bracos",
  cmxo5u52m00sbigohy33twhrf: "crucifixo-reto-halteres",
  cmxo5u9b001n6igohhf812tdh: "barra-fixa-pronada",
  cmxo5u54a00spigohwny3k9sq: "rosca-martelo-halteres",
  // Lote 03 (9/10)
  cmxo5u2jw008eigohszjaqtfv: "triceps-testa-barra",
  cmxo5u2n10092igohmvitlc3h: "rosca-scott-barra",
  cmxo5u5o500wnigohgcandzdn: "remada-unilateral-halter",
  cmxo5u4yg00rdigoh7sgv5z4t: "rosca-concentrada-halter",
  cmxo5u8oq01ieigohpzsof6h7: "panturrilha-sentado-maquina",
  cmxo5u8r001iwigoh9c2q7z4m: "cadeira-flexora",
  cmxo5u4jm00o5igohuqcc6bzh: "paralelas-peitoral",
  cmxo5u6jz012jigohfd0epetz: "encolhimento-halteres",
  cmxo5u7mn01adigoh3r8p4hz6: "elevacao-pernas-barra-fixa",
};

function normalizeToken(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const EXACT_NAME_EQUIPMENT_COVERS: ReadonlyArray<{
  nameNorm: string;
  equipmentKeywords: ReadonlyArray<string>;
  slug: ExerciseCoverSlug;
}> = [
  {
    nameNorm: "supino reto com barra",
    equipmentKeywords: ["barra"],
    slug: "supino-reto-barra",
  },
  {
    nameNorm: "supino inclinado com halteres",
    equipmentKeywords: ["halter"],
    slug: "supino-inclinado-halteres",
  },
  {
    nameNorm: "crucifixo na polia cruzada",
    equipmentKeywords: ["polia", "cabo"],
    slug: "crucifixo-polia-cruzada",
  },
  {
    nameNorm: "triceps corda na polia",
    equipmentKeywords: ["polia", "cabo"],
    slug: "triceps-corda-polia",
  },
  {
    nameNorm: "puxada frontal aberta na polia",
    equipmentKeywords: ["polia", "cabo"],
    slug: "puxada-frontal-aberta",
  },
  {
    nameNorm: "remada curvada com barra",
    equipmentKeywords: ["barra"],
    slug: "remada-curvada-barra",
  },
  {
    nameNorm: "remada baixa com triangulo",
    equipmentKeywords: ["polia", "cabo"],
    slug: "remada-baixa-triangulo",
  },
  {
    nameNorm: "rosca direta com barra",
    equipmentKeywords: ["barra"],
    slug: "rosca-direta-barra",
  },
  {
    nameNorm: "leg press 45",
    equipmentKeywords: ["maquina", "leg"],
    slug: "leg-press-45",
  },
  {
    nameNorm: "agachamento livre com barra",
    equipmentKeywords: ["barra"],
    slug: "agachamento-livre-barra",
  },
  {
    nameNorm: "mesa flexora",
    equipmentKeywords: ["maquina"],
    slug: "mesa-flexora",
  },
  {
    nameNorm: "desenvolvimento com halteres",
    equipmentKeywords: ["halter"],
    slug: "desenvolvimento-halteres",
  },
  {
    nameNorm: "45 lateral bend",
    equipmentKeywords: ["peso corporal", "banco"],
    slug: "flexao-lateral-45",
  },
  {
    nameNorm: "windmill com kettlebell",
    equipmentKeywords: ["kettlebell"],
    slug: "kettlebell-windmill",
  },
  {
    nameNorm: "cadeira extensora",
    equipmentKeywords: ["maquina"],
    slug: "cadeira-extensora",
  },
  {
    nameNorm: "elevacao lateral com halteres",
    equipmentKeywords: ["halter"],
    slug: "elevacao-lateral-halteres",
  },
  {
    nameNorm: "prancha abdominal isometrica",
    equipmentKeywords: ["peso corporal"],
    slug: "prancha-abdominal",
  },
  {
    nameNorm: "levantamento terra com barra",
    equipmentKeywords: ["barra"],
    slug: "levantamento-terra-barra",
  },
  {
    nameNorm: "stiff terra romeno com barra",
    equipmentKeywords: ["barra"],
    slug: "stiff-barra",
  },
  {
    nameNorm: "afundo passada com halteres",
    equipmentKeywords: ["halter"],
    slug: "afundo-halteres",
  },
  {
    nameNorm: "flexao de bracos",
    equipmentKeywords: ["peso corporal"],
    slug: "flexao-bracos",
  },
  {
    nameNorm: "crucifixo reto com halteres",
    equipmentKeywords: ["halter"],
    slug: "crucifixo-reto-halteres",
  },
  {
    nameNorm: "rosca martelo com halteres",
    equipmentKeywords: ["halter"],
    slug: "rosca-martelo-halteres",
  },
  {
    nameNorm: "barra fixa pronada",
    equipmentKeywords: ["peso corporal"],
    slug: "barra-fixa-pronada",
  },
  {
    nameNorm: "triceps testa deitado triceps extension com barra",
    equipmentKeywords: ["barra"],
    slug: "triceps-testa-barra",
  },
  {
    nameNorm: "rosca scott com barra",
    equipmentKeywords: ["barra"],
    slug: "rosca-scott-barra",
  },
  {
    nameNorm: "remada unilateral com halter serrote",
    equipmentKeywords: ["halter"],
    slug: "remada-unilateral-halter",
  },
  {
    nameNorm: "rosca concentrada com halteres",
    equipmentKeywords: ["halter"],
    slug: "rosca-concentrada-halter",
  },
  {
    nameNorm: "panturrilha sentado gemeos sentado",
    equipmentKeywords: ["maquina"],
    slug: "panturrilha-sentado-maquina",
  },
  {
    nameNorm: "cadeira flexora",
    equipmentKeywords: ["maquina"],
    slug: "cadeira-flexora",
  },
  {
    nameNorm: "paralelas para peitoral",
    equipmentKeywords: ["peso corporal"],
    slug: "paralelas-peitoral",
  },
  {
    nameNorm: "encolhimento de ombros com halteres",
    equipmentKeywords: ["halter"],
    slug: "encolhimento-halteres",
  },
  {
    nameNorm: "elevacao de pernas na barra fixa",
    equipmentKeywords: ["peso corporal"],
    slug: "elevacao-pernas-barra-fixa",
  },
];

/**
 * Resolve a ilustração de identificação visual para um exercício específico.
 * Prioriza o ID estável do catálogo; só aceita fallback por correspondência EXATA
 * de nome normalizado + equipamento compatível. Caso contrário, retorna null
 * para renderização neutra (sem exibir movimento incorreto).
 */
export function resolveExerciseCover(exercise: {
  exerciseId: string;
  name: string;
  equipment: string;
}): ExerciseCoverSlug | null {
  const byId = EXERCISE_COVER_BY_ID[exercise.exerciseId];
  if (byId) return byId;

  const nameNorm = normalizeToken(exercise.name);
  const eqNorm = normalizeToken(exercise.equipment);

  for (const candidate of EXACT_NAME_EQUIPMENT_COVERS) {
    if (
      nameNorm === candidate.nameNorm &&
      candidate.equipmentKeywords.some((kw) => eqNorm.includes(kw))
    ) {
      return candidate.slug;
    }
  }

  return null;
}

const BACKDROP_RULES: ReadonlyArray<{
  key: "banco-regulavel" | "estacao-polia" | "leg-press-45";
  regex: RegExp;
}> = [
  {
    key: "banco-regulavel",
    regex:
      /peit|peitoral|chest|supino|crucifixo|fly|tr[ií]ceps|empurr|push|banco|bench|ombro anterior|deltoide anterior/i,
  },
  {
    key: "estacao-polia",
    regex:
      /costa|dorsal|back|lat|b[ií]ceps|puxad|remad|polia|cabo|cable|pull|barra fixa|pulldown|row|trap[eé]zio/i,
  },
  {
    key: "leg-press-45",
    regex:
      /perna|leg|quadr[ií]ceps|posterior|isquio|gl[uú]teo|panturrilh|coxa|agachament|squat|extensor|flexor|stiff|afundo|passada|lower|inferior/i,
  },
];

/**
 * Seleciona a fotografia do cabeçalho hero com base nos grupos musculares,
 * equipamentos e nomes reais da divisão/exercícios — nunca pela letra A/B/C.
 */
export function resolveDetailHeroBackdrop(day: {
  name: string;
  exercises: Array<{ name: string; muscleGroup: string; equipment: string }>;
}): HeroBackdropAsset {
  const scores: Record<"banco-regulavel" | "estacao-polia" | "leg-press-45", number> = {
    "banco-regulavel": 0,
    "estacao-polia": 0,
    "leg-press-45": 0,
  };

  const addWeight = (text: string, weight: number) => {
    if (!text) return;
    for (const rule of BACKDROP_RULES) {
      if (rule.regex.test(text)) {
        scores[rule.key] += weight;
      }
    }
  };

  addWeight(day.name, 3);
  for (const ex of day.exercises) {
    addWeight(ex.muscleGroup, 3);
    addWeight(ex.equipment, 2);
    addWeight(ex.name, 1);
  }

  const ranked = (
    Object.entries(scores) as Array<
      ["banco-regulavel" | "estacao-polia" | "leg-press-45", number]
    >
  ).sort((a, b) => b[1] - a[1]);

  const [best, second] = ranked;
  if (!best || best[1] <= 0 || (second && best[1] <= second[1])) {
    return { basePath: "/treinos-assets/fundos", name: "academia" };
  }

  if (best[0] === "banco-regulavel") {
    const combined = [
      day.name,
      ...day.exercises.map((e) => `${e.name} ${e.muscleGroup} ${e.equipment}`),
    ].join(" ");
    if (/supino|barra|peito|peitoral/i.test(combined)) {
      return {
        basePath: "/detalhes-treino-assets/fundos",
        name: "cabecalho-supino",
      };
    }
    return { basePath: "/treinos-assets/fundos", name: "banco-regulavel" };
  }

  if (best[0] === "estacao-polia") {
    return { basePath: "/treinos-assets/fundos", name: "estacao-polia" };
  }

  return { basePath: "/treinos-assets/fundos", name: "leg-press-45" };
}

/**
 * Separa um passo instrucional no formato "Rótulo: texto detalhado" para destaque visual.
 */
export function formatInstructionStep(step: string): {
  label: string | null;
  body: string;
} {
  const trimmed = step.trim();
  const idx = trimmed.indexOf(":");
  if (idx > 2 && idx <= 44) {
    const label = trimmed.slice(0, idx).trim();
    const body = trimmed.slice(idx + 1).trim();
    if (body.length > 0) {
      return { label, body };
    }
  }
  return { label: null, body: trimmed };
}

/**
 * Soma o total real de séries prescritas ignorando valores inválidos/negativos.
 */
export function calculateTotalPrescribedSets(
  exercises: Array<{ sets: number }>,
): number {
  return exercises.reduce((sum, ex) => {
    const count = Number.isFinite(ex.sets) && ex.sets > 0 ? Math.floor(ex.sets) : 0;
    return sum + count;
  }, 0);
}
