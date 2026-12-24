import { z } from "zod";

/**
 * Contratos do módulo Atividades (seguro para o cliente: sem acesso ao banco).
 * Atividades livres de qualquer modalidade, registradas à mão ou trazidas de relógios/apps.
 */

export type ActivityModalityGroup = "BIKE" | "WATER" | "FOOT" | "GYM" | "MIND_BODY" | "SPORT" | "OTHER";

export const ACTIVITY_MODALITIES = [
  { key: "BIKE_ROAD", label: "Bike (estrada)", group: "BIKE", hasDistance: true },
  { key: "BIKE_INDOOR", label: "Bike indoor / ergométrica", group: "BIKE", hasDistance: true },
  { key: "BIKE_MTB", label: "Mountain bike", group: "BIKE", hasDistance: true },
  { key: "HYROX", label: "Hyrox", group: "GYM", hasDistance: true },
  { key: "SWIM_POOL", label: "Natação (piscina)", group: "WATER", hasDistance: true },
  { key: "SWIM_OPEN", label: "Natação (águas abertas)", group: "WATER", hasDistance: true },
  { key: "WALK", label: "Caminhada", group: "FOOT", hasDistance: true },
  { key: "HIKE", label: "Trilha", group: "FOOT", hasDistance: true },
  { key: "RUN", label: "Corrida", group: "FOOT", hasDistance: true },
  { key: "FUNCTIONAL", label: "Funcional / cross", group: "GYM", hasDistance: false },
  { key: "HIIT", label: "HIIT", group: "GYM", hasDistance: false },
  { key: "STRENGTH", label: "Musculação", group: "GYM", hasDistance: false },
  { key: "ROWING", label: "Remo", group: "WATER", hasDistance: true },
  { key: "ELLIPTICAL", label: "Elíptico", group: "GYM", hasDistance: true },
  { key: "PILATES", label: "Pilates", group: "MIND_BODY", hasDistance: false },
  { key: "YOGA", label: "Yoga", group: "MIND_BODY", hasDistance: false },
  { key: "MARTIAL_ARTS", label: "Lutas", group: "SPORT", hasDistance: false },
  { key: "DANCE", label: "Dança", group: "SPORT", hasDistance: false },
  { key: "SOCCER", label: "Futebol", group: "SPORT", hasDistance: true },
  { key: "RACKET", label: "Beach tennis / tênis", group: "SPORT", hasDistance: false },
  { key: "VOLLEYBALL", label: "Vôlei", group: "SPORT", hasDistance: false },
  { key: "BASKETBALL", label: "Basquete", group: "SPORT", hasDistance: false },
  { key: "CLIMBING", label: "Escalada", group: "SPORT", hasDistance: false },
  { key: "OTHER", label: "Outra atividade", group: "OTHER", hasDistance: true },
] as const satisfies ReadonlyArray<{
  key: string;
  label: string;
  group: ActivityModalityGroup;
  hasDistance: boolean;
}>;

export type ActivityModality = (typeof ACTIVITY_MODALITIES)[number]["key"];
export const ACTIVITY_MODALITY_KEYS = ACTIVITY_MODALITIES.map((m) => m.key) as [
  ActivityModality,
  ...ActivityModality[],
];

export function modalityLabel(key: string): string {
  return ACTIVITY_MODALITIES.find((m) => m.key === key)?.label ?? "Outra atividade";
}

export const ACTIVITY_SOURCES = [
  "MANUAL",
  "FILE_IMPORT",
  "GARMIN",
  "POLAR",
  "APPLE_HEALTH",
  "HEALTH_CONNECT",
  "STRAVA",
] as const;
export type ActivitySource = (typeof ACTIVITY_SOURCES)[number];

export const SOURCE_LABELS: Record<ActivitySource, string> = {
  MANUAL: "Registro manual",
  FILE_IMPORT: "Arquivo importado",
  GARMIN: "Garmin",
  POLAR: "Polar",
  APPLE_HEALTH: "Apple Saúde",
  HEALTH_CONNECT: "Health Connect",
  STRAVA: "Strava",
};

