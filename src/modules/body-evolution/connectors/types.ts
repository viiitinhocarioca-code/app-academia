import type {
  BodyDataSourceType,
  BodyMeasurementInput,
  HealthIntegrationProvider,
} from "../contracts";

export interface ConnectorNormalizedMeasurement {
  externalMeasurementId: string;
  measuredAt: Date;
  weightKg: number;
  heightCm?: number | null;
  sourceType: BodyDataSourceType;
  deviceManufacturer: string;
  deviceModel?: string | null;
  measurements: BodyMeasurementInput[];
}

export interface ConnectorTokenSet {
  externalUserId: string;
  accessToken: string;
  refreshToken: string;
  expiresAt: Date;
  scopes: string[];
}

export interface BodyScaleConnector {
  readonly provider: HealthIntegrationProvider;
  isConfigured(): boolean;
  getAuthorizationUrl?(state: string, redirectUri: string): string;
  exchangeAuthorizationCode?(code: string, redirectUri: string): Promise<ConnectorTokenSet>;
  refreshAccessToken?(refreshToken: string): Promise<ConnectorTokenSet>;
  fetchMeasurements?(params: {
    accessToken: string;
    since?: Date;
    until?: Date;
  }): Promise<ConnectorNormalizedMeasurement[]>;
}
