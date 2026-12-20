import "dotenv/config";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { after, describe, it } from "node:test";
import { db } from "../src/lib/db";
import { hashPassword } from "../src/lib/crypto";
import {
  createClinicAppointment,
  createMultidisciplinaryPlan,
  createProfessionalNote,
  getClinicDashboard,
  listClinicPatients,
  updateClinicAppointmentStatus,
  getClinicIntegratedPatientView,
  getClinicPatientTimeline,
  grantCrossProfessionalShare,
  registerClinicPatient,
  revokeCrossProfessionalShare,
  updateMultidisciplinaryTaskStatus,
} from "../src/modules/clinic/service";
import { addOrganizationMember, createOrganization, removeOrganizationMember, createOrganizationUnit } from "../src/modules/organizations/service";
import { HttpError } from "../src/modules/tenant/guard";
import { listConsentOptions, setRecordConsent } from "../src/modules/clinic/consent";
import { editClinicNote,listPatientClinicNotes } from "../src/modules/clinic/service";
import { clinicAvailability,nutritionWindow } from "../src/modules/clinic/schedule";
import { createNutritionAppointment, updateNutritionAppointmentStatus } from "../src/modules/nutrition/service";

const tag = crypto.randomBytes(4).toString("hex");
const createdUserIds: string[] = [];
const createdOrgIds: string[] = [];

after(async () => {
  if (createdOrgIds.length > 0) {
    await db.organization.deleteMany({ where: { id: { in: createdOrgIds } } });
  }
  if (createdUserIds.length > 0) {
    await db.user.deleteMany({ where: { id: { in: createdUserIds } } });
  }
  await db.$disconnect();
});

