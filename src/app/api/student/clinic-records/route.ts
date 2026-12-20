import { db } from "@/lib/db";
import { handleApiError } from "@/lib/api-utils";
import { listConsentOptions, setRecordConsent } from "@/modules/clinic/consent";
import { requireAuth } from "@/modules/tenant/guard";
import { listPatientClinicNotes } from "@/modules/clinic/service";

export async function GET(request: Request) {
  try {
    const user = await requireAuth();
    const org = new URL(request.url).searchParams.get("organizationId");
    if (org) {
      const [items, notes] = await Promise.all([listConsentOptions(user.id, org),listPatientClinicNotes(user.id,org)]);
      return Response.json({ items, notes });
    }
    const clinics = await db.organizationPatient.findMany({
      where: { student: { userId: user.id }, status: "ACTIVE" },
      select: { organization: { select: { id: true, name: true, slug: true } } },
    });
    return Response.json({ clinics: clinics.map(c => c.organization) });
  } catch (error) { return handleApiError(error); }
}

export async function POST(request: Request) {
  try {
    const user = await requireAuth();
    await setRecordConsent(user.id, await request.json());
    return Response.json({ ok: true });
  } catch (error) { return handleApiError(error); }
}
