/**
 * Minha Saúde — autorização de profissionais (Fase 4).
 *
 * Regra geral: sem autorização explícita do paciente, o acesso é NEGADO.
 * Fontes de autorização (somadas, nunca ampliadas):
 *  - Personal/nutricionista: vínculo ativo + HealthDataPermission (já existente no app).
 *  - Médico, assessor de corrida, outro profissional e familiar: HealthCareLink ACTIVE aceito pelo
 *    paciente, com categorias escolhidas por ele; papéis profissionais exigem registro APROVADO.
 * Administrador da plataforma NÃO tem acesso clínico por padrão. Pertencer à mesma clínica também
 * não concede acesso: cada profissional precisa do próprio vínculo autorizado.
 */
import { db } from "@/lib/db";
import type { SessionUser } from "@/lib/auth";
import { HttpError } from "@/modules/tenant/guard";

export {
  LINK_ROLES,
  PRO_CATEGORIES,
  PRO_CATEGORY_KEYS,
  ROLE_CATEGORY_LIMITS,
  type LinkRole,
  type ProCategory,
} from "./contracts";
import { PRO_CATEGORIES, ROLE_CATEGORY_LIMITS, type LinkRole, type ProCategory } from "./contracts";

/** Categorias antigas do HealthDataPermission → categorias do painel. */
function fromLegacy(cats: string[]): ProCategory[] {
  const out = new Set<ProCategory>();
  for (const c of cats) {
    if (c === "SYMPTOMS") {
      out.add("SYMPTOMS");
      out.add("CHECKINS");
    } else if (c in PRO_CATEGORIES) out.add(c as ProCategory);
  }
  return [...out];
}

export interface ViewerAccess {
  studentId: string;
  categories: Set<ProCategory>;
  roles: string[];
  canPrescribe: boolean;
}

export async function getApprovedKinds(userId: string): Promise<Set<string>> {
  const profiles = await db.healthProfessionalProfile.findMany({
    where: { userId, status: "APPROVED" },
    select: { kind: true },
  });
  return new Set(profiles.map((p) => p.kind));
}

export async function resolveViewerAccess(viewer: SessionUser, studentId: string): Promise<ViewerAccess> {
  const categories = new Set<ProCategory>();
  const roles: string[] = [];
  const [kinds, links] = await Promise.all([
    getApprovedKinds(viewer.id),
    db.healthCareLink.findMany({ where: { professionalUserId: viewer.id, studentId, status: "ACTIVE" } }),
  ]);
  for (const link of links) {
    const role = link.role as LinkRole;
    if (role !== "FAMILY" && !kinds.has(role)) continue; // registro profissional precisa estar aprovado
    const limits = new Set(ROLE_CATEGORY_LIMITS[role] ?? []);
    for (const c of link.categories) if (limits.has(c as ProCategory)) categories.add(c as ProCategory);
    roles.push(role);
  }
  if (viewer.trainerId) {
    const active = await db.trainerStudent.findFirst({ where: { trainerId: viewer.trainerId, studentId, status: "ACTIVE" } });
    if (active) {
      const perm = await db.healthDataPermission.findUnique({
        where: { studentId_targetType_targetId: { studentId, targetType: "TRAINER", targetId: viewer.trainerId } },
      });
      if (perm?.granted) {
        const lim = new Set(ROLE_CATEGORY_LIMITS.TRAINER);
        for (const c of fromLegacy(perm.allowedCategories)) if (lim.has(c)) categories.add(c);
      }
      roles.push("TRAINER");
    }
  }
  if (viewer.nutritionistId) {
    const active = await db.nutritionistPatient.findFirst({
      where: { nutritionistId: viewer.nutritionistId, studentId, status: "ACTIVE" },
    });
    if (active) {
      const perm = await db.healthDataPermission.findUnique({
        where: { studentId_targetType_targetId: { studentId, targetType: "NUTRITIONIST", targetId: viewer.nutritionistId } },
      });
      if (perm?.granted) {
        const lim = new Set(ROLE_CATEGORY_LIMITS.NUTRITIONIST);
        for (const c of fromLegacy(perm.allowedCategories)) if (lim.has(c)) categories.add(c);
      }
      roles.push("NUTRITIONIST");
    }
  }
  // Prescrever exige: médico aprovado + vínculo ativo de médico + categoria de tratamento liberada.
  const canPrescribe =
    kinds.has("DOCTOR") && links.some((l) => l.role === "DOCTOR") && categories.has("MEDICATION");
  return { studentId, categories, roles, canPrescribe };
}

/** Garante vínculo e categoria; nunca revela se o paciente existe quando não há vínculo. */
export async function requireViewerCategory(
  viewer: SessionUser,
  studentId: string,
  category: ProCategory,
): Promise<ViewerAccess> {
  const access = await resolveViewerAccess(viewer, studentId);
  if (access.roles.length === 0) {
    throw new HttpError(404, "PATIENT_NOT_FOUND", "Paciente não encontrado.");
  }
  if (!access.categories.has(category)) {
    throw new HttpError(403, "CATEGORY_NOT_AUTHORIZED", "O paciente não autorizou o acesso a esta informação.");
  }
  return access;
}

export async function requireAnyLink(viewer: SessionUser, studentId: string): Promise<ViewerAccess> {
  const access = await resolveViewerAccess(viewer, studentId);
  if (access.roles.length === 0) throw new HttpError(404, "PATIENT_NOT_FOUND", "Paciente não encontrado.");
  return access;
}

/** IDs dos pacientes com algum vínculo ativo com o profissional. */
export async function listViewerPatientIds(viewer: SessionUser): Promise<string[]> {
  const ids = new Set<string>();
  const links = await db.healthCareLink.findMany({
    where: { professionalUserId: viewer.id, status: "ACTIVE" },
    select: { studentId: true },
  });
  links.forEach((l) => ids.add(l.studentId));
  if (viewer.trainerId) {
    (await db.trainerStudent.findMany({ where: { trainerId: viewer.trainerId, status: "ACTIVE" }, select: { studentId: true } })).forEach((t) =>
      ids.add(t.studentId),
    );
  }
  if (viewer.nutritionistId) {
    (
      await db.nutritionistPatient.findMany({ where: { nutritionistId: viewer.nutritionistId, status: "ACTIVE" }, select: { studentId: true } })
    ).forEach((n) => ids.add(n.studentId));
  }
  return [...ids];
}

/** Painel profissional: precisa de ao menos um papel profissional (aprovado) ou de vínculo de familiar. */
export async function isHealthProfessional(viewer: SessionUser): Promise<boolean> {
  if (viewer.trainerId || viewer.nutritionistId) return true;
  return (await getApprovedKinds(viewer.id)).size > 0;
}
