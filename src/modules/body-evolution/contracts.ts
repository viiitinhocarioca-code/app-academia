export type BodyDataSourceType =
  | "MANUAL_SIMPLE"
  | "MANUAL_COMPLETE"
  | "PROFESSIONAL_ASSESSMENT"
  | "BLUETOOTH_SCALE"
  | "WITHINGS_API"
  | "APPLE_HEALTHKIT"
  | "ANDROID_HEALTH_CONNECT"
  | "GARMIN_API"
  | "OTHER_API";

export type BodyMetricOrigin = "MEASURED" | "ESTIMATED" | "CALCULATED" | "MANUAL";

export type DeviceConnectionType = "BLUETOOTH_BLE" | "CLOUD_API" | "HEALTH_PLATFORM";

export type DeviceIntegrationStatus =
  | "CONNECTED"
  | "DISCONNECTED"
  | "SYNCING"
  | "PERMISSION_PENDING"
  | "SYNC_ERROR"
  | "NOT_COMPATIBLE"
  | "IN_DEVELOPMENT";

export type HealthIntegrationProvider =
  | "WITHINGS"
  | "APPLE_HEALTHKIT"
  | "ANDROID_HEALTH_CONNECT"
  | "GARMIN"
  | "SAMSUNG_HEALTH"
  | "XIAOMI_ZEPP"
  | "RENPHO"
  | "FITDAYS"
  | "EUFY"
  | "BLE_GENERIC"
  | "STRAVA"
  | "FITBIT"
  | "POLAR";

export type WeighingFrequency = "DAILY" | "WEEKLY" | "BIWEEKLY" | "MONTHLY" | "CUSTOM";

export type EvolutionPeriodFilter = "7d" | "30d" | "90d" | "6m" | "1y" | "all" | "custom";

export interface BodyMetricDefinitionSpec {
  code: string;
  namePt: string;
  unit: string;
  altUnit?: string | null;
  category: "BASICO" | "COMPOSICAO" | "METABOLISMO" | "CARDIO";
  isEstimatedByDefault: boolean;
  isProprietaryIndex: boolean;
  isComparableAcrossVendors: boolean;
  descriptionPt: string;
  sortOrder: number;
}

/**
 * Catálogo canônico dos 16 indicadores de composição corporal.
 * Regra obrigatória: Massa magra (lean_mass_kg) e Massa muscular (muscle_mass_kg)
 * são entidades distintas e NUNCA devem ser tratadas como sinônimos.
 */