/** Prioridade quando a mesma atividade chega por duas fontes (maior vence). */
export const SOURCE_PRIORITY: Record<ActivitySource, number> = {
  GARMIN: 40,
  POLAR: 40,
  APPLE_HEALTH: 40,
  HEALTH_CONNECT: 40,
  FILE_IMPORT: 30,
  STRAVA: 20,
  MANUAL: 10,
};

export const ACTIVITY_STATUSES = ["ACTIVE", "DUPLICATE", "LINKED", "DELETED"] as const;
export type ActivityStatus = (typeof ACTIVITY_STATUSES)[number];

/**
 * Tradução dos tipos das fontes (chave em minúsculas, sem espaços/sublinhados) para a modalidade.
 * Strava: sport_type/type. FIT: sport/sub_sport. Apple: HKWorkoutActivityType sem prefixo.
 */
export const EXTERNAL_TYPE_MAP: Record<string, ActivityModality> = {
  // Bike
  ride: "BIKE_ROAD",
  roadbike: "BIKE_ROAD",
  roadbiking: "BIKE_ROAD",
  cycling: "BIKE_ROAD",
  road: "BIKE_ROAD",
  gravelride: "BIKE_ROAD",
  ebikeride: "BIKE_ROAD",
  virtualride: "BIKE_INDOOR",
  indoorcycling: "BIKE_INDOOR",
  spinning: "BIKE_INDOOR",
  mountainbikeride: "BIKE_MTB",
  mountain: "BIKE_MTB",
  mountainbiking: "BIKE_MTB",
  // Água
  swim: "SWIM_POOL",
  swimming: "SWIM_POOL",
  lapswimming: "SWIM_POOL",
  poolswimming: "SWIM_POOL",
  openwater: "SWIM_OPEN",
  openwaterswimming: "SWIM_OPEN",
  rowing: "ROWING",
  indoorrowing: "ROWING",
  // A pé
  walk: "WALK",
  walking: "WALK",
  hike: "HIKE",
  hiking: "HIKE",
  run: "RUN",
  running: "RUN",
  trailrun: "RUN",
  virtualrun: "RUN",
  treadmill: "RUN",
  treadmillrunning: "RUN",
  // Academia
  weighttraining: "STRENGTH",
  traditionalstrengthtraining: "STRENGTH",
  functionalstrengthtraining: "FUNCTIONAL",
  strengthtraining: "STRENGTH",
  training: "FUNCTIONAL",
  crossfit: "FUNCTIONAL",
  crosstraining: "FUNCTIONAL",
  circuittraining: "FUNCTIONAL",
  workout: "FUNCTIONAL",
  highintensityintervaltraining: "HIIT",
  hiit: "HIIT",
  hyrox: "HYROX",
  elliptical: "ELLIPTICAL",
  fitnessequipment: "ELLIPTICAL",
  // Corpo e mente
  pilates: "PILATES",
  yoga: "YOGA",
  // Esportes
  martialarts: "MARTIAL_ARTS",
  boxing: "MARTIAL_ARTS",
  kickboxing: "MARTIAL_ARTS",
  dance: "DANCE",
  cardiodance: "DANCE",
  soccer: "SOCCER",
  football: "SOCCER",
  tennis: "RACKET",
  padel: "RACKET",
  pickleball: "RACKET",
  badminton: "RACKET",
  volleyball: "VOLLEYBALL",
  basketball: "BASKETBALL",
  rockclimbing: "CLIMBING",
  climbing: "CLIMBING",
};

export function mapExternalType(_source: ActivitySource, rawType: string | null | undefined): ActivityModality {
  if (!rawType) return "OTHER";
  const key = rawType.toLowerCase().replace(/^hkworkoutactivitytype/, "").replace(/[\s_-]/g, "");
  return EXTERNAL_TYPE_MAP[key] ?? "OTHER";
}

