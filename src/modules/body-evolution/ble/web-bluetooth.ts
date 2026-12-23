"use client";

import type { BodyMeasurementInput } from "../contracts";
import {
  BLE_BODY_COMPOSITION_CHAR,
  BLE_BODY_COMPOSITION_SERVICE,
  BLE_WEIGHT_MEASUREMENT_CHAR,
  BLE_WEIGHT_SCALE_SERVICE,
  parseBodyCompositionMeasurement,
  parseWeightScaleMeasurement,
} from "./parser";

export interface BleSupportStatus {
  supported: boolean;
  isIosSafariOrPwa: boolean;
  reasonPt: string;
}

export interface BleReadingPayload {
  bleDeviceId: string;
  deviceName: string;
  manufacturer: string;
  weightKg: number;
  heightCm: number | null;
  bmi: number | null;
  measuredAt: string;
  measurements: BodyMeasurementInput[];
}

interface WebBluetoothCharacteristicLike {
  value: DataView | null;
  startNotifications: () => Promise<WebBluetoothCharacteristicLike>;
  addEventListener: (
    event: "characteristicvaluechanged",
    listener: (ev: Event) => void,
  ) => void;
  removeEventListener: (
    event: "characteristicvaluechanged",
    listener: (ev: Event) => void,
  ) => void;
}

interface WebBluetoothServiceLike {
  getCharacteristic: (uuid: number) => Promise<WebBluetoothCharacteristicLike>;
}

interface WebBluetoothServerLike {
  connect: () => Promise<WebBluetoothServerLike>;
  disconnect: () => void;
  getPrimaryService: (uuid: number) => Promise<WebBluetoothServiceLike>;
}

interface WebBluetoothDeviceLike {
  id: string;
  name?: string;
  gatt?: WebBluetoothServerLike;
}

interface WebBluetoothNavigatorLike {
  requestDevice: (options: {
    filters: Array<{ services: number[] }>;
    optionalServices?: number[];
  }) => Promise<WebBluetoothDeviceLike>;
}

export function detectWebBluetoothSupport(): BleSupportStatus {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return {
      supported: false,
      isIosSafariOrPwa: false,
      reasonPt: "Ambiente de navegador não disponível.",
    };
  }

  const ua = navigator.userAgent || "";
  const isIos = /iPad|iPhone|iPod/.test(ua);
  const bt = (navigator as Navigator & { bluetooth?: WebBluetoothNavigatorLike }).bluetooth;

  if (!bt) {
    return {
      supported: false,
      isIosSafariOrPwa: isIos,
      reasonPt: isIos
        ? "O Safari/PWA no iOS não suporta Web Bluetooth diretamente. Use registro manual ou sincronização em nuvem (ex.: Withings)."
        : "Este navegador não disponibiliza Web Bluetooth. Use Chrome ou Edge no Android/desktop, integração em nuvem ou registro manual.",
    };
  }

  return {
    supported: true,
    isIosSafariOrPwa: false,
    reasonPt: "Web Bluetooth disponível para balanças compatíveis com GATT 0x181D / 0x181B.",
  };
}

/**
 * Executa descoberta BLE e aguarda uma leitura estabilizada (timeout padrão 20s).
 * Suporta exclusivamente os serviços padronizados Bluetooth SIG (0x181D e 0x181B).
 */
export async function connectAndReadBleScale(options?: {
  timeoutMs?: number;
  onStatus?: (msg: string) => void;
}): Promise<BleReadingPayload> {
  const support = detectWebBluetoothSupport();
  if (!support.supported) {
    throw new Error(support.reasonPt);
  }

  const bt = (navigator as Navigator & { bluetooth: WebBluetoothNavigatorLike }).bluetooth;
  options?.onStatus?.("Buscando balanças Bluetooth compatíveis...");

  const device = await bt.requestDevice({
    filters: [
      { services: [BLE_WEIGHT_SCALE_SERVICE] },
      { services: [BLE_BODY_COMPOSITION_SERVICE] },
    ],
    optionalServices: [BLE_WEIGHT_SCALE_SERVICE, BLE_BODY_COMPOSITION_SERVICE],
  });

  if (!device.gatt) {
    throw new Error("O dispositivo selecionado não expõe interface GATT.");
  }

  options?.onStatus?.(`Conectando a ${device.name || "Balança BLE"}...`);
  const server = await device.gatt.connect();

  let weightKg: number | null = null;
  let heightCm: number | null = null;
  let bmi: number | null = null;
  let measuredAt: Date = new Date();
  const measurements: BodyMeasurementInput[] = [];
  const manufacturer = "Balança BLE (GATT)";

  try {
    options?.onStatus?.("Suba na balança e aguarde a estabilização...");
    const timeoutMs = options?.timeoutMs ?? 20_000;

    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const timer = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        if (weightKg !== null) {
          resolve();
        } else {
          reject(new Error("Tempo esgotado aguardando medição estabilizada da balança."));
        }
      }, timeoutMs);

      const finish = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve();
      };

      void (async () => {
        try {
          let subscribed = false;

          try {
            const weightService = await server.getPrimaryService(BLE_WEIGHT_SCALE_SERVICE);
            const char = await weightService.getCharacteristic(BLE_WEIGHT_MEASUREMENT_CHAR);
            char.addEventListener("characteristicvaluechanged", () => {
              if (!char.value) return;
              const parsed = parseWeightScaleMeasurement(char.value);
              weightKg = parsed.weightKg;
              heightCm = parsed.heightCm ?? heightCm;
              bmi = parsed.bmi ?? bmi;
              if (parsed.measuredAt) measuredAt = parsed.measuredAt;
              finish();
            });
            await char.startNotifications();
            subscribed = true;
          } catch {
            // Serviço 0x181D opcional se a balança usar apenas 0x181B
          }

          try {
            const compService = await server.getPrimaryService(BLE_BODY_COMPOSITION_SERVICE);
            const char = await compService.getCharacteristic(BLE_BODY_COMPOSITION_CHAR);
            char.addEventListener("characteristicvaluechanged", () => {
              if (!char.value) return;
              const parsed = parseBodyCompositionMeasurement(char.value, manufacturer);
              if (parsed.weightKg !== null) weightKg = parsed.weightKg;
              if (parsed.heightCm !== null) heightCm = parsed.heightCm;
              if (parsed.measuredAt) measuredAt = parsed.measuredAt;
              for (const m of parsed.measurements) {
                const idx = measurements.findIndex((x) => x.metricCode === m.metricCode);
                if (idx >= 0) measurements[idx] = m;
                else measurements.push(m);
              }
              if (weightKg !== null) finish();
            });
            await char.startNotifications();
            subscribed = true;
          } catch {
            // Serviço 0x181B opcional
          }

          if (!subscribed) {
            window.clearTimeout(timer);
            settled = true;
            reject(
              new Error(
                "A balança conectada não disponibilizou os serviços padronizados 0x181D ou 0x181B.",
              ),
            );
          }
        } catch (err) {
          if (!settled) {
            settled = true;
            window.clearTimeout(timer);
            reject(err);
          }
        }
      })();
    });

    if (weightKg === null || weightKg <= 0) {
      throw new Error("Nenhuma leitura válida de peso foi recebida.");
    }

    return {
      bleDeviceId: device.id,
      deviceName: device.name || "Balança Bluetooth",
      manufacturer,
      weightKg,
      heightCm,
      bmi,
      measuredAt: measuredAt.toISOString(),
      measurements,
    };
  } finally {
    try {
      server.disconnect();
    } catch {
      // ignora erro de desconexão
    }
  }
}