export const BODY_METRICS_CATALOG: readonly BodyMetricDefinitionSpec[] = [
  {
    code: "weight_kg",
    namePt: "Peso corporal",
    unit: "kg",
    altUnit: null,
    category: "BASICO",
    isEstimatedByDefault: false,
    isProprietaryIndex: false,
    isComparableAcrossVendors: true,
    descriptionPt: "Massa corporal total registrada em quilogramas.",
    sortOrder: 1,
  },
  {
    code: "height_cm",
    namePt: "Altura",
    unit: "cm",
    altUnit: null,
    category: "BASICO",
    isEstimatedByDefault: false,
    isProprietaryIndex: false,
    isComparableAcrossVendors: true,
    descriptionPt: "Estatura em centímetros utilizada para cálculo de IMC.",
    sortOrder: 2,
  },
  {
    code: "bmi",
    namePt: "IMC",
    unit: "kg/m²",
    altUnit: null,
    category: "BASICO",
    isEstimatedByDefault: false,
    isProprietaryIndex: false,
    isComparableAcrossVendors: true,
    descriptionPt: "Índice de Massa Corporal calculado (peso ÷ altura²). Não constitui diagnóstico clínico isolado.",
    sortOrder: 3,
  },
  {
    code: "body_fat_pct",
    namePt: "Gordura corporal",
    unit: "%",
    altUnit: null,
    category: "COMPOSICAO",
    isEstimatedByDefault: true,
    isProprietaryIndex: false,
    isComparableAcrossVendors: true,
    descriptionPt: "Percentual estimado de tecido adiposo em relação ao peso total.",
    sortOrder: 4,
  },
  {
    code: "fat_mass_kg",
    namePt: "Massa de gordura",
    unit: "kg",
    altUnit: null,
    category: "COMPOSICAO",
    isEstimatedByDefault: true,
    isProprietaryIndex: false,
    isComparableAcrossVendors: true,
    descriptionPt: "Peso estimado correspondente à gordura corporal.",
    sortOrder: 5,
  },
  {
    code: "lean_mass_kg",
    namePt: "Massa magra",
    unit: "kg",
    altUnit: null,
    category: "COMPOSICAO",
    isEstimatedByDefault: true,
    isProprietaryIndex: false,
    isComparableAcrossVendors: true,
    descriptionPt: "Massa livre de gordura (inclui músculos, ossos, água e órgãos). Distinta de massa muscular.",
    sortOrder: 6,
  },
  {
    code: "muscle_mass_kg",
    namePt: "Massa muscular",
    unit: "kg",
    altUnit: null,
    category: "COMPOSICAO",
    isEstimatedByDefault: true,
    isProprietaryIndex: false,
    isComparableAcrossVendors: true,
    descriptionPt: "Estimativa da massa muscular total. Distinta da massa magra.",
    sortOrder: 7,
  },
  {
    code: "skeletal_muscle_mass",
    namePt: "Massa muscular esquelética",
    unit: "kg",
    altUnit: "%",
    category: "COMPOSICAO",
    isEstimatedByDefault: true,
    isProprietaryIndex: false,
    isComparableAcrossVendors: true,
    descriptionPt: "Estimativa do músculo esquelético voluntário (kg ou %).",
    sortOrder: 8,
  },
  {
    code: "subcutaneous_fat_pct",
    namePt: "Gordura subcutânea",
    unit: "%",
    altUnit: null,
    category: "COMPOSICAO",
    isEstimatedByDefault: true,
    isProprietaryIndex: false,
    isComparableAcrossVendors: true,
    descriptionPt: "Percentual estimado de gordura localizada sob a pele.",
    sortOrder: 9,
  },
  {
    code: "visceral_fat_index",
    namePt: "Gordura visceral",
    unit: "índice",
    altUnit: null,
    category: "COMPOSICAO",
    isEstimatedByDefault: true,
    isProprietaryIndex: true,
    isComparableAcrossVendors: false,
    descriptionPt: "Índice proprietário do fabricante. Não comparar diretamente entre marcas diferentes.",
    sortOrder: 10,
  },
  {
    code: "body_water",
    namePt: "Água corporal",
    unit: "%",
    altUnit: "kg",
    category: "COMPOSICAO",
    isEstimatedByDefault: true,
    isProprietaryIndex: false,
    isComparableAcrossVendors: true,
    descriptionPt: "Estimativa de água corporal total (% ou kg).",
    sortOrder: 11,
  },
  {
    code: "bone_mass_kg",
    namePt: "Massa óssea estimada",
    unit: "kg",
    altUnit: null,
    category: "COMPOSICAO",
    isEstimatedByDefault: true,
    isProprietaryIndex: false,
    isComparableAcrossVendors: true,
    descriptionPt: "Estimativa mineral óssea fornecida por balança de bioimpedância ou avaliação.",
    sortOrder: 12,
  },
  {
    code: "protein_pct",
    namePt: "Proteína corporal estimada",
    unit: "%",
    altUnit: null,
    category: "COMPOSICAO",
    isEstimatedByDefault: true,
    isProprietaryIndex: false,
    isComparableAcrossVendors: true,
    descriptionPt: "Estimativa percentual de proteína corporal reportada pelo equipamento.",
    sortOrder: 13,
  },
  {
    code: "bmr_kcal",
    namePt: "Metabolismo basal estimado",
    unit: "kcal/dia",
    altUnit: null,
    category: "METABOLISMO",
    isEstimatedByDefault: true,
    isProprietaryIndex: false,
    isComparableAcrossVendors: true,
    descriptionPt: "Gasto energético em repouso estimado. Não substitui calorimetria ou avaliação profissional.",
    sortOrder: 14,
  },
  {
    code: "metabolic_age_years",
    namePt: "Idade metabólica estimada",
    unit: "anos",
    altUnit: null,
    category: "METABOLISMO",
    isEstimatedByDefault: true,
    isProprietaryIndex: true,
    isComparableAcrossVendors: false,
    descriptionPt: "Índice proprietário do fabricante. Não comparar diretamente entre marcas diferentes.",
    sortOrder: 15,
  },
  {
    code: "heart_rate_bpm",
    namePt: "Frequência cardíaca",
    unit: "bpm",
    altUnit: null,
    category: "CARDIO",
    isEstimatedByDefault: false,
    isProprietaryIndex: false,
    isComparableAcrossVendors: true,
    descriptionPt: "Batimentos por minuto registrados durante a pesagem ou avaliação.",
    sortOrder: 16,
  },
] as const;

