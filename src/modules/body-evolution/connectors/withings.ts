import type { BodyMeasurementInput } from "../contracts";
import type {
  BodyScaleConnector,
  ConnectorNormalizedMeasurement,
  ConnectorTokenSet,
} from "./types";

const WITHINGS_AUTH_URL = "https://account.withings.com/oauth2_user/authorize2";
const WITHINGS_TOKEN_URL = "https://wbsapi.withings.net/v2/oauth2";
const WITHINGS_MEASURE_URL = "https://wbsapi.withings.net/measure";

function getWithingsEnv() {
  return {
    clientId: process.env.WITHINGS_CLIENT_ID?.trim() || "",
    clientSecret: process.env.WITHINGS_CLIENT_SECRET?.trim() || "",
  };
}

export function isWithingsConfigured(): boolean {
  const { clientId, clientSecret } = getWithingsEnv();
  return Boolean(clientId && clientSecret);
}

/**
 * Mapeamento oficial Withings `meastype`:
 * 1: Weight (kg)
 * 4: Height (m -> cm)
 * 5: Fat Free Mass / Lean Mass (kg)
 * 6: Fat Ratio (%)
 * 8: Fat Mass Weight (kg)
 * 11: Heart Pulse (bpm)
 * 76: Muscle Mass (kg)
 * 77: Hydration / Body Water (kg)
 * 88: Bone Mass (kg)
 * 170: Visceral Fat (proprietary index)
 * 226: Basal Metabolic Rate (kcal/day)
 */
export function parseWithingsMeasureGroups(
  measureGroups: Array<{
    grpid: number;
    date: number;
    model?: string | null;
    category?: number;
    measures: Array<{ value: number; type: number; unit: number }>;
  }>,
): ConnectorNormalizedMeasurement[] {
  const normalized: ConnectorNormalizedMeasurement[] = [];

  for (const group of measureGroups) {
    // category 1 = real measurement (ignora metas category 2)
    if (group.category !== undefined && group.category !== 1) continue;

    let weightKg: number | null = null;
    let heightCm: number | null = null;
    const measurements: BodyMeasurementInput[] = [];

    for (const m of group.measures) {
      const val = Number((m.value * Math.pow(10, m.unit)).toFixed(3));
      if (!Number.isFinite(val)) continue;

      switch (m.type) {
        case 1:
          weightKg = Number(val.toFixed(2));
          break;
        case 4:
          heightCm = Number((val * 100).toFixed(1));
          break;
        case 5:
          measurements.push({
            metricCode: "lean_mass_kg",
            value: Number(val.toFixed(2)),
            unit: "kg",
            origin: "ESTIMATED",
            manufacturerScaleTag: "Withings",
            rawPayloadKey: "withings:5",
          });
          break;
        case 6:
          measurements.push({
            metricCode: "body_fat_pct",
            value: Number(val.toFixed(2)),
            unit: "%",
            origin: "ESTIMATED",
            manufacturerScaleTag: "Withings",
            rawPayloadKey: "withings:6",
          });
          break;
        case 8:
          measurements.push({
            metricCode: "fat_mass_kg",
            value: Number(val.toFixed(2)),
            unit: "kg",
            origin: "ESTIMATED",
            manufacturerScaleTag: "Withings",
            rawPayloadKey: "withings:8",
          });
          break;
        case 11:
          measurements.push({
            metricCode: "heart_rate_bpm",
            value: Math.round(val),
            unit: "bpm",
            origin: "MEASURED",
            manufacturerScaleTag: "Withings",
            rawPayloadKey: "withings:11",
          });
          break;
        case 76:
          measurements.push({
            metricCode: "muscle_mass_kg",
            value: Number(val.toFixed(2)),
            unit: "kg",
            origin: "ESTIMATED",
            manufacturerScaleTag: "Withings",
            rawPayloadKey: "withings:76",
          });
          break;
        case 77:
          measurements.push({
            metricCode: "body_water",
            value: Number(val.toFixed(2)),
            unit: "kg",
            origin: "ESTIMATED",
            manufacturerScaleTag: "Withings",
            rawPayloadKey: "withings:77",
          });
          break;
        case 88:
          measurements.push({
            metricCode: "bone_mass_kg",
            value: Number(val.toFixed(2)),
            unit: "kg",
            origin: "ESTIMATED",
            manufacturerScaleTag: "Withings",
            rawPayloadKey: "withings:88",
          });
          break;
        case 170:
          measurements.push({
            metricCode: "visceral_fat_index",
            value: Number(val.toFixed(1)),
            unit: "índice",
            origin: "ESTIMATED",
            manufacturerScaleTag: "Withings",
            rawPayloadKey: "withings:170",
          });
          break;
        case 226:
          measurements.push({
            metricCode: "bmr_kcal",
            value: Math.round(val),
            unit: "kcal/dia",
            origin: "ESTIMATED",
            manufacturerScaleTag: "Withings",
            rawPayloadKey: "withings:226",
          });
          break;
        default:
          break;
      }
    }

    if (weightKg === null || weightKg <= 0) continue;

    normalized.push({
      externalMeasurementId: `withings:${group.grpid}`,
      measuredAt: new Date(group.date * 1000),
      weightKg,
      heightCm,
      sourceType: "WITHINGS_API",
      deviceManufacturer: "Withings",
      deviceModel: group.model ?? "Body Scale",
      measurements,
    });
  }

  return normalized;
}

