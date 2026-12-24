import crypto from "node:crypto";
import { Decoder, Stream } from "@garmin/fitsdk";
import { XMLParser } from "fast-xml-parser";
import { HttpError } from "@/modules/tenant/guard";
import { mapExternalType } from "./contracts";
import { saveActivity, type NormalizedActivity } from "./service";

/**
 * Importação de arquivos exportados por relógios/apps (.FIT, .GPX, .TCX).
 * Só no servidor: o SDK FIT da Garmin não pode ir para o bundle do cliente (licença).
 * O arquivo original não é guardado; só os dados extraídos.
 */

export type ParsedActivity = Omit<NormalizedActivity, "source">;

export const MAX_FILE_BYTES = 20 * 1024 * 1024;
const MAX_ROUTE_POINTS = 2000;

type Point = { t: number; lat?: number; lon?: number; ele?: number; hr?: number };

const invalid = () => new HttpError(400, "INVALID_FILE", "Arquivo inválido ou não reconhecido.");

// ─── Cálculos puros ──────────────────────────────────────────────

export function haversineM(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

function routeDistanceM(points: Point[]): number {
  let total = 0;
  let prev: Point | null = null;
  for (const p of points) {
    if (p.lat == null || p.lon == null) continue;
    if (prev) total += haversineM(prev.lat!, prev.lon!, p.lat, p.lon);
    prev = p;
  }
  return total;
}

function elevationGainM(points: Point[]): number | null {
  const eles = points.map((p) => p.ele).filter((e): e is number => typeof e === "number");
  if (eles.length < 2) return null;
  let gain = 0;
  for (let i = 1; i < eles.length; i++) if (eles[i] > eles[i - 1]) gain += eles[i] - eles[i - 1];
  return Number(gain.toFixed(1));
}

function hrStats(points: Point[]): { avg: number | null; max: number | null } {
  const hrs = points.map((p) => p.hr).filter((h): h is number => typeof h === "number" && h > 0);
  if (!hrs.length) return { avg: null, max: null };
  return { avg: Math.round(hrs.reduce((s, h) => s + h, 0) / hrs.length), max: Math.max(...hrs) };
}

/** Tempo (s) em 5 zonas pelo % da FC máxima da própria atividade: <60, 60–70, 70–80, 80–90, ≥90. */
function hrZones(points: Point[], maxHr: number | null): number[] | null {
  if (!maxHr) return null;
  const zones = [0, 0, 0, 0, 0];
  let any = false;
  for (let i = 1; i < points.length; i++) {
    const hr = points[i].hr;
    if (!hr) continue;
    const dt = Math.max(0, Math.round((points[i].t - points[i - 1].t) / 1000));
    const pct = hr / maxHr;
    const z = pct < 0.6 ? 0 : pct < 0.7 ? 1 : pct < 0.8 ? 2 : pct < 0.9 ? 3 : 4;
    zones[z] += dt;
    any = true;
  }
  return any ? zones : null;
}

/** Rota como [lat, lon, ele|null, segundos desde o início], amostrada para no máximo 2.000 pontos. */
function buildRoute(points: Point[]): Array<[number, number, number | null, number]> | null {
  const geo = points.filter((p) => p.lat != null && p.lon != null);
  if (!geo.length) return null;
  const step = Math.max(1, Math.ceil(geo.length / MAX_ROUTE_POINTS));
  const t0 = geo[0].t;
  const out: Array<[number, number, number | null, number]> = [];
  for (let i = 0; i < geo.length; i += step) {
    const p = geo[i];
    out.push([Number(p.lat!.toFixed(6)), Number(p.lon!.toFixed(6)), p.ele ?? null, Math.round((p.t - t0) / 1000)]);
  }
  return out;
}

const num = (v: unknown): number | undefined => {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  return Number.isFinite(n) ? n : undefined;
};
const arr = <T>(v: T | T[] | undefined | null): T[] => (v == null ? [] : Array.isArray(v) ? v : [v]);

function fromPoints(
  base: Omit<ParsedActivity, "startedAt" | "modality" | "externalId">,
  points: Point[],
): Partial<ParsedActivity> {
  const hr = hrStats(points);
  const maxHr = base.maxHr ?? hr.max;
  return {
    avgHr: base.avgHr ?? hr.avg,
    maxHr,
    elevationGainM: base.elevationGainM ?? elevationGainM(points),
    hrZonesJson: hrZones(points, maxHr),
    routeJson: buildRoute(points),
  };
}

// ─── FIT ─────────────────────────────────────────────────────────

const SEMICIRCLE_TO_DEG = 180 / 2 ** 31;

type FitMessages = {
  sessionMesgs?: Array<Record<string, unknown>>;
  lapMesgs?: Array<Record<string, unknown>>;
  recordMesgs?: Array<Record<string, unknown>>;
};

function parseFit(bytes: Uint8Array): Omit<ParsedActivity, "externalId"> {
  // Buffer direto (sem converter para array de números: arquivos de até 20 MB)
  const stream = Stream.fromBuffer(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength));
  const decoder = new Decoder(stream);
  if (!decoder.isFIT()) throw invalid();
  const { messages, errors } = decoder.read({ convertDateTimesToDates: true, mergeHeartRates: true }) as {
    messages: FitMessages;
    errors: unknown[];
  };
  const session = messages.sessionMesgs?.[0];
  if (!session || (errors.length && !session)) throw invalid();

  const startedAt = session.startTime instanceof Date ? session.startTime : null;
  if (!startedAt) throw invalid();
  const subSport = typeof session.subSport === "string" && session.subSport !== "generic" ? session.subSport : null;
  const subModality = subSport ? mapExternalType("FILE_IMPORT", subSport) : "OTHER";
  const modality = subModality !== "OTHER" ? subModality : mapExternalType("FILE_IMPORT", String(session.sport ?? ""));

  const points: Point[] = (messages.recordMesgs ?? [])
    .filter((r) => r.timestamp instanceof Date)
    .map((r) => ({
      t: (r.timestamp as Date).getTime(),
      lat: num(r.positionLat) != null ? num(r.positionLat)! * SEMICIRCLE_TO_DEG : undefined,
      lon: num(r.positionLong) != null ? num(r.positionLong)! * SEMICIRCLE_TO_DEG : undefined,
      ele: num(r.enhancedAltitude) ?? num(r.altitude),
      hr: num(r.heartRate),
    }));

  const durationSeconds = Math.round(num(session.totalElapsedTime) ?? num(session.totalTimerTime) ?? 0) || null;
  const calories = num(session.totalCalories);
  const avgSpeedMs = num(session.enhancedAvgSpeed) ?? num(session.avgSpeed);
  const base = {
    durationSeconds,
    movingSeconds: num(session.totalTimerTime) != null ? Math.round(num(session.totalTimerTime)!) : null,
    distanceM: num(session.totalDistance) ?? null,
    calories: calories != null ? Math.round(calories) : null,
    caloriesSource: calories != null ? ("DEVICE" as const) : null,
    avgHr: num(session.avgHeartRate) ?? null,
    maxHr: num(session.maxHeartRate) ?? null,
    elevationGainM: num(session.totalAscent) ?? null,
    avgSpeedKmh: avgSpeedMs != null ? Number((avgSpeedMs * 3.6).toFixed(2)) : null,
    avgCadence: num(session.avgCadence) ?? null,
    avgPowerW: num(session.avgPower) ?? null,
    lapsJson: (messages.lapMesgs ?? []).map((l) => ({
      durationSeconds: Math.round(num(l.totalElapsedTime) ?? 0),
      distanceM: num(l.totalDistance) ?? null,
      avgHr: num(l.avgHeartRate) ?? null,
      calories: num(l.totalCalories) ?? null,
    })),
  };
  const fromP = fromPoints(base, points);
  return {
    ...base,
    ...fromP,
    distanceM: base.distanceM ?? (points.length ? Math.round(routeDistanceM(points)) : null),
    modality,
    startedAt,
  };
}

