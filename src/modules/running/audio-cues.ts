export interface AudioCueSettings {
  enabled: boolean;
  vibrateEnabled: boolean;
  volume: number; // 0.0 a 1.0
  intervalKm: number;
  announcePaceAlerts: boolean;
  announceStages: boolean;
  announceCountdown30s: boolean;
}

export const DEFAULT_AUDIO_CUE_SETTINGS: AudioCueSettings = {
  enabled: true,
  vibrateEnabled: true,
  volume: 0.9,
  intervalKm: 1,
  announcePaceAlerts: true,
  announceStages: true,
  announceCountdown30s: true,
};

export const PWA_RUNNING_LIMITATIONS = [
  "No iOS (Safari/PWA), o áudio por voz (Web Speech) e o GPS podem ser pausados ou reduzidos após bloquear a tela ou trocar de app.",
  "A vibração (navigator.vibrate) é suportada em dispositivos Android compatíveis; o iOS não expõe a API de vibração para PWAs.",
  "Alertas em segundo plano com o app fechado exigem Web Push com VAPID configurado e permissão ativa do sistema operacional.",
  "O cronômetro usa timestamps persistidos para recalcular o tempo real ao retornar ao primeiro plano, sem depender de setInterval.",
] as const;

export type AudioCueEvent =
  | { type: "RUN_STARTED"; environmentLabel: string }
  | { type: "WARMUP_STARTED" }
  | { type: "RECOVERY_STARTED" }
  | { type: "KM_COMPLETED"; kmNumber: number; paceText: string }
  | { type: "STAGE_CHANGED"; stageLabel: string }
  | { type: "NEXT_STAGE_PREVIEW"; stageLabel: string }
  | { type: "STAGE_COUNTDOWN_30S"; stageLabel: string }
  | { type: "PACE_ALERT"; message: string }
  | { type: "AUTO_PAUSED" }
  | { type: "RESUMED" }
  | { type: "GOAL_REACHED"; targetKm: number }
  | { type: "RUN_FINISHED"; distanceKm: number; durationText: string };

export function formatAudioCueMessage(event: AudioCueEvent): string {
  switch (event.type) {
    case "RUN_STARTED":
      return `Corrida iniciada na ${event.environmentLabel}. Bom treino.`;
    case "WARMUP_STARTED":
      return "Iniciando aquecimento.";
    case "RECOVERY_STARTED":
      return "Iniciando recuperação.";
    case "KM_COMPLETED":
      return `Você completou mais um quilômetro. Quilômetro ${event.kmNumber}, pace de ${event.paceText}.`;
    case "STAGE_CHANGED":
      return `Próxima etapa: ${event.stageLabel}.`;
    case "NEXT_STAGE_PREVIEW":
      return `A seguir: ${event.stageLabel}.`;
    case "STAGE_COUNTDOWN_30S":
      return `Faltam 30 segundos para terminar ${event.stageLabel}.`;
    case "PACE_ALERT":
      return event.message;
    case "AUTO_PAUSED":
      return "Pausa automática detectada.";
    case "RESUMED":
      return "Corrida retomada.";
    case "GOAL_REACHED":
      return `Parabéns! Meta diária de ${event.targetKm.toFixed(1)} quilômetros atingida.`;
    case "RUN_FINISHED":
      return `Treino concluído. Distância total de ${event.distanceKm.toFixed(2)} quilômetros em ${event.durationText}.`;
  }
}

function vibratePatternForEvent(type: AudioCueEvent["type"]): number[] | null {
  switch (type) {
    case "STAGE_CHANGED":
    case "WARMUP_STARTED":
    case "RECOVERY_STARTED":
      return [120, 60, 120];
    case "STAGE_COUNTDOWN_30S":
      return [80, 40, 80];
    case "PACE_ALERT":
      return [200, 80, 200];
    case "KM_COMPLETED":
      return [160];
    case "GOAL_REACHED":
    case "RUN_FINISHED":
      return [180, 80, 180, 80, 280];
    default:
      return null;
  }
}

export class RunningAudioCueController {
  private lastPaceAlertAtMs = 0;

  isSupported(): boolean {
    return (
      typeof window !== "undefined" &&
      "speechSynthesis" in window &&
      typeof window.SpeechSynthesisUtterance !== "undefined"
    );
  }

  isVibrationSupported(): boolean {
    return typeof navigator !== "undefined" && typeof navigator.vibrate === "function";
  }

  speak(event: AudioCueEvent, settings: AudioCueSettings): boolean {
    if (event.type === "PACE_ALERT") {
      if (!settings.announcePaceAlerts) return false;
      const now = Date.now();
      if (now - this.lastPaceAlertAtMs < 25_000) {
        return false;
      }
      this.lastPaceAlertAtMs = now;
    }

    if (
      (event.type === "STAGE_CHANGED" ||
        event.type === "NEXT_STAGE_PREVIEW" ||
        event.type === "WARMUP_STARTED" ||
        event.type === "RECOVERY_STARTED") &&
      !settings.announceStages
    ) {
      return false;
    }

    if (event.type === "STAGE_COUNTDOWN_30S" && !settings.announceCountdown30s) {
      return false;
    }

    let triggered = false;

    if (settings.vibrateEnabled && this.isVibrationSupported()) {
      const pattern = vibratePatternForEvent(event.type);
      if (pattern) {
        try {
          navigator.vibrate(pattern);
          triggered = true;
        } catch {
          // Ignora silenciosamente se o navegador bloquear vibração
        }
      }
    }

    if (settings.enabled && this.isSupported()) {
      try {
        const text = formatAudioCueMessage(event);
        const utterance = new window.SpeechSynthesisUtterance(text);
        utterance.lang = "pt-BR";
        utterance.volume = Math.max(0, Math.min(1, settings.volume));
        utterance.rate = 1.0;
        window.speechSynthesis.speak(utterance);
        triggered = true;
      } catch {
        // Falha silenciosa sem interromper cronômetro
      }
    }

    return triggered;
  }
}
