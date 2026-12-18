import type {
  HydrationDashboardData,
  OfflineHydrationMutation,
} from "./contracts";

const QUEUE_KEY = "apexfit.hydration.queue.v1";
const SNAPSHOT_KEY = "apexfit.hydration.snapshot.v1";

function canUseStorage(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

export function getPendingHydrationMutations(): OfflineHydrationMutation[] {
  if (!canUseStorage()) return [];
  try {
    const raw = window.localStorage.getItem(QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OfflineHydrationMutation[]) : [];
  } catch {
    return [];
  }
}

function savePendingHydrationMutations(items: OfflineHydrationMutation[]): void {
  if (!canUseStorage()) return;
  try {
    window.localStorage.setItem(QUEUE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors silently; live network requests still work
  }
}

export function enqueueHydrationMutation(mutation: OfflineHydrationMutation): void {
  const current = getPendingHydrationMutations();
  if (current.some((item) => item.clientMutationId === mutation.clientMutationId)) {
    return;
  }
  savePendingHydrationMutations([...current, mutation]);
}

export function removePendingHydrationMutations(ids: string[]): void {
  if (ids.length === 0) return;
  const idSet = new Set(ids);
  const remaining = getPendingHydrationMutations().filter(
    (item) => !idSet.has(item.clientMutationId),
  );
  savePendingHydrationMutations(remaining);
}

export function loadCachedHydrationSnapshot(): HydrationDashboardData | null {
  if (!canUseStorage()) return null;
  try {
    const raw = window.localStorage.getItem(SNAPSHOT_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as HydrationDashboardData;
  } catch {
    return null;
  }
}

export function saveCachedHydrationSnapshot(snapshot: HydrationDashboardData): void {
  if (!canUseStorage()) return;
  try {
    window.localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota errors
  }
}

export async function flushHydrationMutations(): Promise<{
  flushedIds: string[];
  dashboard?: HydrationDashboardData;
}> {
  const pending = getPendingHydrationMutations();
  if (pending.length === 0) {
    return { flushedIds: [] };
  }

  const res = await fetch("/api/student/hydration", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ batch: pending }),
  });

  if (!res.ok) {
    throw new Error(`HYDRATION_SYNC_FAILED_${res.status}`);
  }

  const data = (await res.json()) as {
    syncedMutationIds?: string[];
    dashboard?: HydrationDashboardData;
  };
  const flushedIds = data.syncedMutationIds ?? pending.map((m) => m.clientMutationId);
  removePendingHydrationMutations(flushedIds);
  if (data.dashboard) {
    saveCachedHydrationSnapshot(data.dashboard);
  }
  return { flushedIds, dashboard: data.dashboard };
}