// ─── GPX / TCX ───────────────────────────────────────────────────

const xml = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "", removeNSPrefix: true });

function parseGpx(doc: Record<string, unknown>): Omit<ParsedActivity, "externalId"> {
  const gpx = doc.gpx as Record<string, unknown>;
  const trk = arr(gpx.trk as Record<string, unknown> | Record<string, unknown>[])[0];
  if (!trk) throw invalid();
  const points: Point[] = arr(trk.trkseg as Record<string, unknown> | Record<string, unknown>[])
    .flatMap((seg) => arr(seg.trkpt as Record<string, unknown> | Record<string, unknown>[]))
    .map((p) => {
      const ext = (p.extensions as Record<string, unknown> | undefined)?.TrackPointExtension as
        | Record<string, unknown>
        | undefined;
      return {
        t: Date.parse(String(p.time ?? "")),
        lat: num(p.lat),
        lon: num(p.lon),
        ele: num(p.ele),
        hr: num(ext?.hr),
      };
    })
    .filter((p) => Number.isFinite(p.t));
  if (!points.length) throw invalid();

  const durationSeconds = Math.round((points[points.length - 1].t - points[0].t) / 1000) || null;
  const distanceM = Math.round(routeDistanceM(points) * 10) / 10;
  const base = {
    title: typeof trk.name === "string" ? trk.name : null,
    durationSeconds,
    distanceM: distanceM || null,
    calories: null,
    caloriesSource: null,
    avgSpeedKmh: durationSeconds && distanceM ? Number(((distanceM / durationSeconds) * 3.6).toFixed(2)) : null,
  };
  return {
    ...base,
    ...fromPoints(base, points),
    modality: mapExternalType("FILE_IMPORT", typeof trk.type === "string" ? trk.type : null),
    startedAt: new Date(points[0].t),
  };
}

