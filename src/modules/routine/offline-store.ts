"use client";

export type OfflineRoutineMutation =
  | {
      clientMutationId: string;
      kind: "CHECK_IN";
      payload: {
        localDate: string;
        mood: number;
        energyLevel: number;
        sleepQuality: number;
        sleepHours: number | null;
        fatigueLevel: number;
        muscleRecovery: number;
        motivationLevel: number;
        notes: string | null;
        shareWithTrainer: boolean;
      };
      queuedAt: string;
    }
  | {
      clientMutationId: string;
      kind: "TOGGLE_ITEM";
      payload: {
        itemId: string;
        status:
          | "PENDING"
          | "IN_PROGRESS"
          | "COMPLETED"
          | "PARTIALLY_COMPLETED"
          | "MISSED"
          | "RESCHEDULED";
        scheduledDate?: string;
      };
      queuedAt: string;
    }
  | {
      clientMutationId: string;
      kind: "CREATE_HABIT";
      payload: {
        title: string;
        description?: string | null;
        scheduledDate: string;
        scheduledTime?: string | null;
      };
      queuedAt: string;
    };

const BASE_PREFIX = "apexfit:routine:";
const OWNER_KEY = "apexfit:routine:owner";

function hasStorage(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function getActiveOwner(): string {
  if (!hasStorage()) return "anon";
  return window.localStorage.getItem(OWNER_KEY) || "anon";
}

function cacheKey(localDate: string): string {
  return `${BASE_PREFIX}${getActiveOwner()}:cache:${localDate}`;
}

function queueKey(): string {
  return `${BASE_PREFIX}${getActiveOwner()}:queue`;
}

export function setRoutineOfflineOwner(ownerKey: string): void {
  if (!hasStorage()) return;
  const safe = ownerKey.replace(/[^a-zA-Z0-9_-]/g, "") || "anon";
  window.localStorage.setItem(OWNER_KEY, safe);
}

/**
 * Remove integralmente caches e filas offline de rotina (obrigatório no logout).
 */
export function clearAllRoutineOfflineData(): void {
  if (!hasStorage()) return;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(BASE_PREFIX)) {
        keysToRemove.push(k);
      }
    }
    for (const k of keysToRemove) {
      window.localStorage.removeItem(k);
    }
  } catch {
    // ignora erro de storage
  }
}

export function saveRoutineSnapshot<T>(localDate: string, data: T): void {
  if (!hasStorage()) return;
  try {
    window.localStorage.setItem(cacheKey(localDate), JSON.stringify(data));
    window.localStorage.setItem(cacheKey("latest"), JSON.stringify(data));
  } catch {
    // Quota excedida não deve interromper o fluxo do aluno
  }
}

export function loadRoutineSnapshot<T>(localDate?: string): T | null {
  if (!hasStorage()) return null;
  try {
    const key = localDate ? cacheKey(localDate) : cacheKey("latest");
    const raw =
      window.localStorage.getItem(key) ??
      window.localStorage.getItem(cacheKey("latest"));
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function getPendingRoutineMutations(): OfflineRoutineMutation[] {
  if (!hasStorage()) return [];
  try {
    const raw = window.localStorage.getItem(queueKey());
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OfflineRoutineMutation[]) : [];
  } catch {
    return [];
  }
}

export function enqueueRoutineMutation(
  mutation: OfflineRoutineMutation,
): OfflineRoutineMutation[] {
  const queue = getPendingRoutineMutations();
  if (queue.some((m) => m.clientMutationId === mutation.clientMutationId)) {
    return queue;
  }
  const next = [...queue, mutation];
  if (hasStorage()) {
    try {
      window.localStorage.setItem(queueKey(), JSON.stringify(next));
    } catch {
      // ignora erro de quota
    }
  }
  return next;
}

export function removeRoutineMutation(
  clientMutationId: string,
): OfflineRoutineMutation[] {
  const next = getPendingRoutineMutations().filter(
    (m) => m.clientMutationId !== clientMutationId,
  );
  if (hasStorage()) {
    try {
      window.localStorage.setItem(queueKey(), JSON.stringify(next));
    } catch {
      // ignora erro de quota
    }
  }
  return next;
}

export async function flushRoutineMutations(): Promise<{
  flushed: number;
  remaining: number;
}> {
  const queue = getPendingRoutineMutations();
  if (queue.length === 0) return { flushed: 0, remaining: 0 };

  let flushed = 0;
  for (const item of queue) {
    try {
      if (item.kind === "CHECK_IN") {
        const res = await fetch("/api/student/routine/checkin", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...item.payload,
            clientMutationId: item.clientMutationId,
          }),
        });
        if (
          res.ok ||
          res.status === 409 ||
          (res.status >= 400 &&
            res.status < 500 &&
            res.status !== 401 &&
            res.status !== 429)
        ) {
          removeRoutineMutation(item.clientMutationId);
          if (res.ok) flushed += 1;
        }
      } else if (item.kind === "TOGGLE_ITEM") {
        const res = await fetch("/api/student/routine", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(item.payload),
        });
        if (
          res.ok ||
          res.status === 400 ||
          res.status === 403 ||
          res.status === 404
        ) {
          removeRoutineMutation(item.clientMutationId);
          if (res.ok) flushed += 1;
        }
      } else if (item.kind === "CREATE_HABIT") {
        const res = await fetch("/api/student/routine", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...item.payload,
            clientMutationId: item.clientMutationId,
          }),
        });
        if (
          res.ok ||
          (res.status >= 400 &&
            res.status < 500 &&
            res.status !== 401 &&
            res.status !== 429)
        ) {
          removeRoutineMutation(item.clientMutationId);
          if (res.ok) flushed += 1;
        }
      }
    } catch {
      // Sem conexão — mantém restante na fila
      break;
    }
  }

  return { flushed, remaining: getPendingRoutineMutations().length };
}
