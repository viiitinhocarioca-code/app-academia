import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  disconnectDevice,
  updateConnectedDevice,
} from "@/modules/body-evolution/service";
import { getStudentScopeId, requireAuth } from "@/modules/tenant/guard";

const patchDeviceSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  isSharedScale: z.boolean().optional(),
  status: z
    .enum([
      "CONNECTED",
      "DISCONNECTED",
      "SYNCING",
      "PERMISSION_PENDING",
      "SYNC_ERROR",
      "NOT_COMPATIBLE",
      "IN_DEVELOPMENT",
    ])
    .optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ deviceId: string }> },
) {
  try {
    const user = await requireAuth();
    const studentId = getStudentScopeId(user);
    const { deviceId } = await context.params;
    const parsed = patchDeviceSchema.parse(await req.json());
    const device = await updateConnectedDevice(studentId, deviceId, parsed);
    return NextResponse.json({ device });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ deviceId: string }> },
) {
  try {
    const user = await requireAuth();
    const studentId = getStudentScopeId(user);
    const { deviceId } = await context.params;
    const device = await disconnectDevice(studentId, deviceId);
    return NextResponse.json({ device });
  } catch (error) {
    return handleApiError(error);
  }
}
