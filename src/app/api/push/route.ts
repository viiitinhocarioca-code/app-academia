import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { getRequestMeta } from "@/lib/auth";
import { updateNotificationPreference } from "@/modules/notifications/service";
import { removePushSubscription, savePushSubscription } from "@/modules/push/service";
import { requireAuth } from "@/modules/tenant/guard";

const subscription = z.object({
  endpoint: z.string().url().max(1000),
  keys: z.object({ p256dh: z.string().min(1).max(300), auth: z.string().min(1).max(300) }),
});

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    const { endpoint, keys } = subscription.parse(await req.json());
    const { userAgent } = await getRequestMeta();
    await savePushSubscription(user.id, {
      endpoint,
      ...keys,
      userAgent: userAgent?.slice(0, 200) ?? null,
    });
    await updateNotificationPreference(user.id, { pushEnabled: true });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(req: Request) {
  try {
    const user = await requireAuth();
    const { endpoint } = z.object({ endpoint: z.string().max(1000) }).parse(await req.json());
    await removePushSubscription(user.id, endpoint);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