export const BODY_METRICS_BY_CODE: ReadonlyMap<string, BodyMetricDefinitionSpec> = new Map(
  BODY_METRICS_CATALOG.map((m) => [m.code, m]),
);

export interface BodyMeasurementInput {
  metricCode: string;
  value: number;
  unit?: string;
  origin?: BodyMetricOrigin;
  manufacturerScaleTag?: string | null;
  rawPayloadKey?: string | null;
}

export interface BodyMeasurementDTO {
  id: string;
  metricCode: string;
  namePt: string;
  value: number;
  unit: string;
  origin: BodyMetricOrigin;
  manufacturerScaleTag: string | null;
  isProprietaryIndex: boolean;
  rawPayloadKey: string | null;
}

export interface BodyAssessmentDTO {
  id: string;
  studentId: string;
  recordedByUserId: string | null;
  recordedByRole: string | null;
  connectedDeviceId: string | null;
  integrationConnectionId: string | null;
  physicalAssessmentId: string | null;
  measuredAt: string;
  localDate: string;
  syncedAt: string | null;
  weightKg: number;
  heightCm: number | null;
  bmi: number | null;
  sourceType: BodyDataSourceType;
  measurementOrigin: BodyMetricOrigin;
  deviceManufacturer: string | null;
  deviceModel: string | null;
  externalMeasurementId: string | null;
  needsUserConfirmation: boolean;
  confirmedAt: string | null;
  notes: string | null;
  measurements: BodyMeasurementDTO[];
  createdAt: string;
  updatedAt: string;
}

export interface BodyComparisonRow {
  metricCode: string;
  namePt: string;
  unit: string;
  baselineValue: number | null;
  currentValue: number | null;
  delta: number | null;
  deltaUnit: string;
  baselineOrigin: BodyMetricOrigin | null;
  currentOrigin: BodyMetricOrigin | null;
  isProprietaryIndex: boolean;
  comparable: boolean;
  incompatibilityReason: string | null;
}

export interface BodyComparisonResult {
  baselineId: string;
  baselineDate: string;
  baselineSource: BodyDataSourceType;
  baselineManufacturer: string | null;
  currentId: string;
  currentDate: string;
  currentSource: BodyDataSourceType;
  currentManufacturer: string | null;
  rows: BodyComparisonRow[];
  hasIncompatibleProprietaryMetrics: boolean;
}

export interface BodyMetricSeriesPoint {
  assessmentId: string;
  date: string;
  measuredAt: string;
  value: number;
  unit: string;
  origin: BodyMetricOrigin;
  sourceType: BodyDataSourceType;
  manufacturer: string | null;
}

export function round2(value: number): number {
  return Number(value.toFixed(2));
}

/**
 * Calcula IMC padrão (kg / m²). Não emite classificação clínica automática.
 */
export function computeBodyBmi(
  weightKg?: number | null,
  heightCm?: number | null,
): number | null {
  if (
    weightKg === null ||
    weightKg === undefined ||
    heightCm === null ||
    heightCm === undefined ||
    !Number.isFinite(weightKg) ||
    !Number.isFinite(heightCm) ||
    weightKg <= 0 ||
    heightCm <= 0
  ) {
    return null;
  }
  const heightM = heightCm / 100;
  return round2(weightKg / (heightM * heightM));
}

/**
 * Deriva somente indicadores matematicamente diretos (IMC, massa de gordura e massa magra)
 * quando ausentes, marcando explicitamente `origin: "CALCULATED"`.
 * NUNCA deriva massa muscular a partir de massa magra.
 */
