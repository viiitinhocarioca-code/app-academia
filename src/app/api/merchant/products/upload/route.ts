import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import {
  MAX_PRODUCT_IMAGE_BYTES,
  saveMerchantProductImage,
} from "@/modules/merchant/image-storage";
import { getMerchantScopeId, HttpError, requireAuth } from "@/modules/tenant/guard";

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    const merchantId = getMerchantScopeId(user);
    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      throw new HttpError(400, "MISSING_FILE", "Envie uma imagem no campo 'file'.");
    }
    if (file.size <= 0 || file.size > MAX_PRODUCT_IMAGE_BYTES) {
      throw new HttpError(
        400,
        "INVALID_IMAGE_SIZE",
        "A imagem deve ter até 5 MB.",
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const saved = await saveMerchantProductImage({ merchantId, buffer });
    return NextResponse.json(saved, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
