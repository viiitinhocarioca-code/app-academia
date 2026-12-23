import type { BodyMeasurementInput } from "../contracts";

export const BLE_WEIGHT_SCALE_SERVICE = 0x181d;
export const BLE_WEIGHT_MEASUREMENT_CHAR = 0x2a9d;
export const BLE_BODY_COMPOSITION_SERVICE = 0x181b;
export const BLE_BODY_COMPOSITION_CHAR = 0x2a9c;

const LB_TO_KG = 0.45359237;
const KJ_TO_KCAL = 0.239005736;

export interface ParsedBleWeightReading {
  weightKg: number;
  unitReported: "kg" | "lb";
  measuredAt: Date | null;
  bleUserId: number | null;
  bmi: number | null;
  heightCm: number | null;
}

export interface ParsedBleCompositionReading {
  bodyFatPercent: number | null;
  measuredAt: Date | null;
  bleUserId: number | null;
  bmrKcal: number | null;
  musclePercentage: number | null;
  muscleMassKg: number | null;
  fatFreeMassKg: number | null;
  softLeanMassKg: number | null;
  bodyWaterMassKg: number | null;
  impedanceOhm: number | null;
  weightKg: number | null;
  heightCm: number | null;
  measurements: BodyMeasurementInput[];
}

function readTimestamp(view: DataView, offset: number): { date: Date | null; nextOffset: number } {
  if (offset + 7 > view.byteLength) return { date: null, nextOffset: offset };
  const year = view.getUint16(offset, true);
  const month = view.getUint8(offset + 2);
  const day = view.getUint8(offset + 3);
  const hour = view.getUint8(offset + 4);
  const min = view.getUint8(offset + 5);
  const sec = view.getUint8(offset + 6);
  const isValid = year >= 2000 && month >= 1 && month <= 12 && day >= 1 && day <= 31;
  return {
    date: isValid ? new Date(Date.UTC(year, month - 1, day, hour, min, sec)) : null,
    nextOffset: offset + 7,
  };
}

/**
 * Decodificador oficial Bluetooth SIG GATT 0x2A9D (Weight Measurement).
 * Flags:
 * bit 0: 0 = SI (kg, m), 1 = Imperial (lb, in)
 * bit 1: Time Stamp present
 * bit 2: User ID present
 * bit 3: BMI and Height present
 */
export function parseWeightScaleMeasurement(view: DataView): ParsedBleWeightReading {
  if (view.byteLength < 3) {
    throw new Error("Payload BLE 0x2A9D inválido (menos de 3 bytes).");
  }
  const flags = view.getUint8(0);
  const isImperial = (flags & 0x01) !== 0;
  const hasTimestamp = (flags & 0x02) !== 0;
  const hasUserId = (flags & 0x04) !== 0;
  const hasBmiHeight = (flags & 0x08) !== 0;

  let offset = 1;
  const rawWeight = view.getUint16(offset, true);
  offset += 2;

  const weightKg = isImperial
    ? Number((rawWeight * 0.01 * LB_TO_KG).toFixed(2))
    : Number((rawWeight * 0.005).toFixed(2));

  let measuredAt: Date | null = null;
  if (hasTimestamp) {
    const ts = readTimestamp(view, offset);
    measuredAt = ts.date;
    offset = ts.nextOffset;
  }

  let bleUserId: number | null = null;
  if (hasUserId && offset + 1 <= view.byteLength) {
    const uid = view.getUint8(offset);
    bleUserId = uid === 0xff ? null : uid;
    offset += 1;
  }

  let bmi: number | null = null;
  let heightCm: number | null = null;
  if (hasBmiHeight && offset + 4 <= view.byteLength) {
    bmi = Number((view.getUint16(offset, true) * 0.1).toFixed(1));
    const rawHeight = view.getUint16(offset + 2, true);
    heightCm = isImperial
      ? Number((rawHeight * 0.1 * 2.54).toFixed(1))
      : Number((rawHeight * 0.1).toFixed(1));
  }

  return {
    weightKg,
    unitReported: isImperial ? "lb" : "kg",
    measuredAt,
    bleUserId,
    bmi,
    heightCm,
  };
}

/**
 * Decodificador oficial Bluetooth SIG GATT 0x2A9C (Body Composition Measurement).
 * Flags (uint16 LE):
 * bit 0: 0 = SI (kg, m), 1 = Imperial (lb, in)
 * bit 1: Time Stamp present
 * bit 2: User ID present
 * bit 3: Basal Metabolism present (kJ -> kcal)
 * bit 4: Muscle Percentage present
 * bit 5: Muscle Mass present
 * bit 6: Fat Free Mass present
 * bit 7: Soft Lean Mass present
 * bit 8: Body Water Mass present
 * bit 9: Impedance present
 * bit 10: Weight present
 * bit 11: Height present
 */
