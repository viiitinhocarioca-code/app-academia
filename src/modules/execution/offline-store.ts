import type { ExecutionCommand, WorkoutExecutionState } from "./contracts";
import { applyExecutionCommand, reconcileExecutionClock } from "./engine";

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface PendingMutation {
  sessionId: string;
  command: ExecutionCommand;
  enqueuedAtMs: number;
  attempts: number;
}

export interface PersistedOfflineEnvelope {
  activeSessionId: string | null;
  sessions: Record<string, WorkoutExecutionState>;
  queue: PendingMutation[];
  updatedAtMs: number;
}

const DEFAULT_STORAGE_KEY = "apexfit:execution:offline:v1";

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

export function resolveBrowserStorage(): StorageLike {
  if (typeof window !== "undefined" && window.localStorage) {
    return window.localStorage;
  }
  return createMemoryStorage();
}

export function createOfflineExecutionStore(
  storage: StorageLike = resolveBrowserStorage(),
  storageKey: string = DEFAULT_STORAGE_KEY,
) {
  function readEnvelope(): PersistedOfflineEnvelope {
    try {
      const raw = storage.getItem(storageKey);
      if (!raw) {
        return {
          activeSessionId: null,
          sessions: {},
          queue: [],
          updatedAtMs: 0,
        };
      }
      const parsed = JSON.parse(raw) as PersistedOfflineEnvelope;
      return {
        activeSessionId: parsed.activeSessionId ?? null,
        sessions: parsed.sessions ?? {},
        queue: Array.isArray(parsed.queue) ? parsed.queue : [],
        updatedAtMs: parsed.updatedAtMs ?? 0,
      };
    } catch {
      return {
        activeSessionId: null,
        sessions: {},
        queue: [],
        updatedAtMs: 0,
      };
    }
  }

  function writeEnvelope(env: PersistedOfflineEnvelope): void {
    storage.setItem(storageKey, JSON.stringify(env));
  }

  function saveServerSessionSnapshot(
    serverState: WorkoutExecutionState,
    nowMs: number = Date.now(),
  ): WorkoutExecutionState {
    const env = readEnvelope();
    const pendingForSession = env.queue.filter(
      (q) => q.sessionId === serverState.sessionId,
    );

    // Reaplica mutações pendentes localmente acima do snapshot vindo do servidor
    // para não perder registros feitos offline antes da sincronização concluir.
    let merged = reconcileExecutionClock(serverState, nowMs);
    for (const item of pendingForSession) {
      const res = applyExecutionCommand(merged, item.command);
      merged = res.state;
    }

    const isTerminal =
      merged.machineState === "COMPLETED" ||
      merged.machineState === "PARTIALLY_COMPLETED";

    env.sessions[merged.sessionId] = merged;
    if (!isTerminal) {
      env.activeSessionId = merged.sessionId;
    } else if (env.activeSessionId === merged.sessionId) {
      env.activeSessionId = null;
    }
    env.updatedAtMs = nowMs;
    writeEnvelope(env);
    return merged;
  }

  function getSession(
    sessionId: string,
    nowMs: number = Date.now(),
  ): WorkoutExecutionState | null {
    const env = readEnvelope();
    const found = env.sessions[sessionId];
    if (!found) return null;
    return reconcileExecutionClock(found, nowMs);
  }

  function getActiveSession(nowMs: number = Date.now()): WorkoutExecutionState | null {
    const env = readEnvelope();
    if (!env.activeSessionId) return null;
    const found = env.sessions[env.activeSessionId];
    if (!found) return null;
    return reconcileExecutionClock(found, nowMs);
  }

  function dispatchOfflineCommand(
    sessionId: string,
    command: ExecutionCommand,
    nowMs: number = command.nowMs ?? Date.now(),
  ): {
    state: WorkoutExecutionState | null;
    applied: boolean;
    reason?: string;
    pendingCount: number;
  } {
    const env = readEnvelope();
    const current = env.sessions[sessionId];
    if (!current) {
      return {
        state: null,
        applied: false,
        reason: "Sessão local não encontrada.",
        pendingCount: env.queue.length,
      };
    }

    const res = applyExecutionCommand(current, { ...command, nowMs });
    if (!res.applied) {
      return {
        state: res.state,
        applied: false,
        reason: res.reason,
        pendingCount: env.queue.length,
      };
    }

    env.sessions[sessionId] = res.state;
    const isTerminal =
      res.state.machineState === "COMPLETED" ||
      res.state.machineState === "PARTIALLY_COMPLETED";
    if (!isTerminal) {
      env.activeSessionId = sessionId;
    } else if (env.activeSessionId === sessionId) {
      env.activeSessionId = null;
    }

    const alreadyQueued = env.queue.some(
      (q) =>
        q.sessionId === sessionId &&
        q.command.clientMutationId === command.clientMutationId,
    );
    if (!alreadyQueued) {
      env.queue.push({
        sessionId,
        command: { ...command, nowMs },
        enqueuedAtMs: nowMs,
        attempts: 0,
      });
    }
    env.updatedAtMs = nowMs;
    writeEnvelope(env);

    return {
      state: res.state,
      applied: true,
      pendingCount: env.queue.length,
    };
  }

  function getPendingCount(sessionId?: string): number {
    const env = readEnvelope();
    if (!sessionId) return env.queue.length;
    return env.queue.filter((q) => q.sessionId === sessionId).length;
  }

  function getPendingMutations(sessionId?: string): PendingMutation[] {
    const env = readEnvelope();
    if (!sessionId) return env.queue;
    return env.queue.filter((q) => q.sessionId === sessionId);
  }

  async function flushPendingMutations(
    sessionId: string,
    syncFn: (commands: ExecutionCommand[]) => Promise<{
      ok: boolean;
      state?: WorkoutExecutionState;
      processedIds?: string[];
      error?: string;
    }>,
    nowMs: number = Date.now(),
  ): Promise<{
    syncedCount: number;
    remainingCount: number;
    state: WorkoutExecutionState | null;
    error?: string;
  }> {
    const env = readEnvelope();
    const targets = env.queue.filter((q) => q.sessionId === sessionId);
    if (targets.length === 0) {
      return {
        syncedCount: 0,
        remainingCount: 0,
        state: getSession(sessionId, nowMs),
      };
    }

    try {
      const commands = targets.map((t) => t.command);
      const response = await syncFn(commands);
      if (!response.ok) {
        env.queue = env.queue.map((q) =>
          q.sessionId === sessionId ? { ...q, attempts: q.attempts + 1 } : q,
        );
        env.updatedAtMs = nowMs;
        writeEnvelope(env);
        return {
          syncedCount: 0,
          remainingCount: targets.length,
          state: getSession(sessionId, nowMs),
          error: response.error ?? "Falha ao sincronizar com o servidor.",
        };
      }

      const confirmedIds = new Set([
        ...(response.processedIds ?? commands.map((c) => c.clientMutationId)),
        ...((response as { rejectedIds?: string[] }).rejectedIds ?? []),
      ]);
      const freshEnv = readEnvelope();
      freshEnv.queue = freshEnv.queue.filter(
        (q) =>
          q.sessionId !== sessionId || !confirmedIds.has(q.command.clientMutationId),
      );

      if (response.state) {
        const remainingForSession = freshEnv.queue.filter(
          (q) => q.sessionId === sessionId,
        );
        let merged = reconcileExecutionClock(response.state, nowMs);
        for (const item of remainingForSession) {
          merged = applyExecutionCommand(merged, item.command).state;
        }
        freshEnv.sessions[sessionId] = merged;
      }

      freshEnv.updatedAtMs = nowMs;
      writeEnvelope(freshEnv);

      const remainingCount = freshEnv.queue.filter(
        (q) => q.sessionId === sessionId,
      ).length;

      return {
        syncedCount: confirmedIds.size,
        remainingCount,
        state: freshEnv.sessions[sessionId] ?? null,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erro de rede";
      return {
        syncedCount: 0,
        remainingCount: targets.length,
        state: getSession(sessionId, nowMs),
        error: msg,
      };
    }
  }

  function clearSession(sessionId: string): void {
    const env = readEnvelope();
    delete env.sessions[sessionId];
    env.queue = env.queue.filter((q) => q.sessionId !== sessionId);
    if (env.activeSessionId === sessionId) {
      env.activeSessionId = null;
    }
    writeEnvelope(env);
  }

  return {
    saveServerSessionSnapshot,
    getSession,
    getActiveSession,
    dispatchOfflineCommand,
    getPendingCount,
    getPendingMutations,
    flushPendingMutations,
    clearSession,
  };
}

export function clearAllOfflineExecutionData(
  storage: StorageLike = resolveBrowserStorage(),
  storageKey: string = DEFAULT_STORAGE_KEY,
): void {
  try {
    storage.removeItem(storageKey);
  } catch {
    // Ignora falha de acesso ao storage em ambientes restritos
  }
}

export function generateMutationId(prefix: string = "mut"): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}