export const manualActivityInput = z
  .object({
    modality: z.enum(ACTIVITY_MODALITY_KEYS, { message: "Escolha a modalidade." }),
    startedAt: z.iso.datetime({ message: "Data e hora inválidas." }),
    durationSeconds: z
      .number()
      .int()
      .min(60, "A duração mínima é 1 minuto.")
      .max(86400, "A duração máxima é 24 horas."),
    distanceKm: z.number().min(0, "Distância inválida.").max(1000, "Distância acima do limite.").optional().nullable(),
    calories: z.number().int().min(0, "Calorias inválidas.").max(10000, "Calorias acima do limite.").optional().nullable(),
    avgHr: z.number().int().min(30, "Frequência cardíaca inválida.").max(240, "Frequência cardíaca inválida.").optional().nullable(),
    maxHr: z.number().int().min(30, "Frequência cardíaca inválida.").max(240, "Frequência cardíaca inválida.").optional().nullable(),
    rpe: z.number().int().min(1).max(10).optional().nullable(),
    notes: z.string().trim().max(500, "Observação com no máximo 500 caracteres.").optional().nullable(),
  })
  .refine((v) => v.avgHr == null || v.maxHr == null || v.maxHr >= v.avgHr, {
    message: "A FC máxima não pode ser menor que a média.",
    path: ["maxHr"],
  });
export type ManualActivityInput = z.infer<typeof manualActivityInput>;

export const activityPatchInput = z.object({
  modality: z.enum(ACTIVITY_MODALITY_KEYS).optional(),
  notes: z.string().trim().max(500).optional().nullable(),
  rpe: z.number().int().min(1).max(10).optional().nullable(),
  hiddenFromProfessional: z.boolean().optional(),
  routeSharedWithProfessional: z.boolean().optional(),
});
export type ActivityPatchInput = z.infer<typeof activityPatchInput>;

// ─── Formatação (cliente e servidor) ─────────────────────────────

/** 5400 → "1h30", 1500 → "25 min", 45 → "1 min". */
export function formatActivityDuration(seconds: number | null | undefined): string {
  if (!seconds || seconds <= 0) return "—";
  const totalMin = Math.max(1, Math.round(seconds / 60));
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h}h` : `${h}h${String(m).padStart(2, "0")}`;
}

/** 42300 → "42,3 km", 800 → "800 m". */
export function formatActivityDistance(meters: number | null | undefined): string {
  if (meters == null || meters <= 0) return "—";
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1, minimumFractionDigits: 1 })} km`;
}

export function formatCalories(kcal: number | null | undefined): string {
  return kcal == null ? "—" : `${kcal.toLocaleString("pt-BR")} kcal`;
}

/** Tipo serializado de atividade (datas viram texto na API). */
export type ActivityDTO = {
  id: string;
  modality: string;
  title: string | null;
  source: string;
  startedAt: string;
  endedAt: string | null;
  localDate: string;
  durationSeconds: number | null;
  movingSeconds: number | null;
  distanceM: number | null;
  calories: number | null;
  caloriesSource: string | null;
  avgHr: number | null;
  maxHr: number | null;
  elevationGainM: number | null;
  avgSpeedKmh: number | null;
  avgPaceSecPerKm: number | null;
  avgCadence: number | null;
  avgPowerW: number | null;
  lapsJson: Array<{ durationSeconds: number; distanceM: number | null; avgHr: number | null; calories: number | null }> | null;
  hrZonesJson: number[] | null;
  routeJson: Array<[number, number, number | null, number]> | null;
  extraJson: Record<string, unknown> | null;
  rpe: number | null;
  notes: string | null;
  ownerOnly: boolean;
  hiddenFromProfessional: boolean;
  routeSharedWithProfessional: boolean;
  status: string;
  linkedWorkoutSessionId: string | null;
  linkedRunningSessionId: string | null;
};
