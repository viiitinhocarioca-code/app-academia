// Normalização, tradução PT-BR e apelidos populares de academias brasileiras
// para os registros importados do dataset hasaneyldrm/exercises-dataset (licença MIT para dados e textos).

export interface NormalizedMuscleGroup {
  slug: string;
  namePt: string;
  nameEn: string;
  category: string;
}

export interface NormalizedEquipment {
  slug: string;
  namePt: string;
  nameEn: string;
}

const TARGET_TO_MUSCLE_PT: Record<string, string> = {
  pectorals: "Peitoral",
  lats: "Latíssimo do Dorso",
  "upper back": "Parte Superior das Costas",
  traps: "Trapézio",
  spine: "Eretores da Espinha",
  quads: "Quadríceps",
  hamstrings: "Posteriores de Coxa",
  glutes: "Glúteos",
  adductors: "Adutores",
  abductors: "Abdutores",
  calves: "Panturrilha",
  delts: "Deltóides",
  biceps: "Bíceps",
  triceps: "Tríceps",
  forearms: "Antebraço",
  abs: "Abdômen",
  serratus: "Serrátil Anterior",
  "serratus anterior": "Serrátil Anterior",
  "cardiovascular system": "Sistema Cardiovascular",
  levator: "Elevador da Escápula",
  "levator scapulae": "Elevador da Escápula",
  rotator: "Manguito Rotador",
  "rotator cuff": "Manguito Rotador",
  "hip flexors": "Flexores do Quadril",
  "lower back": "Lombar",
  obliques: "Oblíquos",
  neck: "Pescoço",
  wrist: "Punho",
  ankles: "Tornozelos",
};

const EQUIPMENT_MAP: Record<string, NormalizedEquipment> = {
  barbell: { slug: "barra", namePt: "Barra Livre", nameEn: "Barbell" },
  "olympic barbell": { slug: "barra", namePt: "Barra Livre", nameEn: "Olympic Barbell" },
  "ez barbell": { slug: "barra-w", namePt: "Barra W", nameEn: "EZ Barbell" },
  "trap bar": { slug: "barra-hexagonal", namePt: "Barra Hexagonal", nameEn: "Trap Bar" },
  dumbbell: { slug: "halteres", namePt: "Halteres", nameEn: "Dumbbell" },
  cable: { slug: "polia", namePt: "Polia / Cabo", nameEn: "Cable" },
  "leverage machine": { slug: "maquina", namePt: "Máquina Articulada", nameEn: "Leverage Machine" },
  "sled machine": { slug: "maquina", namePt: "Máquina / Trenó", nameEn: "Sled Machine" },
  "smith machine": { slug: "smith", namePt: "Smith Machine", nameEn: "Smith Machine" },
  machine: { slug: "maquina", namePt: "Máquina", nameEn: "Machine" },
  "body weight": { slug: "peso-corporal", namePt: "Peso Corporal", nameEn: "Body Weight" },
  assisted: { slug: "assistido", namePt: "Aparelho Assistido", nameEn: "Assisted" },
  weighted: { slug: "sobrecarga", namePt: "Com Sobrecarga", nameEn: "Weighted" },
  kettlebell: { slug: "kettlebell", namePt: "Kettlebell", nameEn: "Kettlebell" },
  band: { slug: "elastico", namePt: "Elástico / Faixa", nameEn: "Band" },
  "resistance band": { slug: "elastico", namePt: "Elástico / Faixa", nameEn: "Resistance Band" },
  "medicine ball": { slug: "bola", namePt: "Medicine Ball", nameEn: "Medicine Ball" },
  "stability ball": { slug: "bola", namePt: "Bola Suíça", nameEn: "Stability Ball" },
  "bosu ball": { slug: "bola", namePt: "Bosu", nameEn: "Bosu Ball" },
  roller: { slug: "rolo", namePt: "Rolo Abdominal / Liberação", nameEn: "Roller" },
  "wheel roller": { slug: "roda-abdominal", namePt: "Roda Abdominal", nameEn: "Wheel Roller" },
  rope: { slug: "corda", namePt: "Corda", nameEn: "Rope" },
  "elliptical machine": { slug: "cardio", namePt: "Elíptico", nameEn: "Elliptical Machine" },
  "stationary bike": { slug: "cardio", namePt: "Bicicleta Ergométrica", nameEn: "Stationary Bike" },
  "stepmill machine": { slug: "cardio", namePt: "Escada Ergométrica", nameEn: "Stepmill Machine" },
  "upper body ergometer": { slug: "cardio", namePt: "Ergômetro de Braços", nameEn: "Upper Body Ergometer" },
  skierg: { slug: "cardio", namePt: "SkiErg", nameEn: "SkiErg" },
  hammer: { slug: "martelo", namePt: "Marreta / Hammer", nameEn: "Hammer" },
  tire: { slug: "pneu", namePt: "Pneu", nameEn: "Tire" },
};

