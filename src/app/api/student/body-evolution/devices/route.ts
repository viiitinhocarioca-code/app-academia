import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  listDevicesAndIntegrations,
  registerConnectedDevice,
} from "@/modules/body-evolution/service";
import { getStudentScopeId, requireAuth } from "@/modules/tenant/guard";

const registerSchema = z.object({
  name: z.string().min(1).max(120),
  manufacturer: z.string().min(1).max(100),
  model: z.string().max(100).nullable().optional(),
  connectionType: z.enum(["BLUETOOTH_BLE", "CLOUD_API", "HEALTH_PLATFORM"]),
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
  supportedMetrics: z.array(z.string()).max(20).optional(),
  bleDeviceId: z.string().max(160).nullable().optional(),
  externalDeviceId: z.string().max(160).nullable().optional(),
  isSharedScale: z.boolean().optional(),
});

export async function GET() {
  try {
    const user = await requireAuth();
    const studentId = getStudentScopeId(user);
    const data = await listDevicesAndIntegrations(studentId);
    return NextResponse.json(data);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    const studentId = getStudentScopeId(user);
    const parsed = registerSchema.parse(await req.json());
    const device = await registerConnectedDevice(studentId, parsed);
    return NextResponse.json({ device }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
