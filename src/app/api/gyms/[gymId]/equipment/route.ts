import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { addEquipmentToGym } from "@/modules/gyms/service";
import { requireAuth } from "@/modules/tenant/guard";

const eqSchema = z.object({
  equipmentId: z.string().min(1),
  brand: z.string().max(80).nullable().optional(),
  modelName: z.string().max(80).nullable().optional(),
  category: z.string().max(60).nullable().optional(),
  notes: z.string().max(300).nullable().optional(),
  quantity: z.number().int().min(1).max(200).optional(),
  associatedExIds: z.array(z.string()).max(40).optional(),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ gymId: string }> },
) {
  try {
    const user = await requireAuth();
    const { gymId } = await context.params;
    const body = await request.json();
    const parsed = eqSchema.parse(body);
    const item = await addEquipmentToGym(user.id, gymId, parsed);
    return NextResponse.json({ item }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