export function normalizeMuscleGroup(
  bodyPart: string,
  target: string,
): NormalizedMuscleGroup {
  const bp = bodyPart.trim().toLowerCase();
  const tgt = target.trim().toLowerCase();

  if (bp === "chest") {
    return { slug: "peito", namePt: "Peito", nameEn: "Chest", category: "Superior" };
  }
  if (bp === "back") {
    return { slug: "costas", namePt: "Costas", nameEn: "Back", category: "Superior" };
  }
  if (bp === "shoulders") {
    return { slug: "ombros", namePt: "Ombros", nameEn: "Shoulders", category: "Superior" };
  }
  if (bp === "upper arms") {
    if (tgt.includes("tricep")) {
      return { slug: "triceps", namePt: "Tríceps", nameEn: "Triceps", category: "Braços" };
    }
    return { slug: "biceps", namePt: "Bíceps", nameEn: "Biceps", category: "Braços" };
  }
  if (bp === "lower arms") {
    return { slug: "antebraco", namePt: "Antebraço", nameEn: "Forearms", category: "Braços" };
  }
  if (bp === "upper legs") {
    if (tgt.includes("glute")) {
      return { slug: "gluteos", namePt: "Glúteos", nameEn: "Glutes", category: "Inferior" };
    }
    if (tgt.includes("hamstring")) {
      return { slug: "posteriores", namePt: "Posteriores de Coxa", nameEn: "Hamstrings", category: "Inferior" };
    }
    return { slug: "quadriceps", namePt: "Quadríceps", nameEn: "Quadriceps", category: "Inferior" };
  }
  if (bp === "lower legs") {
    return { slug: "panturrilha", namePt: "Panturrilha", nameEn: "Calves", category: "Inferior" };
  }
  if (bp === "waist") {
    return { slug: "abdomen", namePt: "Abdômen e Core", nameEn: "Abs & Core", category: "Core" };
  }
  if (bp === "cardio") {
    return { slug: "cardio", namePt: "Cardiorrespiratório", nameEn: "Cardio", category: "Cardio" };
  }
  if (bp === "neck") {
    return { slug: "pescoco", namePt: "Pescoço e Trapézio", nameEn: "Neck", category: "Superior" };
  }

  return {
    slug: slugify(bp || "geral"),
    namePt: capitalize(translateToken(bp)),
    nameEn: capitalize(bp),
    category: "Geral",
  };
}

export function normalizeEquipment(equipment: string): NormalizedEquipment {
  const key = equipment.trim().toLowerCase();
  if (EQUIPMENT_MAP[key]) {
    return EQUIPMENT_MAP[key];
  }
  return {
    slug: slugify(key || "outros"),
    namePt: capitalize(translateToken(key)),
    nameEn: capitalize(key),
  };
}

export function translateMuscleTerm(term: string): string {
  const k = term.trim().toLowerCase();
  return TARGET_TO_MUSCLE_PT[k] ?? capitalize(translateToken(k));
}

// Dicionário curado para os exercícios mais populares das academias brasileiras + apelidos de busca
interface CuratedEntry {
  namePt: string;
  aliases: string[];
}