function parseTcx(doc: Record<string, unknown>): Omit<ParsedActivity, "externalId"> {
  const db = doc.TrainingCenterDatabase as Record<string, unknown>;
  const activity = arr(
    (db.Activities as Record<string, unknown> | undefined)?.Activity as Record<string, unknown> | Record<string, unknown>[],
  )[0];
  if (!activity) throw invalid();
  const laps = arr(activity.Lap as Record<string, unknown> | Record<string, unknown>[]);
  if (!laps.length) throw invalid();

  const valueOf = (v: unknown) => num((v as Record<string, unknown> | undefined)?.Value);
  const points: Point[] = laps
    .flatMap((l) => arr((l.Track as Record<string, unknown> | undefined)?.Trackpoint as Record<string, unknown>[]))
    .map((tp) => {
      const pos = tp.Position as Record<string, unknown> | undefined;
      return {
        t: Date.parse(String(tp.Time ?? "")),
        lat: num(pos?.LatitudeDegrees),
        lon: num(pos?.LongitudeDegrees),
        ele: num(tp.AltitudeMeters),
        hr: valueOf(tp.HeartRateBpm),
      };
    })
    .filter((p) => Number.isFinite(p.t));

  const sum = (key: string) => laps.reduce((s, l) => s + (num(l[key]) ?? 0), 0);
  const durationSeconds = Math.round(sum("TotalTimeSeconds")) || null;
  const distanceM = sum("DistanceMeters") || null;
  const hasCalories = laps.some((l) => num(l.Calories) != null);
  const lapAvg = laps
    .map((l) => ({ hr: valueOf(l.AverageHeartRateBpm), sec: num(l.TotalTimeSeconds) ?? 0 }))
    .filter((x) => x.hr != null && x.sec > 0);
  const avgHr = lapAvg.length
    ? Math.round(lapAvg.reduce((s, x) => s + x.hr! * x.sec, 0) / lapAvg.reduce((s, x) => s + x.sec, 0))
    : null;
  const lapMax = laps.map((l) => valueOf(l.MaximumHeartRateBpm)).filter((v): v is number => v != null);

  const startRaw = (laps[0].StartTime as string | undefined) ?? (activity.Id as string | undefined);
  const startedAt = new Date(String(startRaw));
  if (Number.isNaN(startedAt.getTime())) throw invalid();

  const base = {
    durationSeconds,
    distanceM,
    calories: hasCalories ? Math.round(sum("Calories")) : null,
    caloriesSource: hasCalories ? ("DEVICE" as const) : null,
    avgHr,
    maxHr: lapMax.length ? Math.max(...lapMax) : null,
    avgSpeedKmh: durationSeconds && distanceM ? Number(((distanceM / durationSeconds) * 3.6).toFixed(2)) : null,
    lapsJson: laps.map((l) => ({
      durationSeconds: Math.round(num(l.TotalTimeSeconds) ?? 0),
      distanceM: num(l.DistanceMeters) ?? null,
      avgHr: valueOf(l.AverageHeartRateBpm) ?? null,
      calories: num(l.Calories) ?? null,
    })),
  };
  return {
    ...base,
    ...fromPoints(base, points),
    modality: mapExternalType("FILE_IMPORT", typeof activity.Sport === "string" ? activity.Sport : null),
    startedAt,
  };
}

// ─── Entrada ─────────────────────────────────────────────────────

function isFitHeader(bytes: Uint8Array): boolean {
  return bytes.length >= 12 && bytes[8] === 0x2e && bytes[9] === 0x46 && bytes[10] === 0x49 && bytes[11] === 0x54;
}

/** Detecta o formato pelo conteúdo (não pela extensão) e extrai a atividade. */
export function parseActivityFile(_fileName: string, bytes: Uint8Array): ParsedActivity {
  if (!bytes.length) throw invalid();
  const externalId = `file:${crypto.createHash("sha256").update(bytes).digest("hex")}`;
  let parsed: Omit<ParsedActivity, "externalId">;
  try {
    if (isFitHeader(bytes)) {
      parsed = parseFit(bytes);
    } else {
      const text = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
      const head = text.slice(0, 4096);
      if (!/<gpx[\s>]/i.test(head) && !/<TrainingCenterDatabase[\s>]/.test(head)) throw invalid();
      const doc = xml.parse(text) as Record<string, unknown>;
      parsed = doc.gpx ? parseGpx(doc) : parseTcx(doc);
    }
  } catch (err) {
    if (err instanceof HttpError) throw err;
    throw invalid();
  }
  return { ...parsed, externalId };
}

export async function importActivityFile(studentId: string, fileName: string, bytes: Uint8Array) {
  if (bytes.length > MAX_FILE_BYTES) {
    throw new HttpError(413, "FILE_TOO_LARGE", "Arquivo maior que 20 MB.");
  }
  const parsed = parseActivityFile(fileName, bytes);
  return saveActivity(studentId, { ...parsed, source: "FILE_IMPORT" }, { restoreDeleted: true });
}
