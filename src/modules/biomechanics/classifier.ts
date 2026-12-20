/**
 * Classificador biomecânico determinístico baseado em regras (zero IA generativa).
 * Preserva rigorosamente a distinção de regiões musculares e ângulos de execução
 * (ex.: peitoral clavicular/inclinado vs esternocostal/reto vs abdominal/declinado).
 */

export interface ExerciseClassificationResult {
  muscleRegion: string;
  movementPattern: string;
  jointsInvolved: string[];
  executionAngle: string;
  gripType: string;
  executionModality: string;
  laterality: "BILATERAL" | "UNILATERAL" | "ALTERNATING";
  resistanceType: string;
  stabilityProfile: string;
  confident: boolean;
  technicalReference: string;
}

export interface ClassifiableExerciseInput {
  namePt: string;
  nameEn: string;
  bodyPart?: string | null;
  targetMuscle?: string | null;
  equipmentSlug?: string | null;
  equipmentName?: string | null;
}

function norm(value: string | null | undefined): string {
  return (value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function inferEquipmentMeta(eqSlug: string, eqName: string, text: string) {
  const e = `${eqSlug} ${eqName} ${text}`;
  if (e.includes("cable") || e.includes("polia") || e.includes("cabo") || e.includes("crossover")) {
    return { modality: "CABLE", resistance: "CONSTANT_TENSION_CABLE", stability: "MODERATE_GUIDED" };
  }
  if (e.includes("leverage") || e.includes("machine") || e.includes("maquina") || e.includes("smith") || e.includes("sled")) {
    return { modality: "MACHINE", resistance: "GUIDED_MACHINE", stability: "HIGH_EXTERNAL_STABILITY" };
  }
  if (e.includes("dumbbell") || e.includes("halter")) {
    return { modality: "FREE_WEIGHT_DUMBBELL", resistance: "GRAVITY_FREE_WEIGHT", stability: "LOW_FREE_WEIGHT" };
  }
  if (e.includes("barbell") || e.includes("barra") || e.includes("ez")) {
    return { modality: "FREE_WEIGHT_BARBELL", resistance: "GRAVITY_FREE_WEIGHT", stability: "MODERATE_FREE_WEIGHT" };
  }
  if (e.includes("kettlebell")) {
    return { modality: "FREE_WEIGHT_KETTLEBELL", resistance: "GRAVITY_FREE_WEIGHT", stability: "LOW_FREE_WEIGHT" };
  }
  if (e.includes("band") || e.includes("elastico")) {
    return { modality: "ELASTIC_BAND", resistance: "VARIABLE_ELASTIC", stability: "MODERATE_FREE" };
  }
  if (e.includes("body weight") || e.includes("bodyweight") || e.includes("peso corporal")) {
    return { modality: "BODYWEIGHT", resistance: "BODYWEIGHT", stability: "INTRINSIC_STABILITY" };
  }
  return { modality: "OTHER", resistance: "GENERAL_EXTERNAL", stability: "MODERATE" };
}

function inferLaterality(text: string): "BILATERAL" | "UNILATERAL" | "ALTERNATING" {
  if (/\b(alternating|alternate|alternad[oa])\b/.test(text)) return "ALTERNATING";
  if (/\b(single|one arm|one leg|unilateral|1 braco|1 perna)\b/.test(text)) return "UNILATERAL";
  return "BILATERAL";
}

function inferGrip(text: string): string {
  if (/\b(neutral|hammer|neutr[oa]|martelo)\b/.test(text)) return "NEUTRAL";
  if (/\b(underhand|supinat|reverse grip|supinad[oa]|invers[oa])\b/.test(text)) return "SUPINATED";
  if (/\b(wide|ampla|aberta)\b/.test(text)) return "PRONATED_WIDE";
  if (/\b(close|narrow|fechada|estreita)\b/.test(text)) return "CLOSE";
  return "PRONATED_STANDARD";
}

export function classifyExerciseBiomechanics(
  input: ClassifiableExerciseInput,
): ExerciseClassificationResult {
  const text = norm(`${input.nameEn} ${input.namePt}`);
  const bp = norm(input.bodyPart);
  const target = norm(input.targetMuscle);
  const eq = inferEquipmentMeta(norm(input.equipmentSlug), norm(input.equipmentName), text);
  const laterality = inferLaterality(text);
  const gripType = inferGrip(text);

  // ── PEITORAL (distinção obrigatória clavicular / esternocostal / abdominal) ──
  if (bp.includes("chest") || target.includes("pectoral") || text.includes("supino") || text.includes("chest press")) {
    const isFly = /\b(fly|flye|crossover|crucifixo|pec deck|voador)\b/.test(text);
    const isIncline = /\b(incline|inclinad[oa]|upper|superior|clavicular)\b/.test(text);
    const isDecline = /\b(decline|declinad[oa]|lower|inferior|dip|paralela|mergulho)\b/.test(text);

    if (isIncline) {
      return {
        muscleRegion: "PECTORAL_CLAVICULAR_UPPER",
        movementPattern: isFly ? "HORIZONTAL_ADDUCTION_INCLINED" : "PUSH_INCLINED",
        jointsInvolved: isFly ? ["SHOULDER"] : ["SHOULDER", "ELBOW"],
        executionAngle: "INCLINE_30_45",
        gripType,
        executionModality: eq.modality,
        laterality,
        resistanceType: eq.resistance,
        stabilityProfile: eq.stability,
        confident: true,
        technicalReference: "NSCA Essentials / Anatomia funcional do peitoral maior (porção clavicular)",
      };
    }
    if (isDecline) {
      return {
        muscleRegion: "PECTORAL_ABDOMINAL_LOWER",
        movementPattern: isFly ? "HORIZONTAL_ADDUCTION_DECLINED" : "PUSH_DECLINED",
        jointsInvolved: isFly ? ["SHOULDER"] : ["SHOULDER", "ELBOW"],
        executionAngle: "DECLINE",
        gripType,
        executionModality: eq.modality,
        laterality,
        resistanceType: eq.resistance,
        stabilityProfile: eq.stability,
        confident: true,
        technicalReference: "NSCA Essentials / Anatomia funcional do peitoral maior (porção abdominal)",
      };
    }
    if (/\b(bench press|chest press|push-?up|flexao|supino|fly|flye|crossover|crucifixo|pec deck|voador)\b/.test(text)) {
      return {
        muscleRegion: "PECTORAL_STERNOCOSTAL_MID",
        movementPattern: isFly ? "HORIZONTAL_ADDUCTION_FLAT" : "PUSH_HORIZONTAL",
        jointsInvolved: isFly ? ["SHOULDER"] : ["SHOULDER", "ELBOW"],
        executionAngle: "FLAT_HORIZONTAL",
        gripType,
        executionModality: eq.modality,
        laterality,
        resistanceType: eq.resistance,
        stabilityProfile: eq.stability,
        confident: true,
        technicalReference: "NSCA Essentials / Anatomia funcional do peitoral maior (porção esternocostal)",
      };
    }
  }

  // ── COSTAS (puxada vertical vs remada horizontal vs extensão lombar) ──
  if (bp.includes("back") || target.includes("lat") || target.includes("upper back") || target.includes("spine")) {
    if (/\b(pulldown|pull-?up|chin-?up|puxada|barra fixa)\b/.test(text)) {
      return {
        muscleRegion: "LATS_VERTICAL_WIDTH",
        movementPattern: "PULL_VERTICAL",
        jointsInvolved: ["SHOULDER", "ELBOW", "SCAPULA"],
        executionAngle: "VERTICAL_OVERHEAD",
        gripType,
        executionModality: eq.modality,
        laterality,
        resistanceType: eq.resistance,
        stabilityProfile: eq.stability,
        confident: true,
        technicalReference: "NSCA Essentials / Puxada vertical (grande dorsal e redondo maior)",
      };
    }
    if (/\b(row|remada|face pull)\b/.test(text)) {
      return {
        muscleRegion: "MID_UPPER_BACK_THICKNESS",
        movementPattern: "PULL_HORIZONTAL",
        jointsInvolved: ["SHOULDER", "ELBOW", "SCAPULA"],
        executionAngle: "HORIZONTAL",
        gripType,
        executionModality: eq.modality,
        laterality,
        resistanceType: eq.resistance,
        stabilityProfile: eq.stability,
        confident: true,
        technicalReference: "NSCA Essentials / Tração horizontal (romboides, trapézio médio e dorsal)",
      };
    }
    if (/\b(deadlift|levantamento terra|hyperextension|hiperextensao|good morning|stiff)\b/.test(text)) {
      return {
        muscleRegion: "SPINAL_ERECTORS_POSTERIOR",
        movementPattern: "HIP_HINGE",
        jointsInvolved: ["HIP", "SPINE"],
        executionAngle: "VERTICAL_HINGE",
        gripType,
        executionModality: eq.modality,
        laterality,
        resistanceType: eq.resistance,
        stabilityProfile: eq.stability,
        confident: true,
        technicalReference: "ACSM / Cadeia posterior e extensores da coluna",
      };
    }
    if (/\b(shrug|encolhimento)\b/.test(text)) {
      return {
        muscleRegion: "UPPER_TRAPEZIUS",
        movementPattern: "SCAPULAR_ELEVATION",
        jointsInvolved: ["SCAPULA"],
        executionAngle: "VERTICAL",
        gripType,
        executionModality: eq.modality,
        laterality,
        resistanceType: eq.resistance,
        stabilityProfile: eq.stability,
        confident: true,
        technicalReference: "Anatomia funcional / Elevação escapular",
      };
    }
  }

  // ── OMBROS (anterior / lateral / posterior) ──
  if (bp.includes("shoulder") || target.includes("delt")) {
    if (/\b(lateral raise|side raise|elevacao lateral)\b/.test(text)) {
      return {
        muscleRegion: "DELTOID_LATERAL",
        movementPattern: "SHOULDER_ABDUCTION",
        jointsInvolved: ["SHOULDER"],
        executionAngle: "SCAPULAR_PLANE_LATERAL",
        gripType: "NEUTRAL",
        executionModality: eq.modality,
        laterality,
        resistanceType: eq.resistance,
        stabilityProfile: eq.stability,
        confident: true,
        technicalReference: "NSCA Essentials / Abdução glenoumeral (deltoide lateral)",
      };
    }
    if (/\b(rear delt|reverse fly|crucifixo inverso|face pull)\b/.test(text)) {
      return {
        muscleRegion: "DELTOID_POSTERIOR",
        movementPattern: "HORIZONTAL_ABDUCTION",
        jointsInvolved: ["SHOULDER", "SCAPULA"],
        executionAngle: "HORIZONTAL_POSTERIOR",
        gripType,
        executionModality: eq.modality,
        laterality,
        resistanceType: eq.resistance,
        stabilityProfile: eq.stability,
        confident: true,
        technicalReference: "NSCA Essentials / Abdução horizontal (deltoide posterior)",
      };
    }
    if (/\b(shoulder press|overhead press|military|arnold|desenvolvimento|front raise|elevacao frontal)\b/.test(text)) {
      const isRaise = /\b(front raise|elevacao frontal)\b/.test(text);
      return {
        muscleRegion: "DELTOID_ANTERIOR",
        movementPattern: isRaise ? "SHOULDER_FLEXION" : "PUSH_VERTICAL",
        jointsInvolved: isRaise ? ["SHOULDER"] : ["SHOULDER", "ELBOW"],
        executionAngle: isRaise ? "SAGITTAL_FRONTAL" : "VERTICAL_OVERHEAD",
        gripType,
        executionModality: eq.modality,
        laterality,
        resistanceType: eq.resistance,
        stabilityProfile: eq.stability,
        confident: true,
        technicalReference: "NSCA Essentials / Desenvolvimento e flexão anterior do ombro",
      };
    }
  }

  // ── MEMBROS INFERIORES (dominância de joelho vs quadril vs panturrilha) ──
  if (bp.includes("upper legs") || bp.includes("lower legs") || target.includes("quad") || target.includes("hamstring") || target.includes("glute") || target.includes("calves")) {
    if (/\b(calf|panturrilha|soleus|gastroc)\b/.test(text) || target.includes("calves")) {
      return {
        muscleRegion: "CALVES_TRICEPS_SURAE",
        movementPattern: "ANKLE_PLANTARFLEXION",
        jointsInvolved: ["ANKLE"],
        executionAngle: text.includes("seated") || text.includes("sentad") ? "KNEE_FLEXED" : "KNEE_EXTENDED",
        gripType: "NONE",
        executionModality: eq.modality,
        laterality,
        resistanceType: eq.resistance,
        stabilityProfile: eq.stability,
        confident: true,
        technicalReference: "Biomecânica da flexão plantar (gastrocnêmio/sóleo)",
      };
    }
    if (/\b(leg extension|cadeira extensora|extensao de joelho)\b/.test(text)) {
      return {
        muscleRegion: "QUADRICEPS_ISOLATED",
        movementPattern: "KNEE_EXTENSION",
        jointsInvolved: ["KNEE"],
        executionAngle: "SEATED_OPEN_CHAIN",
        gripType: "NONE",
        executionModality: eq.modality,
        laterality,
        resistanceType: eq.resistance,
        stabilityProfile: eq.stability,
        confident: true,
        technicalReference: "Cadeia cinética aberta / Extensão de joelho",
      };
    }
    if (/\b(leg curl|flexora|hamstring curl)\b/.test(text)) {
      return {
        muscleRegion: "HAMSTRINGS_KNEE_FLEXION",
        movementPattern: "KNEE_FLEXION",
        jointsInvolved: ["KNEE"],
        executionAngle: text.includes("lying") || text.includes("deitad") || text.includes("mesa") ? "PRONE_HIP_EXTENDED" : "SEATED_HIP_FLEXED",
        gripType: "NONE",
        executionModality: eq.modality,
        laterality,
        resistanceType: eq.resistance,
        stabilityProfile: eq.stability,
        confident: true,
        technicalReference: "Flexão de joelho / Isquiotibiais",
      };
    }
    if (/\b(romanian|rdl|stiff|hip thrust|elevacao pelvica|glute bridge|deadlift)\b/.test(text)) {
      return {
        muscleRegion: target.includes("glute") || text.includes("hip thrust") || text.includes("glute") ? "GLUTES_HIP_EXTENSION" : "HAMSTRINGS_HIP_HINGE",
        movementPattern: "HIP_HINGE",
        jointsInvolved: ["HIP", "KNEE"],
        executionAngle: "HIP_DOMINANT",
        gripType,
        executionModality: eq.modality,
        laterality,
        resistanceType: eq.resistance,
        stabilityProfile: eq.stability,
        confident: true,
        technicalReference: "Dominância de quadril / Cadeia posterior",
      };
    }
    if (/\b(squat|agachamento|leg press|lunge|afundo|passada|bulgarian|hack)\b/.test(text)) {
      const isSingle = /\b(lunge|afundo|passada|bulgarian|split squat|step up)\b/.test(text);
      return {
        muscleRegion: "QUADRICEPS_GLUTES_COMPOUND",
        movementPattern: isSingle ? "LUNGE_UNILATERAL" : "SQUAT_KNEE_DOMINANT",
        jointsInvolved: ["HIP", "KNEE", "ANKLE"],
        executionAngle: "VERTICAL_COMPOUND",
        gripType,
        executionModality: eq.modality,
        laterality: isSingle ? "UNILATERAL" : laterality,
        resistanceType: eq.resistance,
        stabilityProfile: eq.stability,
        confident: true,
        technicalReference: "NSCA Essentials / Padrão agachamento e afundo",
      };
    }
    if (/\b(abductor|abdutora|abduction)\b/.test(text)) {
      return {
        muscleRegion: "GLUTE_MEDIUS_ABDUCTORS",
        movementPattern: "HIP_ABDUCTION",
        jointsInvolved: ["HIP"],
        executionAngle: "LATERAL",
        gripType: "NONE",
        executionModality: eq.modality,
        laterality,
        resistanceType: eq.resistance,
        stabilityProfile: eq.stability,
        confident: true,
        technicalReference: "Abdução de quadril",
      };
    }
    if (/\b(adductor|adutora|adduction)\b/.test(text)) {
      return {
        muscleRegion: "HIP_ADDUCTORS",
        movementPattern: "HIP_ADDUCTION",
        jointsInvolved: ["HIP"],
        executionAngle: "MEDIAL",
        gripType: "NONE",
        executionModality: eq.modality,
        laterality,
        resistanceType: eq.resistance,
        stabilityProfile: eq.stability,
        confident: true,
        technicalReference: "Adução de quadril",
      };
    }
  }

  // ── BRAÇOS (bíceps, tríceps, antebraço) ──
  if (bp.includes("upper arms") || target.includes("bicep") || target.includes("tricep")) {
    if (target.includes("bicep") || /\b(bicep|rosca|curl)\b/.test(text)) {
      const region = /\b(hammer|martelo)\b/.test(text)
        ? "BICEPS_BRACHIORADIALIS"
        : /\b(incline|inclinad|preacher|scott|concentration|concentrad)\b/.test(text)
          ? "BICEPS_LONG_SHORT_HEAD"
          : "BICEPS_GENERAL";
      return {
        muscleRegion: region,
        movementPattern: "ELBOW_FLEXION",
        jointsInvolved: ["ELBOW"],
        executionAngle: text.includes("incline") || text.includes("inclinad") ? "SHOULDER_EXTENDED" : text.includes("preacher") || text.includes("scott") ? "SHOULDER_FLEXED" : "NEUTRAL_ARM",
        gripType,
        executionModality: eq.modality,
        laterality,
        resistanceType: eq.resistance,
        stabilityProfile: eq.stability,
        confident: true,
        technicalReference: "Flexão de cotovelo / Bíceps braquial",
      };
    }
    if (target.includes("tricep") || /\b(tricep|pushdown|skullcrusher|testa|frances|kickback|coice)\b/.test(text)) {
      const isOverhead = /\b(overhead|frances|french|behind head)\b/.test(text);
      return {
        muscleRegion: isOverhead ? "TRICEPS_LONG_HEAD" : "TRICEPS_LATERAL_MEDIAL",
        movementPattern: "ELBOW_EXTENSION",
        jointsInvolved: ["ELBOW"],
        executionAngle: isOverhead ? "SHOULDER_FLEXED_OVERHEAD" : "NEUTRAL_ARM",
        gripType,
        executionModality: eq.modality,
        laterality,
        resistanceType: eq.resistance,
        stabilityProfile: eq.stability,
        confident: true,
        technicalReference: "Extensão de cotovelo / Tríceps braquial",
      };
    }
  }

  // ── CORE / ABDÔMEN ──
  if (bp.includes("waist") || target.includes("abs") || /\b(plank|prancha|crunch|abdominal|leg raise)\b/.test(text)) {
    if (/\b(plank|prancha|pallof|hold|isometr)\b/.test(text)) {
      return {
        muscleRegion: "CORE_ANTI_EXTENSION",
        movementPattern: "CORE_ISOMETRIC_STABILIZATION",
        jointsInvolved: ["SPINE", "SHOULDER"],
        executionAngle: "NEUTRAL_SPINE_ISOMETRIC",
        gripType: "NONE",
        executionModality: eq.modality,
        laterality: "BILATERAL",
        resistanceType: eq.resistance,
        stabilityProfile: "INTRINSIC_ISOMETRIC",
        confident: true,
        technicalReference: "McGill / Estabilização isométrica do core",
      };
    }
    if (/\b(twist|russian|oblique|obliquo|woodchop)\b/.test(text)) {
      return {
        muscleRegion: "CORE_OBLIQUES_ROTATION",
        movementPattern: "TRUNK_ROTATION",
        jointsInvolved: ["SPINE"],
        executionAngle: "ROTATIONAL",
        gripType,
        executionModality: eq.modality,
        laterality,
        resistanceType: eq.resistance,
        stabilityProfile: eq.stability,
        confident: true,
        technicalReference: "Estabilidade e rotação de tronco (oblíquos)",
      };
    }
    return {
      muscleRegion: "CORE_RECTUS_ABDOMINIS",
      movementPattern: "TRUNK_FLEXION",
      jointsInvolved: ["SPINE"],
      executionAngle: "FLEXION",
      gripType: "NONE",
      executionModality: eq.modality,
      laterality: "BILATERAL",
      resistanceType: eq.resistance,
      stabilityProfile: eq.stability,
      confident: true,
      technicalReference: "Flexão de tronco (reto abdominal)",
    };
  }

  // Não força equivalência duvidosa: mantém UNCLASSIFIED para revisão profissional
  return {
    muscleRegion: "UNCLASSIFIED",
    movementPattern: "UNCLASSIFIED",
    jointsInvolved: [],
    executionAngle: "UNCLASSIFIED",
    gripType,
    executionModality: eq.modality,
    laterality,
    resistanceType: eq.resistance,
    stabilityProfile: eq.stability,
    confident: false,
    technicalReference: "Aguardando classificação biomecânica manual por profissional de Educação Física",
  };
}