const CURATED_EXERCISES: Record<string, CuratedEntry> = {
  "barbell bench press": {
    namePt: "Supino Reto com Barra",
    aliases: ["supino reto", "supino livre", "supino barra", "supino horizontal"],
  },
  "barbell incline bench press": {
    namePt: "Supino Inclinado com Barra",
    aliases: ["supino inclinado", "supino 45", "supino superior"],
  },
  "barbell decline bench press": {
    namePt: "Supino Declinado com Barra",
    aliases: ["supino declinado", "supino canadá"],
  },
  "dumbbell bench press": {
    namePt: "Supino Reto com Halteres",
    aliases: ["supino halter", "supino com halteres"],
  },
  "dumbbell incline bench press": {
    namePt: "Supino Inclinado com Halteres",
    aliases: ["supino inclinado halter", "supino 30 graus"],
  },
  "dumbbell fly": {
    namePt: "Crucifixo Reto com Halteres",
    aliases: ["crucifixo halter", "crucifixo reto", "abertura peito"],
  },
  "dumbbell incline fly": {
    namePt: "Crucifixo Inclinado com Halteres",
    aliases: ["crucifixo inclinado", "crucifixo 45"],
  },
  "cable standing fly": {
    namePt: "Crucifixo na Polia em Pé",
    aliases: ["crossover", "cross over", "polia cruzada", "crucifixo no cross"],
  },
  "cable crossover": {
    namePt: "Crucifixo na Polia Cruzada (Crossover)",
    aliases: ["crossover", "cross over", "voador cabo"],
  },
  "lever chest press": {
    namePt: "Supino na Máquina Articulada",
    aliases: ["supino máquina", "chest press", "supino articulado"],
  },
  "lever seated fly": {
    namePt: "Voador / Peck Deck",
    aliases: ["peck deck", "voador", "pec deck", "crucifixo máquina"],
  },
  "push-up": {
    namePt: "Flexão de Braços",
    aliases: ["flexão", "apoio no solo", "marinheiro"],
  },
  "chest dip": {
    namePt: "Paralelas para Peitoral",
    aliases: ["mergulho nas paralelas", "paralela peito", "dips"],
  },
  "cable pulldown": {
    namePt: "Puxada Frontal na Polia",
    aliases: ["puxada frente", "pulley frente", "puxador alto", "lat pulldown"],
  },
  "cable wide grip lat pulldown": {
    namePt: "Puxada Frontal Aberta na Polia",
    aliases: ["puxada aberta", "pulley aberto", "puxador frente"],
  },
  "pull-up": {
    namePt: "Barra Fixa Pronada",
    aliases: ["barra fixa", "pull up", "barra costas"],
  },
  "chin-up": {
    namePt: "Barra Fixa Supinada",
    aliases: ["barra supinada", "chin up", "barra bíceps"],
  },
  "barbell bent over row": {
    namePt: "Remada Curvada com Barra",
    aliases: ["remada curvada", "remada pronada", "remada livre"],
  },
  "dumbbell bent over row": {
    namePt: "Remada Unilateral com Halter (Serrote)",
    aliases: ["serrote", "remada serrote", "remada unilateral"],
  },
  "dumbbell one arm bent-over row": {
    namePt: "Remada Unilateral com Halter (Serrote)",
    aliases: ["serrote", "remada serrote", "remada cavalinho halter"],
  },
  "cable seated row": {
    namePt: "Remada Baixa Sentada na Polia",
    aliases: ["remada baixa", "remada triângulo", "pulley baixo", "remada sentada"],
  },
  "barbell deadlift": {
    namePt: "Levantamento Terra com Barra",
    aliases: ["terra", "levantamento terra", "deadlift"],
  },
  "barbell romanian deadlift": {
    namePt: "Stiff / Terra Romeno com Barra",
    aliases: ["stiff", "terra romeno", "rdl"],
  },
  "barbell straight leg deadlift": {
    namePt: "Stiff com Barra",
    aliases: ["stiff", "posterior barra"],
  },
  "barbell full squat": {
    namePt: "Agachamento Livre com Barra",
    aliases: ["agachamento livre", "agachamento barra", "squat"],
  },
  "barbell squat": {
    namePt: "Agachamento Livre com Barra",
    aliases: ["agachamento", "agachamento livre", "back squat"],
  },
  "barbell front squat": {
    namePt: "Agachamento Frontal com Barra",
    aliases: ["agachamento frontal", "front squat"],
  },
  "sled 45 leg press": {
    namePt: "Leg Press 45°",
    aliases: ["leg press", "leg 45", "prensa de pernas"],
  },
  "lever leg extension": {
    namePt: "Cadeira Extensora",
    aliases: ["extensora", "cadeira extensora", "extensão de joelhos"],
  },
  "lever lying leg curl": {
    namePt: "Mesa Flexora",
    aliases: ["mesa flexora", "flexora deitada", "flexão de joelhos"],
  },
  "lever seated leg curl": {
    namePt: "Cadeira Flexora",
    aliases: ["cadeira flexora", "flexora sentada"],
  },
  "dumbbell lunge": {
    namePt: "Afundo / Passada com Halteres",
    aliases: ["afundo", "passada", "avanço"],
  },
  "barbell hip thrust": {
    namePt: "Elevação Pélvica com Barra",
    aliases: ["elevação pélvica", "hip thrust", "ponte glúteo"],
  },
  "smith machine calf raise": {
    namePt: "Panturrilha em Pé no Smith",
    aliases: ["panturrilha smith", "gêmeos em pé"],
  },
  "lever seated calf raise": {
    namePt: "Panturrilha Sentado (Gêmeos Sentado)",
    aliases: ["panturrilha sentada", "banco sóleo", "gêmeos sentado"],
  },
  "dumbbell shoulder press": {
    namePt: "Desenvolvimento com Halteres",
    aliases: ["desenvolvimento halter", "ombro halter", "shoulder press"],
  },
  "dumbbell seated shoulder press": {
    namePt: "Desenvolvimento Sentado com Halteres",
    aliases: ["desenvolvimento sentado", "desenvolvimento ombro"],
  },
  "barbell standing military press": {
    namePt: "Desenvolvimento Militar com Barra",
    aliases: ["desenvolvimento barra", "militar", "overhead press"],
  },
  "dumbbell lateral raise": {
    namePt: "Elevação Lateral com Halteres",
    aliases: ["elevação lateral", "abdução de ombros", "lateral halter"],
  },
  "dumbbell front raise": {
    namePt: "Elevação Frontal com Halteres",
    aliases: ["elevação frontal", "ombro frontal"],
  },
  "cable face pull": {
    namePt: "Face Pull na Polia",
    aliases: ["face pull", "crucifixo inverso polia", "posterior de ombro"],
  },
  "barbell curl": {
    namePt: "Rosca Direta com Barra",
    aliases: ["rosca direta", "rosca barra", "bíceps barra"],
  },
  "ez barbell curl": {
    namePt: "Rosca Direta com Barra W",
    aliases: ["rosca barra w", "rosca direta w"],
  },
  "dumbbell biceps curl": {
    namePt: "Rosca Alternada / Simultânea com Halteres",
    aliases: ["rosca alternada", "rosca halter", "bíceps halter"],
  },
  "dumbbell hammer curl": {
    namePt: "Rosca Martelo com Halteres",
    aliases: ["rosca martelo", "martelo halter"],
  },
  "dumbbell preacher curl": {
    namePt: "Rosca Scott com Halter",
    aliases: ["rosca scott", "banco scott"],
  },
  "cable pushdown": {
    namePt: "Tríceps Pulley na Polia",
    aliases: ["tríceps pulley", "tríceps barra", "tríceps polia"],
  },
  "cable rope pushdown": {
    namePt: "Tríceps Corda na Polia",
    aliases: ["tríceps corda", "corda polia"],
  },
  "ez barbell lying triceps extension": {
    namePt: "Tríceps Testa com Barra W",
    aliases: ["tríceps testa", "testa barra w", "francesa deitado"],
  },
  "dumbbell seated triceps extension": {
    namePt: "Tríceps Francês com Halter",
    aliases: ["tríceps francês", "francesa", "extensão acima da cabeça"],
  },
  "front plank": {
    namePt: "Prancha Abdominal Isométrica",
    aliases: ["prancha", "prancha isométrica", "plank"],
  },
  "crunch floor": {
    namePt: "Abdominal Supra no Solo",
    aliases: ["abdominal supra", "abdominal reto", "crunch"],
  },
  "hanging leg raise": {
    namePt: "Elevação de Pernas na Barra Fixa",
    aliases: ["abdominal infra barra", "elevação de pernas"],
  },
};

