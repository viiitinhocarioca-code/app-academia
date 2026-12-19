import { cookies, headers } from "next/headers";
import type {
  ProfessionalApprovalStatus,
  UserRole,
} from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { generateOpaqueToken, sha256 } from "@/lib/crypto";

export const SESSION_COOKIE_NAME = "academia_session";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 dias

export type WorkspaceKey =
  | "ADMIN"
  | "TRAINER"
  | "NUTRITIONIST"
  | "MERCHANT"
  | "STUDENT";

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  isActive: boolean;
  trainerId: string | null;
  trainerApproved?: boolean;
  nutritionistId?: string | null;
  merchantId?: string | null;
  studentId: string | null;
  availableWorkspaces?: WorkspaceKey[];
  pendingProfiles?: Array<{
    modality: "TRAINER" | "NUTRITIONIST" | "MERCHANT";
    status: ProfessionalApprovalStatus;
  }>;
}

export interface RequestMeta {
  ipAddress: string | null;
  userAgent: string | null;
}

export async function getRequestMeta(): Promise<RequestMeta> {
  try {
    const hdrs = await headers();
    const forwarded = hdrs.get("x-forwarded-for");
    const ipAddress = forwarded
      ? forwarded.split(",")[0]?.trim() ?? null
      : hdrs.get("x-real-ip");
    const userAgent = hdrs.get("user-agent");
    return { ipAddress, userAgent };
  } catch {
    return { ipAddress: null, userAgent: null };
  }
}

export async function createSessionRecord(
  userId: string,
  meta?: RequestMeta,
): Promise<{ rawToken: string; expiresAt: Date }> {
  const rawToken = generateOpaqueToken(32);
  const tokenHash = sha256(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await db.session.create({
    data: {
      userId,
      tokenHash,
      expiresAt,
      ipAddress: meta?.ipAddress ?? null,
      userAgent: meta?.userAgent ?? null,
    },
  });

  await db.user
    .update({
      where: { id: userId },
      data: { lastAccessAt: new Date() },
    })
    .catch(() => {});

  return { rawToken, expiresAt };
}

export async function setSessionCookie(
  rawToken: string,
  expiresAt: Date,
): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

export async function validateSessionToken(
  rawToken: string,
): Promise<SessionUser | null> {
  if (!rawToken) return null;
  const tokenHash = sha256(rawToken);

  const session = await db.session.findUnique({
    where: { tokenHash },
    include: {
      user: {
        include: {
          trainerProfile: { select: { id: true, approvalStatus: true } },
          nutritionistProfile: { select: { id: true, approvalStatus: true } },
          merchantProfile: { select: { id: true, approvalStatus: true } },
          studentProfile: { select: { id: true } },
        },
      },
    },
  });

  if (!session) return null;

  if (session.expiresAt.getTime() <= Date.now()) {
    await db.session.delete({ where: { id: session.id } }).catch(() => {});
    return null;
  }

  if (!session.user.isActive) return null;

  const lastAccessMs = session.user.lastAccessAt?.getTime() ?? 0;
  if (!session.user.lastAccessAt || Date.now() - lastAccessMs > 5 * 60 * 1000) {
    await db.user
      .update({
        where: { id: session.user.id },
        data: { lastAccessAt: new Date() },
      })
      .catch(() => {});
  }

  const trainerApproved =
    session.user.trainerProfile?.approvalStatus === "APPROVED";
  const nutritionistApproved =
    session.user.nutritionistProfile?.approvalStatus === "APPROVED";
  const merchantApproved =
    session.user.merchantProfile?.approvalStatus === "APPROVED";

  const availableWorkspaces: WorkspaceKey[] = [];
  if (session.user.role === "ADMIN") availableWorkspaces.push("ADMIN");
  if (trainerApproved) availableWorkspaces.push("TRAINER");
  if (nutritionistApproved) availableWorkspaces.push("NUTRITIONIST");
  if (merchantApproved) availableWorkspaces.push("MERCHANT");
  if (session.user.studentProfile) availableWorkspaces.push("STUDENT");

  const pendingProfiles: SessionUser["pendingProfiles"] = [];
  if (
    session.user.trainerProfile &&
    session.user.trainerProfile.approvalStatus !== "APPROVED"
  ) {
    pendingProfiles.push({
      modality: "TRAINER",
      status: session.user.trainerProfile.approvalStatus,
    });
  }
  if (
    session.user.nutritionistProfile &&
    session.user.nutritionistProfile.approvalStatus !== "APPROVED"
  ) {
    pendingProfiles.push({
      modality: "NUTRITIONIST",
      status: session.user.nutritionistProfile.approvalStatus,
    });
  }
  if (
    session.user.merchantProfile &&
    session.user.merchantProfile.approvalStatus !== "APPROVED"
  ) {
    pendingProfiles.push({
      modality: "MERCHANT",
      status: session.user.merchantProfile.approvalStatus,
    });
  }

  return {
    id: session.user.id,
    email: session.user.email,
    name: session.user.name,
    role: session.user.role,
    isActive: session.user.isActive,
    trainerId: trainerApproved ? session.user.trainerProfile?.id ?? null : null,
    trainerApproved,
    nutritionistId: nutritionistApproved
      ? session.user.nutritionistProfile?.id ?? null
      : null,
    merchantId: merchantApproved
      ? session.user.merchantProfile?.id ?? null
      : null,
    studentId: session.user.studentProfile?.id ?? null,
    availableWorkspaces,
    pendingProfiles,
  };
}

export async function getCurrentSessionUser(): Promise<SessionUser | null> {
  try {
    const cookieStore = await cookies();
    const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (!rawToken) return null;
    return await validateSessionToken(rawToken);
  } catch {
    return null;
  }
}

export async function revokeSessionToken(rawToken: string): Promise<void> {
  if (!rawToken) return;
  const tokenHash = sha256(rawToken);
  await db.session.deleteMany({ where: { tokenHash } });
}

export async function revokeAllUserSessions(userId: string): Promise<void> {
  await db.session.deleteMany({ where: { userId } });
}
