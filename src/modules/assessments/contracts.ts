export type AssessmentStatusType =
  | "DRAFT"
  | "IN_REVIEW"
  | "PUBLISHED"
  | "SUPERSEDED";

export type ProgressPhotoPoseType = "FRONT" | "SIDE" | "BACK";

export type MeasurementSourceType = "MEASURED" | "ESTIMATED" | "SELF_REPORTED";

export interface BodyMeasurementsDTO {
  neckCm?: number | null;
  shouldersCm?: number | null;
  chestCm?: number | null;
  waistCm?: number | null;
  abdomenCm?: number | null;
  hipCm?: number | null;
  rightArmCm?: number | null;
  leftArmCm?: number | null;
  rightForearmCm?: number | null;
  leftForearmCm?: number | null;
  rightThighCm?: number | null;
  leftThighCm?: number | null;
  rightCalfCm?: number | null;
  leftCalfCm?: number | null;
}

export interface BodyCompositionDTO {
  bodyFatPercent?: number | null;
  fatMassKg?: number | null;
  leanMassKg?: number | null;
  muscleMassKg?: number | null;
  bodyWaterPercent?: number | null;
  bioimpedanceJson?: {
    visceralFatLevel?: number | null;
    basalMetabolicRateKcal?: number | null;
    deviceLabel?: string | null;
  } | null;
  skinfoldsMmJson?: {
    triceps?: number | null;
    subscapular?: number | null;
    suprailiac?: number | null;
    abdominal?: number | null;
    thigh?: number | null;
    chest?: number | null;
    midaxillary?: number | null;
  } | null;
  source: MeasurementSourceType;
  formulaUsed?: string | null;
}

export interface AssessmentRevisionEntry {
  version: number;
  editedAt: string;
  editedByUserId: string;
  weightKg: number | null;
  heightCm: number | null;
  bmi: number | null;
  measurementsJson: BodyMeasurementsDTO;
  compositionJson: BodyCompositionDTO;
  notes: string | null;
}

export interface AnamnesisDTO {
  id: string;
  studentId: string;
  trainerId: string;
  sportExperience: string | null;
  weeklyTrainingFreq: number | null;
  primaryGoals: string | null;
  reportedLimitations: string | null;
  injuryHistory: string | null;
  surgeriesHistory: string | null;
  healthConditions: string | null;
  voluntaryMedications: string | null;
  preferences: string | null;
  notes: string | null;
  updatedAt: string;
}

export interface PhysicalAssessmentDTO {
  id: string;
  trainerId: string;
  studentId: string;
  version: number;
  previousVersionId: string | null;
  status: AssessmentStatusType;
  assessmentDate: string;
  nextAssessmentDate: string | null;
  weightKg: number | null;
  heightCm: number | null;
  bmi: number | null;
  goal: string | null;
  notes: string | null;
  measurementUnit: string;
  methodology: string | null;
  measurements: BodyMeasurementsDTO;
  composition: BodyCompositionDTO;
  revisionHistory: AssessmentRevisionEntry[];
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProgressPhotoDTO {
  id: string;
  assessmentId: string | null;
  pose: ProgressPhotoPoseType;
  takenDate: string;
  mimeType: string;
  sizeBytes: number;
  shareWithTrainer: boolean;
  notes: string | null;
  signedUrl: string;
  createdAt: string;
}

/**
 * Calcula IMC padrão (kg / m²). Não gera classificação clínica automática.
 */
export function computeBmi(
  weightKg?: number | null,
  heightCm?: number | null,
): number | null {
  if (!weightKg || !heightCm || weightKg <= 0 || heightCm <= 0) {
    return null;
  }
  const heightM = heightCm / 100;
  return Number((weightKg / (heightM * heightM)).toFixed(2));
}

/**
 * Calcula massa gorda e massa livre de gordura a partir de peso e % de gordura informados/medidos.
 * Nunca emite diagnósticos médicos ou metas automáticas.
 */
export function computeBodyMassBreakdown(
  weightKg?: number | null,
  bodyFatPercent?: number | null,
): { fatMassKg: number | null; leanMassKg: number | null } {
  if (
    weightKg === null ||
    weightKg === undefined ||
    bodyFatPercent === null ||
    bodyFatPercent === undefined ||
    weightKg <= 0 ||
    bodyFatPercent < 0 ||
    bodyFatPercent >= 100
  ) {
    return { fatMassKg: null, leanMassKg: null };
  }
  const fatMassKg = Number(((weightKg * bodyFatPercent) / 100).toFixed(2));
  const leanMassKg = Number((weightKg - fatMassKg).toFixed(2));
  return { fatMassKg, leanMassKg };
}