const WORD_REPLACEMENTS: Array<[RegExp, string]> = [
  [/\bbarbell\b/gi, "com barra"],
  [/\bez barbell\b/gi, "com barra W"],
  [/\bdumbbell\b/gi, "com halteres"],
  [/\bcable\b/gi, "na polia"],
  [/\blever\b/gi, "na máquina articulada"],
  [/\bsmith\b/gi, "no Smith"],
  [/\bsled\b/gi, "no leg press / trenó"],
  [/\bkettlebell\b/gi, "com kettlebell"],
  [/\bband\b/gi, "com elástico"],
  [/\bresistance band\b/gi, "com faixa elástica"],
  [/\bbody weight\b/gi, "com peso corporal"],
  [/\bmedicine ball\b/gi, "com medicine ball"],
  [/\bstability ball\b/gi, "na bola suíça"],
  [/\bbench press\b/gi, "supino"],
  [/\bincline\b/gi, "inclinado"],
  [/\bdecline\b/gi, "declinado"],
  [/\bseated\b/gi, "sentado"],
  [/\bstanding\b/gi, "em pé"],
  [/\blying\b/gi, "deitado"],
  [/\bbent-over\b/gi, "curvado"],
  [/\bbent over\b/gi, "curvado"],
  [/\bone arm\b/gi, "unilateral"],
  [/\bsingle leg\b/gi, "unilateral"],
  [/\bwide grip\b/gi, "pegada aberta"],
  [/\bclose grip\b/gi, "pegada fechada"],
  [/\breverse grip\b/gi, "pegada supinada"],
  [/\bneutral grip\b/gi, "pegada neutra"],
  [/\bunderhand\b/gi, "supinado"],
  [/\boverhand\b/gi, "pronado"],
  [/\boverhead\b/gi, "acima da cabeça"],
  [/\bpulldown\b/gi, "puxada"],
  [/\bpull-up\b/gi, "barra fixa"],
  [/\bchin-up\b/gi, "barra fixa supinada"],
  [/\brow\b/gi, "remada"],
  [/\bfly\b/gi, "crucifixo"],
  [/\bsquat\b/gi, "agachamento"],
  [/\bdeadlift\b/gi, "levantamento terra"],
  [/\blunge\b/gi, "afundo"],
  [/\bleg press\b/gi, "leg press"],
  [/\bleg extension\b/gi, "extensão de joelhos"],
  [/\bleg curl\b/gi, "flexão de joelhos"],
  [/\bcalf raise\b/gi, "elevação de panturrilha"],
  [/\bshoulder press\b/gi, "desenvolvimento"],
  [/\blateral raise\b/gi, "elevação lateral"],
  [/\bfront raise\b/gi, "elevação frontal"],
  [/\bshrug\b/gi, "encolhimento"],
  [/\bbiceps curl\b/gi, "rosca bíceps"],
  [/\bhammer curl\b/gi, "rosca martelo"],
  [/\bpreacher curl\b/gi, "rosca Scott"],
  [/\bcurl\b/gi, "rosca"],
  [/\bpushdown\b/gi, "extensão na polia"],
  [/\btriceps extension\b/gi, "extensão de tríceps"],
  [/\bpush-up\b/gi, "flexão de braços"],
  [/\bdip\b/gi, "mergulho"],
  [/\bplank\b/gi, "prancha"],
  [/\bcrunch\b/gi, "abdominal"],
  [/\braise\b/gi, "elevação"],
  [/\bextension\b/gi, "extensão"],
  [/\bflexion\b/gi, "flexão"],
  [/\bstretch\b/gi, "alongamento"],
  [/\btwist\b/gi, "rotação"],
  [/\bpress\b/gi, "desenvolvimento / pressão"],
];

