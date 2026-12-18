export interface AudioCueSettings {
  enabled: boolean;
  volume: number; // 0.0 a 1.0
  intervalKm: number;
  announcePaceAlerts: boolean;
  announceStages: boolean;
}

export const DEFAULT_AUDIO_CUE_SETTINGS: AudioCueSettings = {
  enabled: true,
  volume: 0.9,
  intervalKm: 1,
  announcePaceAlerts: true,
  announceStages: true,
};

export type AudioCueEvent =
  | { type: "RUN_STARTED"; environmentLabel: string }
  | { type: "KM_COMPLETED"; kmNumber: number; paceText: string }
  | { type: "STAGE_CHANGED"; stageLabel: string }
  | { type: "PACE_ALERT"; message: string }
  | { type: "AUTO_PAUSED" }
  | { type: "RESUMED" }
  | { type: "GOAL_REACHED"; targetKm: number }
  | { type: "RUN_FINISHED"; distanceKm: number; durationText: string };

export function formatAudioCueMessage(event: AudioCueEvent): string {
  switch (event.type) {
    case "RUN_STARTED":
      return `Corrida iniciada na ${event.environmentLabel}. Bom treino.`;
    case "KM_COMPLETED":
      return `Quilômetro ${event.kmNumber} concluído. Pace de ${event.paceText}.`;
    case "STAGE_CHANGED":
      return `Mudança de etapa: ${event.stageLabel}.`;
    case "PACE_ALERT":
      return event.message;
    case "AUTO_PAUSED":
      return "Pausa automática detectada.";
    case "RESUMED":
      return "Corrida retomada.";
    case "GOAL_REACHED":
      return `Parabéns! Meta diária de ${event.targetKm.toFixed(1)} quilômetros atingida.`;
    case "RUN_FINISHED":
      return `Corrida finalizada. Distância total de ${event.distanceKm.toFixed(2)} quilômetros em ${event.durationText}.`;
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

  speak(event: AudioCueEvent, settings: AudioCueSettings): boolean {
    if (!settings.enabled || !this.isSupported()) return false;

    if (event.type === "PACE_ALERT") {
      if (!settings.announcePaceAlerts) return false;
      const now = Date.now();
      if (now - this.lastPaceAlertAtMs < 25_000) {
        return false;
      }
      this.lastPaceAlertAtMs = now;
    }

    if (event.type === "STAGE_CHANGED" && !settings.announceStages) {
      return false;
    }

    try {
      const text = formatAudioCueMessage(event);
      const utterance = new window.SpeechSynthesisUtterance(text);
      utterance.lang = "pt-BR";
      utterance.volume = Math.max(0, Math.min(1, settings.volume));
      utterance.rate = 1.0;
      window.speechSynthesis.speak(utterance);
      return true;
    } catch {
      return false;
    }
  }
}
