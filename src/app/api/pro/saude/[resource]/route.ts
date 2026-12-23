import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import { checkRateLimit } from "@/lib/rate-limit";
import { isHealthProfessional, PRO_CATEGORY_KEYS, type ProCategory } from "@/modules/saude/access";
import { LOCAL_DATE, prescriptionInput } from "@/modules/saude/contracts";
import * as pro from "@/modules/saude/pro";
import { proSummary } from "@/modules/saude/assistant";
import { HttpError, requireAuth } from "@/modules/tenant/guard";

/**
 * API do painel profissional do Minha Saúde. Cada consulta a dados de paciente passa
 * por access.ts (vínculo + categoria autorizada) e é auditada no serviço.
 */
type Ctx = { params: Promise<{ resource: string }> };
const range = z.object({ from: LOCAL_DATE, to: LOCAL_DATE });

async function viewer(requireProfessional = true) {
  const user = await requireAuth();
  const rl = checkRateLimit(`pro-saude:${user.id}`, 240, 60_000);
  if (!rl.allowed) throw new HttpError(429, "RATE_LIMITED", "Muitas requisições. Aguarde um pouco.");
  if (requireProfessional && !(await isHealthProfessional(user))) {
    throw new HttpError(403, "NOT_A_PROFESSIONAL", "Acesso exclusivo para profissionais com registro aprovado.");
  }
  return user;
}

export async function GET(request: Request, ctx: Ctx) {
  try {
    const { resource } = await ctx.params;
    const p = Object.fromEntries(new URL(request.url).searchParams.entries());
    switch (resource) {
      case "perfis": {
        const user = await viewer(false);
        return NextResponse.json({ items: await pro.listMyProfessionalProfiles(user.id) });
      }
      case "painel":
        return NextResponse.json(await pro.proDashboard(await viewer(), { q: p.q }));
      case "paciente": {
        const v = await viewer();
        const tab = z.enum(pro.PATIENT_TABS).parse(p.aba ?? "overview");
        const r = p.from && p.to ? range.parse(p) : undefined;
        return NextResponse.json(await pro.proPatientTab(v, z.string().min(1).parse(p.id), tab, r));
      }
      case "mensal": {
        const v = await viewer();
        const a = range.parse({ from: p.from, to: p.to });
        const b = p.cfrom && p.cto ? range.parse({ from: p.cfrom, to: p.cto }) : undefined;
        return NextResponse.json(await pro.proMonthly(v, z.string().min(1).parse(p.id), a, b));
      }
      case "feedback": {
        const v = await viewer();
        const r = range.parse(p);
        const category = p.categoria && (PRO_CATEGORY_KEYS as string[]).includes(p.categoria) ? (p.categoria as ProCategory) : undefined;
        return NextResponse.json(await pro.proFeedback(v, { ...r, category, pendingOnly: p.pendentes === "1" }));
      }
      case "programas":
        return NextResponse.json({ items: await pro.listProPrograms(await viewer()) });
      case "resumo": {
        const v = await viewer();
        const r = range.parse(p);
        return NextResponse.json(await proSummary(v, z.string().min(1).parse(p.id), r.from, r.to, p.ia === "1"));
      }
      default:
        throw new HttpError(404, "RESOURCE_NOT_FOUND", "Recurso desconhecido.");
    }
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request, ctx: Ctx) {
  try {
    const { resource } = await ctx.params;
    const body = await request.json();
    switch (resource) {
      case "perfis": {
        const user = await viewer(false);
        return NextResponse.json({ id: await pro.requestProfessionalProfile(user.id, pro.professionalProfileInput.parse(body)) }, { status: 201 });
      }
      case "convites": {
        const v = await viewer();
        const input = z
          .object({ email: z.string().email(), role: z.enum(["DOCTOR", "RUNNING_COACH", "HEALTH_PRO"]), message: z.string().trim().max(300).nullable() })
          .parse(body);
        return NextResponse.json(await pro.proInvitePatient(v, input));
      }
      case "tratamentos": {
        const v = await viewer();
        const { studentId, ...rest } = z.object({ studentId: z.string().min(1) }).passthrough().parse(body);
        return NextResponse.json({ id: await pro.proCreateTreatment(v, studentId, pro.proTreatmentInput.parse(rest)) }, { status: 201 });
      }
      case "prescricoes": {
        const v = await viewer();
        const input = z.object({ studentId: z.string().min(1), treatmentId: z.string().min(1), prescription: prescriptionInput }).parse(body);
        await pro.proAddPrescriptionVersion(v, input.studentId, input.treatmentId, input.prescription);
        return NextResponse.json({ ok: true }, { status: 201 });
      }
      case "notas": {
        const v = await viewer();
        const input = z
          .object({ studentId: z.string().min(1), title: z.string().trim().max(120).nullable(), body: z.string().trim().min(2).max(4000), visibility: z.enum(["PRIVATE", "PATIENT"]) })
          .parse(body);
        return NextResponse.json({ id: await pro.proAddNote(v, input.studentId, input) }, { status: 201 });
      }
      case "feedback":
        await pro.proReviewFeedback(await viewer(), pro.reviewInput.parse(body));
        return NextResponse.json({ ok: true });
      case "programas": {
        const v = await viewer();
        const { id, ...rest } = z.object({ id: z.string().min(1).optional() }).passthrough().parse(body);
        return NextResponse.json({ id: await pro.saveProgram(v, pro.programInput.parse(rest), id) });
      }
      case "agenda": {
        const v = await viewer();
        const { studentId, ...rest } = z.object({ studentId: z.string().min(1) }).passthrough().parse(body);
        return NextResponse.json({ id: await pro.proCreateAppointment(v, studentId, pro.proAppointmentInput.parse(rest)) }, { status: 201 });
      }
      case "agenda-status": {
        const v = await viewer();
        const input = z
          .object({ id: z.string().min(1), status: z.enum(["SCHEDULED", "DONE", "CANCELED"]).optional(), localDate: LOCAL_DATE.optional(), localTime: z.string().regex(/^\d{2}:\d{2}$/).nullable().optional() })
          .parse(body);
        const { id, ...patch } = input;
        await pro.proUpdateAppointment(v, id, patch);
        return NextResponse.json({ ok: true });
      }
      default:
        throw new HttpError(404, "RESOURCE_NOT_FOUND", "Recurso desconhecido.");
    }
  } catch (error) {
    return handleApiError(error);
  }
}
