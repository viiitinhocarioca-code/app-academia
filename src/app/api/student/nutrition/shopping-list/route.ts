import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import type { ShoppingListItemDTO } from "@/modules/nutrition/calculator";
import {
  generateShoppingListForStudent,
  updateShoppingListItems,
} from "@/modules/nutrition/service";
import { assertRole, getStudentScopeId, requireAuth } from "@/modules/tenant/guard";

const createSchema = z.object({
  title: z.string().max(120).optional(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  selectedMealItems: z.array(
    z.object({
      name: z.string().min(1),
      grams: z.number().min(0),
      category: z
        .enum(["PRODUCE", "PROTEINS", "CEREALS", "DAIRY", "GROCERY", "OTHER"])
        .optional(),
      purchaseConversionFactor: z.number().positive().nullable().optional(),
    }),
  ),
});

const patchSchema = z.object({
  listId: z.string().min(1),
  items: z.array(z.record(z.string(), z.unknown())),
});

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["STUDENT"]);
    const studentId = getStudentScopeId(user);
    const body = await request.json();
    const parsed = createSchema.parse(body);

    const list = await generateShoppingListForStudent(studentId, parsed);
    return NextResponse.json({ list }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["STUDENT"]);
    const studentId = getStudentScopeId(user);
    const body = await request.json();
    const parsed = patchSchema.parse(body);

    const list = await updateShoppingListItems(
      studentId,
      parsed.listId,
      parsed.items as unknown as ShoppingListItemDTO[],
    );
    return NextResponse.json({ list });
  } catch (error) {
    return handleApiError(error);
  }
}