export const withingsConnector: BodyScaleConnector = {
  provider: "WITHINGS",

  isConfigured() {
    return isWithingsConfigured();
  },

  getAuthorizationUrl(state: string, redirectUri: string): string {
    const { clientId } = getWithingsEnv();
    if (!clientId) {
      throw new Error("WITHINGS_CLIENT_ID não configurado no ambiente do servidor.");
    }
    const url = new URL(WITHINGS_AUTH_URL);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("client_id", clientId);
    url.searchParams.set("scope", "user.metrics");
    url.searchParams.set("state", state);
    url.searchParams.set("redirect_uri", redirectUri);
    return url.toString();
  },

  async exchangeAuthorizationCode(
    code: string,
    redirectUri: string,
  ): Promise<ConnectorTokenSet> {
    const { clientId, clientSecret } = getWithingsEnv();
    if (!clientId || !clientSecret) {
      throw new Error("Credenciais OAuth da Withings não configuradas no servidor.");
    }
    const body = new URLSearchParams({
      action: "requesttoken",
      grant_type: "authorization_code",
      client_id: clientId,
      client_secret: clientSecret,
      code,
      redirect_uri: redirectUri,
    });

    const res = await fetch(WITHINGS_TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });
    const json = (await res.json()) as {
      status: number;
      error?: string;
      body?: {
        userid?: string | number;
        access_token?: string;
        refresh_token?: string;
        expires_in?: number;
        scope?: string;
      };
    };

    if (!res.ok || json.status !== 0 || !json.body?.access_token || !json.body?.refresh_token) {
      throw new Error(json.error || `Falha OAuth Withings (status ${json.status}).`);
    }

    return {
      externalUserId: String(json.body.userid ?? ""),
      accessToken: json.body.access_token,
      refreshToken: json.body.refresh_token,
      expiresAt: new Date(Date.now() + (json.body.expires_in ?? 10800) * 1000),
      scopes: (json.body.scope ?? "user.metrics").split(",").map((s) => s.trim()),
    };
  },

  async refreshAccessToken(refreshToken: string): Promise<ConnectorTokenSet> {
    const { clientId, clientSecret } = getWithingsEnv();
    if (!clientId || !clientSecret) {
      throw new Error("Credenciais OAuth da Withings não configuradas no servidor.");
    }
    const body = new URLSearchParams({
      action: "requesttoken",
      grant_type: "refresh_token",
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
    });

    const res = await fetch(WITHINGS_TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });
    const json = (await res.json()) as {
      status: number;
      error?: string;
      body?: {
        userid?: string | number;
        access_token?: string;
        refresh_token?: string;
        expires_in?: number;
        scope?: string;
      };
    };

    if (!res.ok || json.status !== 0 || !json.body?.access_token || !json.body?.refresh_token) {
      throw new Error(json.error || `Falha ao renovar token Withings (status ${json.status}).`);
    }

    return {
      externalUserId: String(json.body.userid ?? ""),
      accessToken: json.body.access_token,
      refreshToken: json.body.refresh_token,
      expiresAt: new Date(Date.now() + (json.body.expires_in ?? 10800) * 1000),
      scopes: (json.body.scope ?? "user.metrics").split(",").map((s) => s.trim()),
    };
  },

  async fetchMeasurements({ accessToken, since, until }) {
    const body = new URLSearchParams({
      action: "getmeas",
      meastypes: "1,4,5,6,8,11,76,77,88,170,226",
      category: "1",
    });
    if (since) body.set("startdate", String(Math.floor(since.getTime() / 1000)));
    if (until) body.set("enddate", String(Math.floor(until.getTime() / 1000)));

    const res = await fetch(WITHINGS_MEASURE_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body,
    });
    const json = (await res.json()) as {
      status: number;
      error?: string;
      body?: {
        measuregrps?: Array<{
          grpid: number;
          date: number;
          model?: string | null;
          category?: number;
          measures: Array<{ value: number; type: number; unit: number }>;
        }>;
      };
    };

    if (!res.ok || json.status !== 0) {
      throw new Error(json.error || `Falha ao buscar medições Withings (status ${json.status}).`);
    }

    return parseWithingsMeasureGroups(json.body?.measuregrps ?? []);
  },
};
