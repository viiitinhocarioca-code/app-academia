import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  listUserNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationCategoryFilter,
} from "@/modules/notifications/service";
import { requireAuth } from "@/modules/tenant/guard";

const patchSchema = z.union([
  z.object({ markAll: z.literal(true) }),
  z.object({ notificationId: z.string().min(1) }),
]);

const VALID_CATEGORIES = new Set<NotificationCategoryFilter>([
  "ALL",
  "WORKOUT",
  "HYDRATION",
  "NUTRITION",
  "COMMERCIAL",
  "ACHIEVEMENTS",
  "ROUTINE",
]);

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    const unreadOnly = request.nextUrl.searchParams.get("unread") === "1";
    const rawCat = (request.nextUrl.searchParams.get("category") ?? "ALL").toUpperCase();
    const category = VALID_CATEGORIES.has(rawCat as NotificationCategoryFilter)
      ? (rawCat as NotificationCategoryFilter)
      : "ALL";
    const data = await listUserNotifications(user, { unreadOnly, category });
    return NextResponse.json(data);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const user = await requireAuth();
    const body = await request.json();
    const parsed = patchSchema.parse(body);

    if ("markAll" in parsed) {
      await markAllNotificationsRead(user.id);
    } else {
      await markNotificationRead(user.id, parsed.notificationId);
    }

    const data = await listUserNotifications(user);
    return NextResponse.json(data);
  } catch (error) {
    return handleApiError(error);
  }
}
