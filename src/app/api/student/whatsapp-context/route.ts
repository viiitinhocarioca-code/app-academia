import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { getStudentWhatsAppContacts } from "@/modules/whatsapp/service";
import { assertRole, getStudentScopeId, requireAuth } from "@/modules/tenant/guard";

export async function GET() {
  try {
    const user = await requireAuth();
    assertRole(user, ["STUDENT"]);
    const studentId = getStudentScopeId(user);
    const contacts = await getStudentWhatsAppContacts(studentId);
    return NextResponse.json(contacts);
  } catch (error) {
    return handleApiError(error);
  }
}