function translateToken(input: string): string {
  let out = input.trim();
  for (const [pattern, replacement] of WORD_REPLACEMENTS) {
    out = out.replace(pattern, replacement);
  }
  return out.replace(/\s+/g, " ").trim();
}

export function translateExerciseName(
  nameEn: string,
  equipmentPt: string,
  targetPt: string,
): { namePt: string; aliases: string[] } {
  const key = nameEn.trim().toLowerCase();
  const curated = CURATED_EXERCISES[key];
  if (curated) {
    return {
      namePt: curated.namePt,
      aliases: Array.from(
        new Set([...curated.aliases, nameEn.toLowerCase(), targetPt.toLowerCase()]),
      ),
    };
  }

  // Tradução lexical estruturada preservando clareza em PT-BR
  let translated = translateToken(nameEn);
  translated = capitalize(translated);

  const aliases = Array.from(
    new Set(
      [
        nameEn.toLowerCase(),
        translated.toLowerCase(),
        `${translated.toLowerCase()} ${equipmentPt.toLowerCase()}`,
        targetPt.toLowerCase(),
      ].filter(Boolean),
    ),
  );

  return { namePt: translated, aliases };
}

const STEP_PHRASES: Array<[RegExp, string]> = [
  [/^Stand with your feet shoulder-width apart/i, "Fique em pé com os pés afastados na largura dos ombros"],
  [/^Lie flat on a bench/i, "Deite-se de costas em um banco plano"],
  [/^Lie down on/i, "Deite-se em"],
  [/^Sit on/i, "Sente-se em"],
  [/^Stand up straight/i, "Fique em pé com a postura ereta"],
  [/^Hold a barbell/i, "Segure a barra"],
  [/^Hold a dumbbell in each hand/i, "Segure um halter em cada mão"],
  [/^Grasp the bar/i, "Segure a barra"],
  [/^Keep your back straight/i, "Mantenha a coluna neutra e alinhada"],
  [/^Keep your elbows close to your/i, "Mantenha os cotovelos próximos ao"],
  [/^Slowly lower/i, "Desça lentamente"],
  [/^Lower the weight/i, "Abaixe a carga de forma controlada"],
  [/^Push the/i, "Empurre o peso"],
  [/^Pull the/i, "Puxe o peso"],
  [/^Exhale as you/i, "Expire enquanto realiza o esforço e"],
  [/^Inhale as you/i, "Inspire durante o retorno e"],
  [/^Pause for a moment at the top/i, "Faça uma breve pausa no ponto de contração máxima"],
  [/^Return to the starting position/i, "Retorne à posição inicial com controle"],
  [/^Repeat for the desired number of repetitions/i, "Repita pelo número de repetições prescrito"],
  [/\bstarting position\b/gi, "posição inicial"],
  [/\bshoulder-width apart\b/gi, "na largura dos ombros"],
  [/\bkeep your core tight\b/gi, "mantenha o abdômen contraído"],
  [/\bback straight\b/gi, "coluna ereta"],
  [/\bslowly\b/gi, "lentamente"],
  [/\brepetitions\b/gi, "repetições"],
  [/\binhale\b/gi, "inspire"],
  [/\bexhale\b/gi, "expire"],
  [/\belbows\b/gi, "cotovelos"],
  [/\bknees\b/gi, "joelhos"],
  [/\bshoulders\b/gi, "ombros"],
  [/\bchest\b/gi, "peito"],
  [/\bbarbell\b/gi, "barra"],
  [/\bdumbbell\b/gi, "halter"],
  [/\bhandle\b/gi, "pegador"],
  [/\bcable\b/gi, "cabo"],
];

export function translateInstructionSteps(stepsEn: string[]): string[] {
  return stepsEn.map((step) => {
    let out = step.trim();
    for (const [pattern, replacement] of STEP_PHRASES) {
      out = out.replace(pattern, replacement);
    }
    return out;
  });
}

export function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export function capitalize(text: string): string {
  if (!text) return "";
  return text.charAt(0).toUpperCase() + text.slice(1);
}
