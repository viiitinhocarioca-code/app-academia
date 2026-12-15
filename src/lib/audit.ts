import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";

export interface AuditInput {
  actorUserId?: string | null;
  trainerId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
}

/**
 * Registra ações administrativas, alterações críticas e tentativas de acesso indevido.
 */
export async function recordAuditLog(input: AuditInput): Promise<void> {
  await db.auditLog.create({
    data: {
      actorUserId: input.actorUserId ?? null,
      trainerId: input.trainerId ?? null,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId ?? null,
      metadata: (input.metadata ?? {}) as Prisma.InputJsonValue,
      ipAddress: input.ipAddress ?? null,
    },
  });
}
