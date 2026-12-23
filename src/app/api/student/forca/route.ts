import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  APPLICATION_SITES,
  FEELINGS,
  RED_FLAGS,
  SCREENING_QUESTIONS,
  SYMPTOMS,
  type ApplicationSite,
  type ScreeningKey,
} from "@/modules/forca/engine";
import {
  deleteApplication,
  endTreatment,
  getStudentForca,
  leaveForca,
  logApplication,
  startTreatment,
  submitChairTest,
  submitScreening,
  submitWeeklyCheckIn,
  submitWellness,
} from "@/modules/forca/service";
import { getStudentScopeId, requireAuth } from "@/modules/tenant/guard";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const scale = z.number().int().min(1).max(5);
const keys = SCREENING_QUESTIONS.map((q) => q.key) as [ScreeningKey, ...ScreeningKey[]];
const sites = Object.keys(APPLICATION_SITES) as [ApplicationSite, ...ApplicationSite[]];

const schema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("SCREENING"),
    isAdult: z.boolean(),
    answers: z.record(z.enum(keys), z.boolean()),
  }),
  z.object({ type: z.literal("LEAVE") }),
  z.object({
    type: z.literal("WELLNESS"),
    feeling: z.enum(FEELINGS),
    symptoms: z.array(z.enum(SYMPTOMS)).max(SYMPTOMS.length),
    redFlags: z.array(z.enum(RED_FLAGS)).max(RED_FLAGS.length),
  }),
  z.object({
    type: z.literal("WEEKLY"),
    appetite: scale,
    energy: scale,
    daysAteAsPlanned: z.number().int().min(0).max(7),
    weightKg: z.number().min(25).max(350).nullable(),
  }),
  z.object({ type: z.literal("CHAIR_TEST"), repetitions: z.number().int().min(0).max(60) }),
  z.object({
    type: z.literal("START_TREATMENT"),
    productName: z.string().trim().min(2).max(60),
    doseLabel: z.string().trim().min(1).max(40),
    frequency: z.enum(["WEEKLY", "DAILY"]),
    dayOfWeek: z.number().int().min(0).max(6).nullable(),
    reminderTime: time,
    prescriber: z.string().trim().max(80).nullable(),
    nextVisitDate: date.nullable(),
    hasPrescription: z.boolean(),
  }),
  z.object({ type: z.literal("END_TREATMENT") }),
  z.object({
    type: z.literal("LOG_APPLICATION"),
    localDate: date,
    localTime: time.nullable(),
    site: z.enum(sites),
    notes: z.string().trim().max(300).nullable(),
    clientMutationId: z.string().min(8).max(80).nullable(),
  }),
  z.object({ type: z.literal("DELETE_APPLICATION"), id: z.string().min(1) }),
]);

export async function GET() {
  try {
    const studentId = getStudentScopeId(await requireAuth());
    return NextResponse.json(await getStudentForca(studentId));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    const studentId = getStudentScopeId(user);
    const input = schema.parse(await req.json());
    let warning: string | null = null;
    switch (input.type) {
      case "SCREENING":
        await submitScreening(studentId, user.id, input);
        break;
      case "LEAVE":
        await leaveForca(studentId);
        break;
      case "WELLNESS":
        await submitWellness(studentId, {
          feeling: input.feeling,
          symptoms: input.symptoms,
          redFlags: input.redFlags,
        });
        break;
      case "WEEKLY":
        await submitWeeklyCheckIn(user, studentId, {
          appetite: input.appetite,
          energy: input.energy,
          daysAteAsPlanned: input.daysAteAsPlanned,
          weightKg: input.weightKg,
        });
        break;
      case "CHAIR_TEST":
        await submitChairTest(studentId, user.id, input.repetitions);
        break;
      case "START_TREATMENT": {
        const { type: _type, ...data } = input;
        void _type;
        await startTreatment(studentId, user.id, data);
        break;
      }
      case "END_TREATMENT":
        await endTreatment(studentId);
        break;
      case "LOG_APPLICATION": {
        const { type: _type, ...data } = input;
        void _type;
        ({ warning } = await logApplication(studentId, data));
        break;
      }
      case "DELETE_APPLICATION":
        await deleteApplication(studentId, input.id);
        break;
    }
    return NextResponse.json({ warning, forca: await getStudentForca(studentId) });
  } catch (error) {
    return handleApiError(error);
  }
}
