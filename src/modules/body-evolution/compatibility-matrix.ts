import type {
  DeviceConnectionType,
  DeviceIntegrationStatus,
  HealthIntegrationProvider,
} from "./contracts";

export interface CompatibilityMatrixItem {
  provider: HealthIntegrationProvider;
  manufacturer: string;
  modelsExample: string;
  platforms: string;
  connectionType: DeviceConnectionType | "NOT_DIRECT";
  availableMetrics: string[];
  requiresIntermediaryApp: boolean;
  intermediaryNote: string;
  requiresCredentials: boolean;
  limitations: string;
  homologationStatus: DeviceIntegrationStatus;
  statusLabelPt: string;
  availableNow: boolean;
}

export function getCompatibilityMatrix(options?: {
  withingsConfigured?: boolean;
}): CompatibilityMatrixItem[] {
  const withingsReady = Boolean(options?.withingsConfigured);

  return [
    {
      provider: "BLE_GENERIC",
      manufacturer: "Balanças genéricas BLE (Bluetooth SIG)",
      modelsExample: "Modelos com serviços GATT 0x181D (Peso) e/ou 0x181B (Composição)",
      platforms: "Android Chrome / Desktop Chrome / Edge (Web Bluetooth)",
      connectionType: "BLUETOOTH_BLE",
      availableMetrics: [
        "Peso corporal",
        "IMC (se fornecido)",
        "Gordura corporal (%)",
        "Massa muscular / magra",
        "Água corporal",
        "Metabolismo basal",
      ],
      requiresIntermediaryApp: false,
      intermediaryNote: "Conexão direta via Web Bluetooth em navegadores compatíveis.",
      requiresCredentials: false,
      limitations:
        "iOS Safari/PWA e Firefox não suportam Web Bluetooth nativo. Nem toda balança implementa os serviços padronizados.",
      homologationStatus: "IN_DEVELOPMENT",
      statusLabelPt: "Parser pronto (requer teste em balança física)",
      availableNow: true,
    },
    {
      provider: "WITHINGS",
      manufacturer: "Withings",
      modelsExample: "Body Smart, Body Comp, Body Scan",
      platforms: "iOS, Android e Web (Cloud OAuth 2.0)",
      connectionType: "CLOUD_API",
      availableMetrics: [
        "Peso corporal",
        "Gordura corporal (%)",
        "Massa de gordura",
        "Massa magra",
        "Massa muscular",
        "Água corporal",
        "Massa óssea",
        "Frequência cardíaca",
        "Gordura visceral (índice próprio)",
      ],
      requiresIntermediaryApp: true,
      intermediaryNote: "Balança sincroniza via Wi-Fi com o app Withings; ApexFit importa via API oficial.",
      requiresCredentials: true,
      limitations:
        "Exige credenciais OAuth 2.0 (`WITHINGS_CLIENT_ID` e `WITHINGS_CLIENT_SECRET`) aprovadas no portal Withings Developer.",
      homologationStatus: withingsReady ? "CONNECTED" : "PERMISSION_PENDING",
      statusLabelPt: withingsReady
        ? "Conector ativo (OAuth 2.0 configurado)"
        : "Conector implementado — aguardando credenciais OAuth",
      availableNow: withingsReady,
    },
    {
      provider: "APPLE_HEALTHKIT",
      manufacturer: "Apple Health (HealthKit)",
      modelsExample: "Qualquer balança que grave dados no app Saúde (iOS)",
      platforms: "iOS (requer camada nativa Capacitor/Swift)",
      connectionType: "HEALTH_PLATFORM",
      availableMetrics: [
        "Peso corporal",
        "IMC",
        "Gordura corporal (%)",
        "Massa magra",
        "Frequência cardíaca",
      ],
      requiresIntermediaryApp: true,
      intermediaryNote: "Funciona como ponte para balanças com app iOS compatível com Saúde.",
      requiresCredentials: true,
      limitations:
        "PWA no Safari não acessa HealthKit diretamente. Requer empacotamento nativo (ex.: Capacitor) e aprovação Apple.",
      homologationStatus: "IN_DEVELOPMENT",
      statusLabelPt: "Contrato pronto — requer camada nativa iOS",
      availableNow: false,
    },
    {
      provider: "ANDROID_HEALTH_CONNECT",
      manufacturer: "Android Health Connect",
      modelsExample: "Qualquer balança que grave dados no Health Connect (Android 14+)",
      platforms: "Android (requer camada nativa Capacitor/Kotlin)",
      connectionType: "HEALTH_PLATFORM",
      availableMetrics: [
        "Peso corporal",
        "Gordura corporal (%)",
        "Massa magra",
        "Massa óssea",
        "Água corporal",
        "Metabolismo basal",
      ],
      requiresIntermediaryApp: true,
      intermediaryNote: "Ponte oficial do Android para Xiaomi, RENPHO, Samsung Health e outras.",
      requiresCredentials: true,
      limitations:
        "PWA não acessa Health Connect diretamente. Requer camada nativa Android e revisão de permissões Google Play.",
      homologationStatus: "IN_DEVELOPMENT",
      statusLabelPt: "Contrato pronto — requer camada nativa Android",
      availableNow: false,
    },
    {
      provider: "XIAOMI_ZEPP",
      manufacturer: "Xiaomi / Zepp Life",
      modelsExample: "Mi Body Composition Scale 2, Mi Smart Scale 2",
      platforms: "Via Apple Health / Health Connect",
      connectionType: "NOT_DIRECT",
      availableMetrics: ["Peso", "Gordura (%)", "Massa muscular", "Água corporal", "Massa óssea"],
      requiresIntermediaryApp: true,
      intermediaryNote: "Sem API pública de nuvem para terceiros. Protocolo BLE proprietário.",
      requiresCredentials: false,
      limitations:
        "Recomendado integrar via Zepp Life → Health Connect / Apple Health (quando camada nativa estiver ativa) ou registro manual.",
      homologationStatus: "NOT_COMPATIBLE",
      statusLabelPt: "Sem API pública direta (use ponte nativa ou manual)",
      availableNow: false,
    },
    {
      provider: "RENPHO",
      manufacturer: "RENPHO",
      modelsExample: "Elis 1, Elis 2, ES-CS20M",
      platforms: "Via Apple Health / Health Connect",
      connectionType: "NOT_DIRECT",
      availableMetrics: ["Peso", "Gordura (%)", "Massa magra", "Água", "Massa óssea", "TMB"],
      requiresIntermediaryApp: true,
      intermediaryNote: "Sem API REST pública aberta para apps de terceiros.",
      requiresCredentials: false,
      limitations: "Integração prevista via Health Connect / HealthKit ou registro manual.",
      homologationStatus: "NOT_COMPATIBLE",
      statusLabelPt: "Sem API pública direta (use ponte nativa ou manual)",
      availableNow: false,
    },
    {
      provider: "FITDAYS",
      manufacturer: "Fitdays",
      modelsExample: "Balanças OEM compatíveis com app Fitdays",
      platforms: "Via Apple Health / Health Connect",
      connectionType: "NOT_DIRECT",
      availableMetrics: ["Peso", "Gordura (%)", "Massa muscular", "Água", "Gordura visceral (próprio)"],
      requiresIntermediaryApp: true,
      intermediaryNote: "Protocolo proprietário vinculado ao aplicativo Fitdays.",
      requiresCredentials: false,
      limitations: "Sem SDK/API pública oficial para web/PWA. Use ponte nativa futura ou manual.",
      homologationStatus: "NOT_COMPATIBLE",
      statusLabelPt: "Sem API pública direta",
      availableNow: false,
    },
    {
      provider: "GARMIN",
      manufacturer: "Garmin",
      modelsExample: "Index S2",
      platforms: "Cloud API (parceria Garmin Health)",
      connectionType: "CLOUD_API",
      availableMetrics: ["Peso", "Gordura (%)", "Massa muscular", "Água corporal", "Massa óssea"],
      requiresIntermediaryApp: true,
      intermediaryNote: "Sincroniza com Garmin Connect via Wi-Fi.",
      requiresCredentials: true,
      limitations:
        "A API Garmin Health exige aprovação comercial formal para empresas parceiras.",
      homologationStatus: "IN_DEVELOPMENT",
      statusLabelPt: "Aguardando parceria comercial Garmin",
      availableNow: false,
    },
    {
      provider: "EUFY",
      manufacturer: "Eufy",
      modelsExample: "Smart Scale C1, P2, P3",
      platforms: "Via Apple Health / Health Connect",
      connectionType: "NOT_DIRECT",
      availableMetrics: ["Peso", "Gordura (%)", "Massa muscular", "Água", "TMB"],
      requiresIntermediaryApp: true,
      intermediaryNote: "EufyLife não oferece OAuth público aberto.",
      requiresCredentials: false,
      limitations: "Previsto apenas via pontes de saúde nativas ou registro manual.",
      homologationStatus: "NOT_COMPATIBLE",
      statusLabelPt: "Sem API pública direta",
      availableNow: false,
    },
    {
      provider: "SAMSUNG_HEALTH",
      manufacturer: "Samsung Health",
      modelsExample: "Galaxy Watch BIA / balanças integradas",
      platforms: "Android (via Health Connect ou SDK Samsung)",
      connectionType: "HEALTH_PLATFORM",
      availableMetrics: ["Peso", "Gordura (%)", "Massa muscular esquelética", "Água corporal"],
      requiresIntermediaryApp: true,
      intermediaryNote: "Samsung Health sincroniza nativamente com Android Health Connect.",
      requiresCredentials: true,
      limitations: "Requer app Android nativo (Capacitor) ou aprovação no Samsung Health Data SDK.",
      homologationStatus: "IN_DEVELOPMENT",
      statusLabelPt: "Planejado via Android Health Connect",
      availableNow: false,
    },
  ];
}