export function computeDerivedBodyMetrics(
  weightKg: number,
  heightCm: number | null | undefined,
  inputs: BodyMeasurementInput[],
): { bmi: number | null; derived: BodyMeasurementInput[] } {
  const existingCodes = new Set(inputs.map((i) => i.metricCode));
  const derived: BodyMeasurementInput[] = [];
  const bmi = computeBodyBmi(weightKg, heightCm);

  if (bmi !== null && !existingCodes.has("bmi")) {
    derived.push({
      metricCode: "bmi",
      value: bmi,
      unit: "kg/m²",
      origin: "CALCULATED",
    });
  }

  const bodyFatEntry = inputs.find((i) => i.metricCode === "body_fat_pct");
  if (
    bodyFatEntry &&
    Number.isFinite(bodyFatEntry.value) &&
    bodyFatEntry.value >= 0 &&
    bodyFatEntry.value < 100 &&
    weightKg > 0
  ) {
    const fatMass = round2((weightKg * bodyFatEntry.value) / 100);
    const leanMass = round2(weightKg - fatMass);

    if (!existingCodes.has("fat_mass_kg")) {
      derived.push({
        metricCode: "fat_mass_kg",
        value: fatMass,
        unit: "kg",
        origin: "CALCULATED",
      });
    }
    if (!existingCodes.has("lean_mass_kg")) {
      derived.push({
        metricCode: "lean_mass_kg",
        value: leanMass,
        unit: "kg",
        origin: "CALCULATED",
      });
    }
  }

  return { bmi, derived };
}

function getMetricSnapshot(
  assessment: BodyAssessmentDTO,
  metricCode: string,
): {
  value: number | null;
  unit: string;
  origin: BodyMetricOrigin | null;
  manufacturerTag: string | null;
} {
  const def = BODY_METRICS_BY_CODE.get(metricCode);
  const fallbackUnit = def?.unit ?? "";

  if (metricCode === "weight_kg") {
    return {
      value: Number.isFinite(assessment.weightKg) ? assessment.weightKg : null,
      unit: "kg",
      origin: assessment.measurementOrigin,
      manufacturerTag: assessment.deviceManufacturer,
    };
  }
  if (metricCode === "height_cm") {
    return {
      value:
        assessment.heightCm !== null && Number.isFinite(assessment.heightCm)
          ? assessment.heightCm
          : null,
      unit: "cm",
      origin: assessment.heightCm !== null ? assessment.measurementOrigin : null,
      manufacturerTag: assessment.deviceManufacturer,
    };
  }
  if (metricCode === "bmi") {
    const found = assessment.measurements.find((m) => m.metricCode === "bmi");
    if (found) {
      return {
        value: found.value,
        unit: found.unit,
        origin: found.origin,
        manufacturerTag: found.manufacturerScaleTag ?? assessment.deviceManufacturer,
      };
    }
    return {
      value:
        assessment.bmi !== null && Number.isFinite(assessment.bmi)
          ? assessment.bmi
          : null,
      unit: "kg/m²",
      origin: assessment.bmi !== null ? "CALCULATED" : null,
      manufacturerTag: assessment.deviceManufacturer,
    };
  }

  const found = assessment.measurements.find((m) => m.metricCode === metricCode);
  if (!found) {
    return { value: null, unit: fallbackUnit, origin: null, manufacturerTag: null };
  }
  return {
    value: found.value,
    unit: found.unit,
    origin: found.origin,
    manufacturerTag: found.manufacturerScaleTag ?? assessment.deviceManufacturer,
  };
}

/**
 * Calcula comparativo neutro entre duas avaliações reais.
 * - Valores ausentes permanecem `null` (nunca `0`).
 * - Índices proprietários de fabricantes diferentes não são subtraídos automaticamente.
 * - Não classifica aumento/redução como positivo ou negativo.
 */
