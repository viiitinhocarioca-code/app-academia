// Normalização, tradução sintática PT-BR e apelidos populares de academias brasileiras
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
    namePt: capitalize(translateRawTokens(bp)),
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
    namePt: capitalize(translateRawTokens(key)),
    nameEn: capitalize(key),
  };
}

export function translateMuscleTerm(term: string): string {
  const k = term.trim().toLowerCase();
  return TARGET_TO_MUSCLE_PT[k] ?? capitalize(translateRawTokens(k));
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
  "barbell close-grip bench press": {
    namePt: "Supino Pegada Fechada com Barra",
    aliases: ["supino fechado", "supino tríceps", "close grip bench press"],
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

// Prefixos de equipamento extraídos do início para posicionar naturalmente no fim em PT-BR
const LEADING_EQUIPMENT_PHRASES: Array<[RegExp, string]> = [
  [/^ez barbell\b/i, "com Barra W"],
  [/^olympic barbell\b/i, "com Barra Olímpica"],
  [/^trap bar\b/i, "com Barra Hexagonal"],
  [/^barbell\b/i, "com Barra"],
  [/^dumbbell\b/i, "com Halteres"],
  [/^kettlebell\b/i, "com Kettlebell"],
  [/^cable\b/i, "na Polia"],
  [/^smith machine\b/i, "no Smith"],
  [/^smith\b/i, "no Smith"],
  [/^lever\b/i, "na Máquina Articulada"],
  [/^sled\b/i, "no Trenó / Leg Press"],
  [/^resistance band\b/i, "com Faixa Elástica"],
  [/^band\b/i, "com Elástico"],
  [/^medicine ball\b/i, "com Medicine Ball"],
  [/^stability ball\b/i, "na Bola Suíça"],
  [/^exercise ball\b/i, "na Bola Suíça"],
  [/^bosu ball\b/i, "no Bosu"],
  [/^bodyweight\b/i, "com Peso Corporal"],
  [/^body weight\b/i, "com Peso Corporal"],
  [/^assisted\b/i, "Assistido"],
  [/^weighted\b/i, "com Sobrecarga"],
  [/^wheel roller\b/i, "com Roda Abdominal"],
  [/^rope\b/i, "com Corda"],
];

// Movimentos principais ordenados do mais específico para o mais genérico
const CORE_MOVEMENTS: Array<[RegExp, string]> = [
  [/\bromanian deadlift\b/gi, "Stiff / Terra Romeno"],
  [/\bstraight leg deadlift\b/gi, "Stiff"],
  [/\bsumo deadlift\b/gi, "Levantamento Terra Sumô"],
  [/\bdeadlift\b/gi, "Levantamento Terra"],
  [/\bbench press\b/gi, "Supino"],
  [/\bchest press\b/gi, "Supino"],
  [/\bmilitary press\b/gi, "Desenvolvimento Militar"],
  [/\bshoulder press\b/gi, "Desenvolvimento de Ombros"],
  [/\barnold press\b/gi, "Desenvolvimento Arnold"],
  [/\bleg press\b/gi, "Leg Press"],
  [/\bfloor press\b/gi, "Supino no Solo"],
  [/\bgood morning\b/gi, "Good Morning (Bom Dia)"],
  [/\bhip thrust\b/gi, "Elevação Pélvica"],
  [/\bglute bridge\b/gi, "Ponte de Glúteos"],
  [/\bstep-up\b|\bstep up\b/gi, "Subida no Banco (Step-Up)"],
  [/\bbulgarian split squat\b/gi, "Agachamento Búlgaro"],
  [/\bsplit squat\b/gi, "Agachamento Afundo Fixo"],
  [/\bgoblet squat\b/gi, "Agachamento Goblet"],
  [/\bhack squat\b/gi, "Agachamento Hack"],
  [/\bfront squat\b/gi, "Agachamento Frontal"],
  [/\bfull squat\b/gi, "Agachamento Livre"],
  [/\bsquat\b/gi, "Agachamento"],
  [/\blat pulldown\b/gi, "Puxada Frontal"],
  [/\bpulldown\b/gi, "Puxada"],
  [/\bpull-up\b|\bpull up\b/gi, "Barra Fixa"],
  [/\bchin-up\b|\bchin up\b/gi, "Barra Fixa Supinada"],
  [/\bpullover\b/gi, "Pullover"],
  [/\bface pull\b/gi, "Face Pull"],
  [/\bpushdown\b/gi, "Tríceps Pulley"],
  [/\bskull crusher\b/gi, "Tríceps Testa"],
  [/\bkickback\b/gi, "Tríceps Coice"],
  [/\bpreacher curl\b/gi, "Rosca Scott"],
  [/\bconcentration curl\b/gi, "Rosca Concentrada"],
  [/\bhammer curl\b/gi, "Rosca Martelo"],
  [/\bspider curl\b/gi, "Rosca Spider"],
  [/\bwrist curl\b/gi, "Flexão de Punho"],
  [/\breverse curl\b/gi, "Rosca Inversa"],
  [/\bbiceps curl\b|\bbicep curl\b/gi, "Rosca Bíceps"],
  [/\bleg curl\b/gi, "Flexora"],
  [/\bcurl\b/gi, "Rosca"],
  [/\bleg extension\b/gi, "Extensora de Joelhos"],
  [/\btriceps extension\b|\btricep extension\b/gi, "Extensão de Tríceps"],
  [/\bback extension\b/gi, "Extensão Lombar"],
  [/\bextension\b/gi, "Extensão"],
  [/\blateral raise\b/gi, "Elevação Lateral"],
  [/\bfront raise\b/gi, "Elevação Frontal"],
  [/\brear delt fly\b|\breverse fly\b/gi, "Crucifixo Inverso"],
  [/\bcalf raise\b/gi, "Panturrilha"],
  [/\bleg raise\b/gi, "Elevação de Pernas"],
  [/\braise\b/gi, "Elevação"],
  [/\bpush-up\b|\bpush up\b/gi, "Flexão de Braços"],
  [/\bsit-up\b|\bsit up\b/gi, "Abdominal Completo"],
  [/\bcrunch\b/gi, "Abdominal"],
  [/\bplank\b/gi, "Prancha"],
  [/\brow\b/gi, "Remada"],
  [/\bfly\b/gi, "Crucifixo"],
  [/\blunge\b/gi, "Afundo"],
  [/\bshrug\b/gi, "Encolhimento de Ombros"],
  [/\bdip\b/gi, "Mergulho"],
  [/\btwist\b/gi, "Rotação de Tronco"],
  [/\bstretch\b/gi, "Alongamento"],
  [/\bpress\b/gi, "Desenvolvimento / Press"],
  [/\bclean\b/gi, "Arremesso (Clean)"],
  [/\bsnatch\b/gi, "Arranco (Snatch)"],
];

const MODIFIER_TOKENS: Array<[RegExp, string]> = [
  [/\((male|female)\)/gi, ""],
  [/\bmale\b|\bfemale\b/gi, ""],
  [/\bnarrow parallel grip\b|\(narrow parallel grip\)/gi, "(Pegada Fechada Neutra)"],
  [/\bclose-grip\b|\bclose grip\b|\bnarrow grip\b/gi, "Pegada Fechada"],
  [/\bwide-grip\b|\bwide grip\b/gi, "Pegada Aberta"],
  [/\bparallel grip\b/gi, "Pegada Neutra"],
  [/\breverse-grip\b|\breverse grip\b/gi, "Pegada Supinada"],
  [/\bneutral grip\b/gi, "Pegada Neutra"],
  [/\bwith rope attachment\b|\brope attachment\b|\(with rope attachment\)|\(rope attachment\)/gi, "(com Corda)"],
  [/\battachment\b/gi, ""],
  [/\bv\.?\s*2\b/gi, "Variação 2"],
  [/\bv\.?\s*3\b/gi, "Variação 3"],
  [/\bcross body\b/gi, "Cruzada"],
  [/\bcuban\b/gi, "Cubano"],
  [/\brevers\b|\breverse\b/gi, "Inverso"],
  [/\binverse\b/gi, "Inversa"],
  [/\bassisted\b/gi, "Assistido"],
  [/\btwo legs\b/gi, "Bilateral"],
  [/\bunder both legs\b/gi, "sob as duas pernas"],
  [/\bside bent\b/gi, "Inclinação Lateral"],
  [/\bunderhand\b/gi, "Supinado"],
  [/\boverhand\b/gi, "Pronado"],
  [/\balternating\b|\balternate\b/gi, "Alternado"],
  [/\bone arm\b|\bsingle arm\b/gi, "Unilateral"],
  [/\bsingle leg\b|\bone leg\b/gi, "Unilateral"],
  [/\bincline\b/gi, "Inclinado"],
  [/\bdecline\b/gi, "Declinado"],
  [/\bseated\b/gi, "Sentado"],
  [/\bstanding\b/gi, "Em Pé"],
  [/\blying\b/gi, "Deitado"],
  [/\bkneeling\b/gi, "Ajoelhado"],
  [/\bhanging\b/gi, "Suspenso na Barra"],
  [/\bbent-over\b|\bbent over\b/gi, "Curvado"],
  [/\boverhead\b/gi, "Acima da Cabeça"],
  [/\bstraight arm\b/gi, "Braços Estendidos"],
  [/\bstraight\b/gi, "Reto"],
  [/\breverse\b/gi, "Inverso"],
  [/\bside\b/gi, "Lateral"],
  [/\brear\b/gi, "Posterior"],
  [/\bfront\b/gi, "Frontal"],
  [/\bhigh\b/gi, "Alto"],
  [/\blow\b/gi, "Baixo"],
  [/\bupright\b/gi, "Alta"],
  [/\bbehind neck\b/gi, "Atrás da Nuca"],
  [/\bwith rope\b|\brope\b/gi, "com Corda"],
  [/\bon stability ball\b|\bon exercise ball\b/gi, "na Bola Suíça"],
  [/\bon bench\b/gi, "no Banco"],
  [/\bon floor\b|\bfloor\b/gi, "no Solo"],
  [/\bwith band\b/gi, "com Elástico"],
  [/\bchest\b/gi, "Peitoral"],
  [/\bback\b/gi, "Costas"],
  [/\bshoulder\b|\bshoulders\b/gi, "Ombros"],
  [/\bdelt\b|\bdelts\b/gi, "Deltóide"],
  [/\bbiceps\b|\bbicep\b/gi, "Bíceps"],
  [/\btriceps\b|\btricep\b/gi, "Tríceps"],
  [/\bwrist\b/gi, "Punho"],
  [/\bforearm\b/gi, "Antebraço"],
  [/\bhip\b/gi, "Quadril"],
  [/\bleg\b/gi, "Perna"],
  [/\bknee\b/gi, "Joelho"],
  [/\bcalf\b|\bcalves\b/gi, "Panturrilha"],
  [/\barm\b/gi, "Braço"],
  [/\btwo\b/gi, "Dois"],
  [/\bone\b/gi, "Um"],
  [/\bto\b/gi, "para"],
  [/\bwith\b/gi, "com"],
  [/\bon\b/gi, "em"],
  [/\bexercise\b/gi, "Exercício"],
  [/\bbar\b/gi, "Barra"],
  [/\bbench\b/gi, "Banco"],
  [/\bjump\b/gi, "com Salto"],
  [/\bfull\b/gi, "Completo"],
];

function translateRawTokens(input: string): string {
  let out = input.trim();
  for (const [pattern, replacement] of CORE_MOVEMENTS) {
    out = out.replace(pattern, replacement);
  }
  for (const [pattern, replacement] of MODIFIER_TOKENS) {
    out = out.replace(pattern, replacement);
  }
  return out.replace(/\s+/g, " ").trim();
}

export function translateExerciseName(
  nameEn: string,
  equipmentPt: string,
  targetPt: string,
): { namePt: string; aliases: string[] } {
  const cleanedEn = nameEn
    .replace(/в°/g, "°")
    .replace(/\((male|female)\)/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  const key = cleanedEn.toLowerCase();

  const curated = CURATED_EXERCISES[key];
  if (curated) {
    return {
      namePt: curated.namePt,
      aliases: Array.from(
        new Set([
          ...curated.aliases,
          nameEn.toLowerCase(),
          cleanedEn.toLowerCase(),
          targetPt.toLowerCase(),
        ]),
      ),
    };
  }

  // 1. Extrai prefixo de equipamento (ex: "barbell", "dumbbell", "cable") para colocar no final em PT-BR
  let remainder = cleanedEn;
  let equipmentSuffix = "";
  for (const [pattern, ptSuffix] of LEADING_EQUIPMENT_PHRASES) {
    if (pattern.test(remainder)) {
      remainder = remainder.replace(pattern, "").trim();
      equipmentSuffix = ptSuffix;
      break;
    }
  }

  // 2. Identifica o movimento principal para trazê-lo para o início da frase em PT-BR
  let movementCore = "";
  for (const [pattern, ptMovement] of CORE_MOVEMENTS) {
    const match = remainder.match(pattern);
    if (match) {
      movementCore = ptMovement;
      remainder = remainder.replace(pattern, " ").replace(/\s+/g, " ").trim();
      break;
    }
  }

  // 3. Traduz modificadores restantes
  let modifiersPt = remainder;
  for (const [pattern, replacement] of MODIFIER_TOKENS) {
    modifiersPt = modifiersPt.replace(pattern, replacement);
  }
  modifiersPt = modifiersPt.replace(/\s+/g, " ").trim();

  // 4. Monta ordem sintática natural: <Movimento> <Modificadores> <Equipamento>
  const parts = [movementCore, modifiersPt, equipmentSuffix].filter(Boolean);
  let translated = parts.join(" ").replace(/\s+/g, " ").trim();
  if (!translated) {
    translated = translateRawTokens(cleanedEn);
  }
  translated = capitalize(translated);

  const aliases = Array.from(
    new Set(
      [
        nameEn.toLowerCase(),
        cleanedEn.toLowerCase(),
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
  [/^Lie back on a/i, "Deite-se de costas em um(a)"],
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
