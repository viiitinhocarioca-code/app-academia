import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { recordAuditLog } from "@/lib/audit";
import {
  clearSessionCookie,
  getCurrentSessionUser,
  getRequestMeta,
  revokeSessionToken,
  SESSION_COOKIE_NAME,
} from "@/lib/auth";

export async function POST() {
  const user = await getCurrentSessionUser();
  const meta = await getRequestMeta();
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (rawToken) {
    await revokeSessionToken(rawToken);
  }

  await clearSessionCookie();

  if (user) {
    await recordAuditLog({
      actorUserId: user.id,
      trainerId: user.trainerId,
      action: "LOGOUT",
      entityType: "User",
      entityId: user.id,
      ipAddress: meta.ipAddress,
    });
  }

  return NextResponse.json({ ok: true });
}