export function computeBodyComparison(
  baseline: BodyAssessmentDTO,
  current: BodyAssessmentDTO,
): BodyComparisonResult {
  const rows: BodyComparisonRow[] = [];
  let hasIncompatibleProprietaryMetrics = false;

  for (const def of BODY_METRICS_CATALOG) {
    const a = getMetricSnapshot(baseline, def.code);
    const b = getMetricSnapshot(current, def.code);

    if (a.value === null && b.value === null) {
      continue;
    }

    const unit = b.unit || a.unit || def.unit;
    const deltaUnit = unit === "%" ? "p.p." : unit;

    let comparable = true;
    let incompatibilityReason: string | null = null;

    if (def.isProprietaryIndex && a.value !== null && b.value !== null) {
      const tagA = (a.manufacturerTag ?? "").trim().toLowerCase();
      const tagB = (b.manufacturerTag ?? "").trim().toLowerCase();
      if (tagA !== tagB && (tagA.length > 0 || tagB.length > 0)) {
        comparable = false;
        hasIncompatibleProprietaryMetrics = true;
        incompatibilityReason = `Índice proprietário de fabricantes distintos (${a.manufacturerTag || "Manual"} vs ${b.manufacturerTag || "Manual"}). Comparação direta bloqueada.`;
      }
    }

    if (a.value !== null && b.value !== null && a.unit !== b.unit) {
      comparable = false;
      incompatibilityReason = `Unidades distintas (${a.unit} vs ${b.unit}).`;
    }

    const delta =
      comparable && a.value !== null && b.value !== null
        ? round2(b.value - a.value)
        : null;

    rows.push({
      metricCode: def.code,
      namePt: def.namePt,
      unit,
      baselineValue: a.value,
      currentValue: b.value,
      delta,
      deltaUnit,
      baselineOrigin: a.origin,
      currentOrigin: b.origin,
      isProprietaryIndex: def.isProprietaryIndex,
      comparable,
      incompatibilityReason,
    });
  }

  return {
    baselineId: baseline.id,
    baselineDate: baseline.localDate,
    baselineSource: baseline.sourceType,
    baselineManufacturer: baseline.deviceManufacturer,
    currentId: current.id,
    currentDate: current.localDate,
    currentSource: current.sourceType,
    currentManufacturer: current.deviceManufacturer,
    rows,
    hasIncompatibleProprietaryMetrics,
  };
}

function parseIsoDateUtc(dateStr: string): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1, 12, 0, 0));
}

function toIsoDateUtc(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function diffDaysUtc(aStr: string, bStr: string): number {
  const a = parseIsoDateUtc(aStr).getTime();
  const b = parseIsoDateUtc(bStr).getTime();
  return Math.round((b - a) / 86_400_000);
}

export interface WeighingScheduleRule {
  enabled: boolean;
  frequency: WeighingFrequency;
  customIntervalDays?: number | null;
  daysOfWeek: number[];
  anchorDate?: string | null;
}

export function isWeighingScheduledOnDate(
  rule: WeighingScheduleRule | null | undefined,
  dateStr: string,
): boolean {
  if (!rule || !rule.enabled) return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;

  const anchor = rule.anchorDate && /^\d{4}-\d{2}-\d{2}$/.test(rule.anchorDate)
    ? rule.anchorDate
    : dateStr;
  const delta = diffDaysUtc(anchor, dateStr);
  if (delta < 0 && rule.anchorDate) return false;

  const dt = parseIsoDateUtc(dateStr);
  const dow = dt.getUTCDay();

  switch (rule.frequency) {
    case "DAILY":
      return true;
    case "WEEKLY": {
      const days = rule.daysOfWeek.length > 0 ? rule.daysOfWeek : [1];
      return days.includes(dow);
    }
    case "BIWEEKLY": {
      const days = rule.daysOfWeek.length > 0 ? rule.daysOfWeek : [1];
      if (!days.includes(dow)) return false;
      const weeks = Math.floor(Math.abs(delta) / 7);
      return weeks % 2 === 0;
    }
    case "MONTHLY": {
      const anchorDay = Number(anchor.slice(8, 10));
      const targetDay = Number(dateStr.slice(8, 10));
      const lastDayOfMonth = new Date(
        Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0),
      ).getUTCDate();
      return targetDay === Math.min(anchorDay, lastDayOfMonth);
    }
    case "CUSTOM": {
      const interval = Math.max(1, Math.min(365, rule.customIntervalDays ?? 7));
      return delta % interval === 0;
    }
    default:
      return false;
  }
}

