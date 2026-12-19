import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  ensureNotificationPreference,
  updateNotificationPreference,
} from "@/modules/notifications/service";
import { requireAuth } from "@/modules/tenant/guard";

const EVENT_TYPES = [
  "WORKOUT_PUBLISHED",
  "WORKOUT_UPDATED",
  "WORKOUT_SCHEDULED",
  "WORKOUT_COMPLETED",
  "FEEDBACK_RECEIVED",
  "RUNNING_SCHEDULED",
  "RUNNING_GOAL_COMPLETED",
  "HYDRATION_REMINDER",
  "ASSESSMENT_AVAILABLE",
  "REASSESSMENT_UPCOMING",
  "CONSULTATION_SCHEDULED",
  "DAILY_GOAL_COMPLETED",
  "ACHIEVEMENT_UNLOCKED",
  "STUDENT_INACTIVE",
  "STUDENT_RETURNED",
  "PLAN_EXPIRING",
] as const;

const preferenceSchema = z.object({
  inAppEnabled: z.boolean().optional(),
  pushEnabled: z.boolean().optional(),
  hydrationReminderEnabled: z.boolean().optional(),
  hydrationFrequencyMin: z.number().int().min(15).max(720).optional(),
  quietHoursEnabled: z.boolean().optional(),
  quietStartTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  quietEndTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  mutedTypes: z.array(z.enum(EVENT_TYPES)).optional(),
  pushSubscriptionJson: z
    .object({
      endpoint: z.string().url().startsWith("https://").max(1000),
      keys: z
        .object({
          p256dh: z.string().max(300),
          auth: z.string().max(300),
        })
        .optional(),
    })
    .nullable()
    .optional(),
});

export async function GET() {
  try {
    const user = await requireAuth();
    const pref = await ensureNotificationPreference(user.id);
    return NextResponse.json({ preference: pref });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const user = await requireAuth();
    const body = await request.json();
    const parsed = preferenceSchema.parse(body);
    const preference = await updateNotificationPreference(user.id, parsed);
    return NextResponse.json({ preference });
  } catch (error) {
    return handleApiError(error);
  }
}
