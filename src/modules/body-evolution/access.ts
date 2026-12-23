import { db } from "@/lib/db";
import { HttpError } from "@/modules/tenant/guard";

/**
 * Permissões de dados de saúde (LGPD).
 * Regra: sem autorização registrada pelo aluno, o acesso é NEGADO.
 */
export const HEALTH_DATA_CATEGORIES = [
  "WEIGHT",
  "COMPOSITION",
  "NUTRITION",
  "SLEEP",
  "TRAINING",
  "SYMPTOMS",
  "MEDICATION",
] as const;
export type HealthDataCategory = (typeof HEALTH_DATA_CATEGORIES)[number];
export type HealthDataTarget = "TRAINER" | "NUTRITIONIST";

export interface HealthDataAccess {
  weight: boolean;
  composition: boolean;
  nutrition: boolean;
  sleep: boolean;
  training: boolean;
  symptoms: boolean;
  medication: boolean;
}

/** Cada categoria é independente, exceto composição, que exige o peso liberado. */
export function resolveHealthDataAccess(
  perm: { granted: boolean; allowedCategories: string[] } | null | undefined,
): HealthDataAccess {
  const has = (category: HealthDataCategory) =>
    Boolean(perm?.granted && perm.allowedCategories.includes(category));
  return {
    weight: has("WEIGHT"),
    composition: has("WEIGHT") && has("COMPOSITION"),
    nutrition: has("NUTRITION"),
    sleep: has("SLEEP"),
    training: has("TRAINING"),
    symptoms: has("SYMPTOMS"),
    medication: has("MEDICATION"),
  };
}

export async function getHealthDataAccess(
  studentId: string,
  targetType: HealthDataTarget,
  targetId: string,
): Promise<HealthDataAccess> {
  const perm = await db.healthDataPermission.findUnique({
    where: { studentId_targetType_targetId: { studentId, targetType, targetId } },
  });
  return resolveHealthDataAccess(perm);
}

/** IDs dos alunos que liberaram o peso para este profissional. */
export async function listStudentsSharingWeight(
  studentIds: string[],
  targetType: HealthDataTarget,
  targetId: string,
): Promise<Set<string>> {
  if (studentIds.length === 0) return new Set();
  const perms = await db.healthDataPermission.findMany({
    where: { studentId: { in: studentIds }, targetType, targetId, granted: true },
  });
  return new Set(
    perms.filter((p) => resolveHealthDataAccess(p).weight).map((p) => p.studentId),
  );
}

export async function assertHealthDataPermission(
  studentId: string,
  targetType: HealthDataTarget,
  targetId: string,
): Promise<HealthDataAccess> {
  const access = await getHealthDataAccess(studentId, targetType, targetId);
  if (!access.weight) {
    throw new HttpError(
      403,
      "HEALTH_DATA_NOT_SHARED",
      "O aluno não autorizou o compartilhamento de dados corporais com este profissional (LGPD).",
    );
  }
  return access;
}