export function computeNextWeighingDate(
  rule: WeighingScheduleRule | null | undefined,
  fromDateStr: string,
  includeToday = false,
): string | null {
  if (!rule || !rule.enabled) return null;
  const startOffset = includeToday ? 0 : 1;
  const base = parseIsoDateUtc(fromDateStr);

  for (let i = startOffset; i <= 400; i++) {
    const candidate = new Date(base.getTime());
    candidate.setUTCDate(candidate.getUTCDate() + i);
    const iso = toIsoDateUtc(candidate);
    if (isWeighingScheduledOnDate(rule, iso)) {
      return iso;
    }
  }
  return null;
}

export function filterAssessmentsByPeriod<T extends { localDate: string }>(
  assessments: T[],
  period: EvolutionPeriodFilter,
  customStart?: string | null,
  customEnd?: string | null,
  refDateStr?: string,
): T[] {
  if (period === "all") return assessments;

  const refDate = refDateStr && /^\d{4}-\d{2}-\d{2}$/.test(refDateStr)
    ? parseIsoDateUtc(refDateStr)
    : new Date();

  if (period === "custom") {
    return assessments.filter((a) => {
      if (customStart && a.localDate < customStart) return false;
      if (customEnd && a.localDate > customEnd) return false;
      return true;
    });
  }

  const daysMap: Record<Exclude<EvolutionPeriodFilter, "all" | "custom">, number> = {
    "7d": 7,
    "30d": 30,
    "90d": 90,
    "6m": 183,
    "1y": 365,
  };
  const cutoff = new Date(refDate.getTime());
  cutoff.setUTCDate(cutoff.getUTCDate() - daysMap[period]);
  const cutoffIso = toIsoDateUtc(cutoff);

  return assessments.filter((a) => a.localDate >= cutoffIso);
}

/**
 * Constrói série temporal apenas com valores reais registrados (sem zeros artificiais).
 */
export function buildMetricSeries(
  assessments: BodyAssessmentDTO[],
  metricCode: string,
): BodyMetricSeriesPoint[] {
  const ordered = [...assessments].sort(
    (a, b) => new Date(a.measuredAt).getTime() - new Date(b.measuredAt).getTime(),
  );
  const points: BodyMetricSeriesPoint[] = [];

  for (const a of ordered) {
    const snap = getMetricSnapshot(a, metricCode);
    if (snap.value === null || !Number.isFinite(snap.value)) continue;
    points.push({
      assessmentId: a.id,
      date: a.localDate,
      measuredAt: a.measuredAt,
      value: snap.value,
      unit: snap.unit,
      origin: snap.origin ?? a.measurementOrigin,
      sourceType: a.sourceType,
      manufacturer: snap.manufacturerTag ?? a.deviceManufacturer,
    });
  }

  return points;
}

export function formatSourceLabelPt(source: BodyDataSourceType): string {
  switch (source) {
    case "MANUAL_SIMPLE":
      return "Manual";
    case "MANUAL_COMPLETE":
      return "Manual (completa)";
    case "PROFESSIONAL_ASSESSMENT":
      return "Avaliação profissional";
    case "BLUETOOTH_SCALE":
      return "Balança Bluetooth";
    case "WITHINGS_API":
      return "Withings (API)";
    case "APPLE_HEALTHKIT":
      return "Apple HealthKit";
    case "ANDROID_HEALTH_CONNECT":
      return "Health Connect";
    case "GARMIN_API":
      return "Garmin (API)";
    case "OTHER_API":
      return "Integração externa";
  }
}

export function formatOriginLabelPt(origin: BodyMetricOrigin): string {
  switch (origin) {
    case "MEASURED":
      return "Medido";
    case "ESTIMATED":
      return "Estimado";
    case "CALCULATED":
      return "Calculado";
    case "MANUAL":
      return "Manual";
  }
}

export function formatDeltaPt(
  delta: number | null,
  unit: string,
): string {
  if (delta === null || !Number.isFinite(delta)) return "—";
  if (delta === 0) return `0 ${unit}`.trim();
  const sign = delta > 0 ? "+" : "−";
  const abs = Math.abs(delta).toLocaleString("pt-BR", {
    minimumFractionDigits: Math.abs(delta) % 1 === 0 ? 0 : 1,
    maximumFractionDigits: 2,
  });
  return `${sign}${abs} ${unit}`.trim();
}