describe("Fase 4.1-B — Clínicas Multidisciplinares, Recepção & Compartilhamento Seletivo", () => {
  it("isola recepção de dados clínicos, bloqueia conflito de agenda, protege notas privadas e revoga compartilhamento", async () => {
    const owner = await db.user.create({
      data: {
        name: `Owner ${tag}`,
        email: `own41b-${tag}@test.local`,
        passwordHash: await hashPassword("Pass@123456"),
        role: "TRAINER",
        trainerProfile: { create: { approvalStatus: "APPROVED" } },
      },
      include: { trainerProfile: true },
    });
    const nutri = await db.user.create({
      data: {
        name: `Nutri ${tag}`,
        email: `nut41b-${tag}@test.local`,
        passwordHash: await hashPassword("Pass@123456"),
        role: "NUTRITIONIST",
        nutritionistProfile: { create: { approvalStatus: "APPROVED" } },
      },
      include: { nutritionistProfile: true },
    });
    const reception = await db.user.create({
      data: {
        name: `Recep ${tag}`,
        email: `rec41b-${tag}@test.local`,
        passwordHash: await hashPassword("Pass@123456"),
        role: "TRAINER",
      },
    });
    const patient = await db.user.create({
      data: {
        name: `Patient ${tag}`,
        email: `pat41b-${tag}@test.local`,
        passwordHash: await hashPassword("Pass@123456"),
        role: "STUDENT",
        studentProfile: { create: {} },
      },
      include: { studentProfile: true },
    });
    createdUserIds.push(owner.id, nutri.id, reception.id, patient.id);

    const org = await createOrganization(owner.id, { name: `Clínica ${tag}` });
    createdOrgIds.push(org.id);
    const commercial=await db.commercialPlan.create({data:{name:"QA",slug:"qa-"+tag,profileType:"ORGANIZATION",maxUnits:0,maxProfessionals:0,maxActivePatients:0,modulesJson:["CLINIC"]}});
    try{
      const sub=await db.subscription.create({data:{organizationId:org.id,userId:owner.id,planId:commercial.id,status:"ACTIVE",priceCentsSnapshot:0}});
      try{
        await assert.rejects(()=>createOrganizationUnit(owner.id,org.id,{name:"Excedente"}),{code:"ORG_LIMIT_REACHED"});
        await assert.rejects(()=>addOrganizationMember(owner.id,org.id,{email:nutri.email,role:"NUTRITIONIST"}),{code:"ORG_LIMIT_REACHED"});
        await assert.rejects(()=>registerClinicPatient(owner.id,org.id,{studentId:patient.studentProfile!.id}),{code:"ORG_LIMIT_REACHED"});
        await db.subscription.update({where:{id:sub.id},data:{contractedModules:["TRAINING"]}});
        await assert.rejects(()=>addOrganizationMember(owner.id,org.id,{email:nutri.email,role:"NUTRITIONIST"}),{code:"ORG_MODULE_DISABLED"});
      } finally{await db.subscription.delete({where:{id:sub.id}})}
    } finally{await db.commercialPlan.delete({where:{id:commercial.id}})}

    await addOrganizationMember(owner.id, org.id, { email: nutri.email, role: "NUTRITIONIST" });
    await addOrganizationMember(owner.id, org.id, { email: reception.email, role: "RECEPTIONIST" });

    await db.trainerStudent.create({
      data: { trainerId: owner.trainerProfile!.id, studentId: patient.studentProfile!.id, status: "ACTIVE" },
    });

    // Recepção PODE cadastrar paciente e agendar horário
    const registration=await registerClinicPatient(reception.id, org.id, { studentId: patient.studentProfile!.id });
    assert.equal("goal" in registration.student,false);
    assert.equal("goal" in (await listClinicPatients(reception.id,org.id)).patients[0].student,false);
    const unit=await createOrganizationUnit(owner.id,org.id,{name:"Unidade B"});
    const other=await createOrganization(owner.id,{name:"Outra "+tag});
    createdOrgIds.push(other.id);
    await assert.rejects(()=>getClinicIntegratedPatientView(nutri.id,other.id,patient.studentProfile!.id),{code:"FORBIDDEN_ORGANIZATION"});
    await assert.rejects(()=>addOrganizationMember(owner.id,other.id,{email:nutri.email,role:"NUTRITIONIST",unitId:unit.id}),{code:"INVALID_UNIT"});
    const start = new Date(Date.now() + 2 * 3600_000).toISOString();
    const end = new Date(Date.now() + 3 * 3600_000).toISOString();
    const booking=await createClinicAppointment(reception.id, org.id, {
      unitId:unit.id,
      studentId: patient.studentProfile!.id,
      professionalUserId: nutri.id,
      appointmentType: "CONSULTATION",
      startsAt: start,
      endsAt: end,
    });

    // Conflito de agenda bloqueado (409)
    await assert.rejects(
      () =>
        createClinicAppointment(reception.id, org.id, {
          studentId: patient.studentProfile!.id,
          professionalUserId: nutri.id,
          appointmentType: "FOLLOW_UP",
          startsAt: start,
          endsAt: end,
        }),
      (e: unknown) => e instanceof HttpError && e.code === "SCHEDULE_CONFLICT",
    );

    await assert.rejects(()=>updateClinicAppointmentStatus(reception.id,org.id,booking.id,"RESCHEDULED"),{code:"INVALID_INTERVAL"});
    const moved=await updateClinicAppointmentStatus(reception.id,org.id,booking.id,"RESCHEDULED",{startsAt:end,endsAt:new Date(Date.parse(end)+3600000).toISOString()});
    assert.equal(moved.startsAt.toISOString(),end);
    assert.equal(moved.status,"SCHEDULED");
    const slots=await clinicAvailability(reception.id,org.id,nutri.id,new Date(start),moved.endsAt,60);
    assert.deepEqual(slots.map(s=>s.startsAt.toISOString()),[start]);
    await assert.rejects(()=>clinicAvailability(owner.id,other.id,nutri.id,new Date(start),moved.endsAt,60),{code:"INVALID_PROFESSIONAL"});
    const nutritionistId=nutri.nutritionistProfile!.id;
    const studentId=patient.studentProfile!.id;
    await db.nutritionistPatient.create({data:{nutritionistId,studentId,status:"ACTIVE"}});
    const day="2037-07-17";
    const window=nutritionWindow(day,"10:00",60);
    const bookingInput={studentId,professionalUserId:nutri.id,appointmentType:"CONSULTATION",startsAt:window.startsAt.toISOString(),endsAt:window.endsAt.toISOString()};
    const nutritionBooking=await createNutritionAppointment(nutritionistId,nutri.id,{studentId,scheduledDate:day,scheduledTime:"10:00",durationMin:60});
    await assert.rejects(()=>createClinicAppointment(reception.id,org.id,bookingInput),{code:"SCHEDULE_CONFLICT"});
    assert.deepEqual(await clinicAvailability(reception.id,org.id,nutri.id,window.startsAt,window.endsAt,60),[]);
    await updateNutritionAppointmentStatus(nutritionistId,nutritionBooking.id,nutri.id,{status:"CANCELLED"});
    const shared=await createClinicAppointment(reception.id,org.id,bookingInput);
    await assert.rejects(()=>createNutritionAppointment(nutritionistId,nutri.id,{studentId,scheduledDate:day,scheduledTime:"10:30"}),{code:"SCHEDULE_CONFLICT"});
    await updateClinicAppointmentStatus(reception.id,org.id,shared.id,"CANCELLED");
    // Recepção BLOQUEADA de acessar prontuário integrado e linha do tempo (403)
    await assert.rejects(
      () => getClinicIntegratedPatientView(reception.id, org.id, patient.studentProfile!.id),
      (e: unknown) => e instanceof HttpError && e.code === "RECEPTIONIST_CLINICAL_FORBIDDEN",
    );
    await assert.rejects(
      () =>
        createProfessionalNote(reception.id, org.id, {
          studentId: patient.studentProfile!.id,
          category: "CLINICAL",
          visibility: "PRIVATE",
          body: "Tentativa indevida",
        }),
      (e: unknown) => e instanceof HttpError && e.code === "RECEPTIONIST_NOTE_FORBIDDEN",
    );

    // Nota privada do nutricionista NÃO aparece para o dono da clínica!
    const privNote = await createProfessionalNote(nutri.id, org.id, {
      studentId: patient.studentProfile!.id,
      category: "CLINICAL",
      visibility: "PRIVATE",
      body: "Sigilo nutricional",
    });
    const ownerView = await getClinicIntegratedPatientView(owner.id, org.id, patient.studentProfile!.id);
    assert.ok(!ownerView.notes.some((n) => n.id === privNote.id));
    const patientNote=await createProfessionalNote(nutri.id,org.id,{studentId,visibility:"PATIENT",category:"GENERAL",body:"Orientação inicial"});
    const edit={noteId:patientNote.id,body:"Orientação atualizada",updatedAt:patientNote.updatedAt.toISOString()};
    await assert.rejects(()=>editClinicNote(owner.id,org.id,edit),{code:"NOTE_EDIT_FORBIDDEN"});
    await assert.rejects(()=>editClinicNote(reception.id,org.id,edit),{code:"NOTE_EDIT_FORBIDDEN"});
    await editClinicNote(nutri.id,org.id,edit);
    await assert.rejects(()=>editClinicNote(nutri.id,org.id,edit),{code:"STALE_NOTE"});
    const patientNotes=await listPatientClinicNotes(patient.id,org.id);
    assert.deepEqual(patientNotes.map(n=>n.body),[edit.body]);
    await assert.rejects(()=>listPatientClinicNotes(reception.id,org.id),{code:"CLINIC_PATIENT_DENIED"});
    await db.nutritionistPatient.update({where:{nutritionistId_studentId:{nutritionistId,studentId}},data:{status:"ARCHIVED"}});

    // C-01: OWNER sem acesso clínico NÃO pode se autoconceder compartilhamento de NUTRITION
    await assert.rejects(
      () =>
        grantCrossProfessionalShare(owner.id, org.id, {
          studentId: patient.studentProfile!.id,
          granteeUserId: owner.id,
          categories: ["NUTRITION"],
          purpose: "Tentativa indevida de escalonamento",
        }),
      (e: unknown) =>
        e instanceof HttpError &&
        (e.code === "SHARE_GRANT_FORBIDDEN" || e.code === "SHARE_ESCALATION_FORBIDDEN"),
    );

    // Compartilhamento seletivo + revogação
    const grant = await grantCrossProfessionalShare(patient.id, org.id, {
      studentId: patient.studentProfile!.id,
      granteeUserId: nutri.id,
      categories: ["TRAINING"],
      purpose: "Ajuste nutricional conforme volume de treino",
    });
    const nutriViewWithGrant = await getClinicIntegratedPatientView(nutri.id, org.id, patient.studentProfile!.id);
    assert.equal(nutriViewWithGrant.sections.training.authorized, true);

    const plan = await db.workoutPlan.create({
      data: { studentId: patient.studentProfile!.id, trainerId: owner.trainerProfile!.id, name: "Plano privado" },
    });
    await registerClinicPatient(owner.id, other.id, { studentId: patient.studentProfile!.id });
    const request = { organizationId: org.id, source: "WorkoutPlan" as const, recordId: plan.id, enabled: true };
    const visiblePlans = async (actor: string, clinic: string) =>
      (await getClinicIntegratedPatientView(actor, clinic, patient.studentProfile!.id)).sections.scheduled.items;
    assert.deepEqual(await visiblePlans(nutri.id, org.id), []);
    assert.deepEqual(await visiblePlans(owner.id, org.id), []);
    assert.ok((await listConsentOptions(patient.id,org.id)).some(i => i.recordId === plan.id && !i.enabled));
    await assert.rejects(() => setRecordConsent(owner.id, request), {code:"CLINIC_PATIENT_DENIED"});
    await assert.rejects(() => setRecordConsent(patient.id, {...request, recordId:"not-owned"}), {code:"RECORD_NOT_AVAILABLE"});
    await setRecordConsent(patient.id, request);
    assert.equal((await visiblePlans(nutri.id, org.id))[0].id,plan.id);
    assert.deepEqual(await visiblePlans(owner.id, other.id), []);
    await setRecordConsent(patient.id, {...request,enabled:false});
    assert.deepEqual(await visiblePlans(nutri.id, org.id), []);

    await assert.rejects(()=>grantCrossProfessionalShare(nutri.id,org.id,{studentId:patient.studentProfile!.id,granteeUserId:nutri.id,categories:["TRAINING"],purpose:"Renovar delegação"}),{code:"SHARE_ESCALATION_FORBIDDEN"});
    await revokeCrossProfessionalShare(patient.id, grant.id);
    const nutriViewRevoked = await getClinicIntegratedPatientView(nutri.id, org.id, patient.studentProfile!.id);
    assert.equal(nutriViewRevoked.sections.training.authorized, false);

    // Plano multidisciplinar + bloqueio cross-domain
    const mPlan = await createMultidisciplinaryPlan(owner.id, org.id, {
      studentId: patient.studentProfile!.id,
      title: "Plano Integrado",
      sharedObjective: "Reabilitação e condicionamento",
      tasks: [{ domain: "NUTRITION", title: "Ajustar aporte proteico" }],
    });
    await assert.rejects(
      () => updateMultidisciplinaryTaskStatus(reception.id, org.id, mPlan.tasks[0].id, "COMPLETED"),
      (e: unknown) => e instanceof HttpError && e.code === "DOMAIN_FORBIDDEN",
    );

    // Linha do tempo integrada e dashboard institucional agregado
    const ownPlan=await createMultidisciplinaryPlan(owner.id,org.id,{studentId,title:"Meta comum",sharedObjective:"Revisar orientações",tasks:[{domain:"GENERAL",title:"Acompanhar"}]});
    const taskId=ownPlan.tasks[0].id;
    await updateMultidisciplinaryTaskStatus(owner.id,org.id,taskId,"IN_PROGRESS");
    await updateMultidisciplinaryTaskStatus(owner.id,org.id,taskId,"COMPLETED");
    const latest=await getClinicIntegratedPatientView(owner.id,org.id,studentId);
    const history=latest.multidisciplinaryPlans.find(p=>p.id===ownPlan.id)!.tasks[0].history;
    assert.deepEqual(history.map(h=>h.status),["COMPLETED","IN_PROGRESS"]);
    const timeline = await getClinicPatientTimeline(owner.id, org.id, patient.studentProfile!.id);
    assert.ok(timeline.length >= 1);
    const dash = await getClinicDashboard(owner.id, org.id);
    assert.equal(dash.kpis.activePatients, 1);
    assert.equal(dash.kpis.scheduledAppointments, 1);
    await removeOrganizationMember(owner.id,org.id,nutri.id);
    await assert.rejects(()=>getClinicIntegratedPatientView(nutri.id,org.id,patient.studentProfile!.id),{code:"FORBIDDEN_ORGANIZATION"});
    assert.ok(await db.professionalNote.findUnique({where:{id:privNote.id}}));
  });
});