export function parseBodyCompositionMeasurement(
  view: DataView,
  manufacturerTag = "BLE Padrão",
): ParsedBleCompositionReading {
  if (view.byteLength < 4) {
    throw new Error("Payload BLE 0x2A9C inválido (menos de 4 bytes).");
  }
  const flags = view.getUint16(0, true);
  const isImperial = (flags & 0x0001) !== 0;
  const weightScale = isImperial ? 0.01 * LB_TO_KG : 0.005;
  const heightScale = isImperial ? 0.1 * 2.54 : 0.1;

  let offset = 2;
  const bodyFatPercent = Number((view.getUint16(offset, true) * 0.1).toFixed(1));
  offset += 2;

  const measurements: BodyMeasurementInput[] = [];
  if (Number.isFinite(bodyFatPercent) && bodyFatPercent >= 0 && bodyFatPercent <= 100) {
    measurements.push({
      metricCode: "body_fat_pct",
      value: bodyFatPercent,
      unit: "%",
      origin: "ESTIMATED",
      manufacturerScaleTag: manufacturerTag,
      rawPayloadKey: "ble:2a9c:body_fat",
    });
  }

  let measuredAt: Date | null = null;
  if ((flags & 0x0002) !== 0) {
    const ts = readTimestamp(view, offset);
    measuredAt = ts.date;
    offset = ts.nextOffset;
  }

  let bleUserId: number | null = null;
  if ((flags & 0x0004) !== 0 && offset + 1 <= view.byteLength) {
    const uid = view.getUint8(offset);
    bleUserId = uid === 0xff ? null : uid;
    offset += 1;
  }

  let bmrKcal: number | null = null;
  if ((flags & 0x0008) !== 0 && offset + 2 <= view.byteLength) {
    bmrKcal = Math.round(view.getUint16(offset, true) * KJ_TO_KCAL);
    offset += 2;
    measurements.push({
      metricCode: "bmr_kcal",
      value: bmrKcal,
      unit: "kcal/dia",
      origin: "ESTIMATED",
      manufacturerScaleTag: manufacturerTag,
      rawPayloadKey: "ble:2a9c:bmr",
    });
  }

  let musclePercentage: number | null = null;
  if ((flags & 0x0010) !== 0 && offset + 2 <= view.byteLength) {
    musclePercentage = Number((view.getUint16(offset, true) * 0.1).toFixed(1));
    offset += 2;
  }

  let muscleMassKg: number | null = null;
  if ((flags & 0x0020) !== 0 && offset + 2 <= view.byteLength) {
    muscleMassKg = Number((view.getUint16(offset, true) * weightScale).toFixed(2));
    offset += 2;
    measurements.push({
      metricCode: "muscle_mass_kg",
      value: muscleMassKg,
      unit: "kg",
      origin: "ESTIMATED",
      manufacturerScaleTag: manufacturerTag,
      rawPayloadKey: "ble:2a9c:muscle_mass",
    });
  }

  let fatFreeMassKg: number | null = null;
  if ((flags & 0x0040) !== 0 && offset + 2 <= view.byteLength) {
    fatFreeMassKg = Number((view.getUint16(offset, true) * weightScale).toFixed(2));
    offset += 2;
    measurements.push({
      metricCode: "lean_mass_kg",
      value: fatFreeMassKg,
      unit: "kg",
      origin: "ESTIMATED",
      manufacturerScaleTag: manufacturerTag,
      rawPayloadKey: "ble:2a9c:fat_free_mass",
    });
  }

  let softLeanMassKg: number | null = null;
  if ((flags & 0x0080) !== 0 && offset + 2 <= view.byteLength) {
    softLeanMassKg = Number((view.getUint16(offset, true) * weightScale).toFixed(2));
    offset += 2;
  }

  let bodyWaterMassKg: number | null = null;
  if ((flags & 0x0100) !== 0 && offset + 2 <= view.byteLength) {
    bodyWaterMassKg = Number((view.getUint16(offset, true) * weightScale).toFixed(2));
    offset += 2;
    measurements.push({
      metricCode: "body_water",
      value: bodyWaterMassKg,
      unit: "kg",
      origin: "ESTIMATED",
      manufacturerScaleTag: manufacturerTag,
      rawPayloadKey: "ble:2a9c:water_mass",
    });
  }

  let impedanceOhm: number | null = null;
  if ((flags & 0x0200) !== 0 && offset + 2 <= view.byteLength) {
    impedanceOhm = Number((view.getUint16(offset, true) * 0.1).toFixed(1));
    offset += 2;
  }

  let weightKg: number | null = null;
  if ((flags & 0x0400) !== 0 && offset + 2 <= view.byteLength) {
    weightKg = Number((view.getUint16(offset, true) * weightScale).toFixed(2));
    offset += 2;
  }

  let heightCm: number | null = null;
  if ((flags & 0x0800) !== 0 && offset + 2 <= view.byteLength) {
    heightCm = Number((view.getUint16(offset, true) * heightScale).toFixed(1));
    offset += 2;
  }

  return {
    bodyFatPercent,
    measuredAt,
    bleUserId,
    bmrKcal,
    musclePercentage,
    muscleMassKg,
    fatFreeMassKg,
    softLeanMassKg,
    bodyWaterMassKg,
    impedanceOhm,
    weightKg,
    heightCm,
    measurements,
  };
}
