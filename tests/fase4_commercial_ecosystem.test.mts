import "dotenv/config";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { after, describe, it } from "node:test";
import { db } from "../src/lib/db";
import { hashPassword } from "../src/lib/crypto";
import {
  createClubBenefit,
  generateBenefitRedemptionToken,
  getStudentClubPassport,
  validateBenefitRedemptionByPartner,
} from "../src/modules/club/service";
import {
  getOrCreateConversation,
  reportChatConversation,
  sendChatMessage,
  updateConversationStatus,
} from "../src/modules/chat/service";
import {
  createCollectiveChallenge,
  createSportEvent,
  updateEventParticipation,
} from "../src/modules/events/service";
import {
  createProfessionalLead,
  reviewProfessionalVerificationByAdmin,
  searchMarketplaceProfessionals,
  updateLeadStatus,
  upsertPublicProfessionalProfile,
} from "../src/modules/marketplace/service";
import {
  addOrganizationMember,
  createOrganization,
  getOrganizationDetail,
  updateOrganizationBranding,
} from "../src/modules/organizations/service";
import { getStudentRoutine } from "../src/modules/routine/service";
import { HttpError } from "../src/modules/tenant/guard";

const tag = crypto.randomBytes(4).toString("hex");
const createdUserIds: string[] = [];
const createdBenefitIds: string[] = [];
const createdOrgIds: string[] = [];
const createdEventIds: string[] = [];

after(async () => {
  if (createdEventIds.length > 0) {
    await db.sportEvent.deleteMany({ where: { id: { in: createdEventIds } } });
  }
  if (createdBenefitIds.length > 0) {
    await db.clubBenefit.deleteMany({ where: { id: { in: createdBenefitIds } } });
  }
  if (createdOrgIds.length > 0) {
    await db.organization.deleteMany({ where: { id: { in: createdOrgIds } } });
  }
  if (createdUserIds.length > 0) {
    await db.user.deleteMany({ where: { id: { in: createdUserIds } } });
  }
  await db.$disconnect();
});

describe("Fase 4 — Marketplace, Clube QR, White Label, Chat & Eventos", () => {
  it("marketplace, verificação admin, CRM de leads e clube de benefícios com QR de uso único", async () => {
    const admin = await db.user.create({
      data: {
        name: `Admin Eco ${tag}`,
        email: `admin-eco-${tag}@test.apexfit.local`,
        passwordHash: await hashPassword("Admin@123456"),
        role: "ADMIN",
      },
    });
    const trainer = await db.user.create({
      data: {
        name: `Trainer Mkt ${tag}`,
        email: `tr-mkt-${tag}@test.apexfit.local`,
        passwordHash: await hashPassword("Pass@123456"),
        role: "TRAINER",
        trainerProfile: { create: { approvalStatus: "APPROVED" } },
      },
      include: { trainerProfile: true },
    });
    const merchant = await db.user.create({
      data: {
        name: `Loja Club ${tag}`,
        email: `mc-${tag}@test.apexfit.local`,
        passwordHash: await hashPassword("Pass@123456"),
        role: "MERCHANT",
        merchantProfile: {
          create: { businessName: `Store ${tag}`, approvalStatus: "APPROVED" },
        },
      },
      include: { merchantProfile: true },
    });
    const student = await db.user.create({
      data: {
        name: `Aluno Eco ${tag}`,
        email: `st-eco-${tag}@test.apexfit.local`,
        passwordHash: await hashPassword("Pass@123456"),
        role: "STUDENT",
        studentProfile: { create: { timezone: "America/Sao_Paulo" } },
      },
      include: { studentProfile: true },
    });
    createdUserIds.push(admin.id, trainer.id, merchant.id, student.id);

    // Publica perfil no marketplace (não auto-verificado)
    const pub = await upsertPublicProfessionalProfile(trainer.id, {
      modality: "TRAINER",
      displayName: `Coach ${tag}`,
      city: `Cidade${tag}`,
      registrationCode: "CREF-12345",
      verificationDocRef: "doc-cref-ref",
      specialties: ["Hipertrofia"],
      isPublished: true,
    });
    assert.equal(pub.verificationStatus, "PENDING_REVIEW");

    await reviewProfessionalVerificationByAdmin({
      actorUserId: admin.id,
      profileId: pub.id,
      status: "VERIFIED",
    });

    const found = await searchMarketplaceProfessionals({ city: `Cidade${tag}` });
    assert.equal(found.length, 1);
    assert.equal(found[0].isVerified, true);

    // M-06: editar registro profissional em perfil VERIFIED reabre revisão
    const edited = await upsertPublicProfessionalProfile(trainer.id, {
      modality: "TRAINER",
      displayName: `Coach ${tag}`,
      city: `Cidade${tag}`,
      registrationCode: "CREF-99999",
      verificationDocRef: "doc-cref-ref",
      specialties: ["Hipertrofia"],
      isPublished: true,
    });
    assert.equal(edited.verificationStatus, "PENDING_REVIEW");

    // Lead CRM
    const lead = await createProfessionalLead({
      slug: pub.slug,
      visitorName: "Interessado Teste",
      visitorEmail: `lead-${tag}@test.local`,
      goal: "Corrida 10K",
    });
    const converted = await updateLeadStatus({
      professionalUserId: trainer.id,
      leadId: lead.id,
      status: "CONVERTED",
    });
    assert.equal(converted.status, "CONVERTED");

    // Clube de benefícios + Passaporte QR (zero dados de saúde) + uso único
    const benefit = await createClubBenefit(merchant.id, {
      title: `Desconto Garrafa ${tag}`,
      description: "15% off em squeezes",
      benefitType: "PARTNER_STORE",
      partnerName: `Store ${tag}`,
      merchantId: merchant.merchantProfile!.id,
      discountLabel: "15% OFF",
      city: `Cidade${tag}`,
      startsAt: new Date(Date.now() - 86400_000).toISOString(),
      endsAt: new Date(Date.now() + 7 * 86400_000).toISOString(),
    });
    createdBenefitIds.push(benefit.id);

    const passport = await getStudentClubPassport(student.id);
    assert.ok(passport.member.qrSvgPaths.length > 0);
    assert.equal("weightKg" in passport.member, false);

    const tok = await generateBenefitRedemptionToken(student.id, benefit.id);
    const val = await validateBenefitRedemptionByPartner({
      actorUserId: merchant.id,
      actorRole: "MERCHANT",
      merchantId: merchant.merchantProfile!.id,
      tokenCode: tok.tokenCode,
    });
    assert.equal(val.validated, true);

    // Reutilização do mesmo token QR -> 409 TOKEN_ALREADY_USED
    await assert.rejects(
      () =>
        validateBenefitRedemptionByPartner({
          actorUserId: merchant.id,
          actorRole: "MERCHANT",
          merchantId: merchant.merchantProfile!.id,
          tokenCode: tok.tokenCode,
        }),
      (e: unknown) => e instanceof HttpError && e.status === 409,
    );

    // Organização White Label sem acesso clínico automático + isolamento
    const org = await createOrganization(trainer.id, {
      name: `Studio ${tag}`,
      primaryColor: "#CDFA48",
    });
    createdOrgIds.push(org.id);
    const detail = await getOrganizationDetail(trainer.id, org.id);
    assert.equal(detail.myCanAccessClinicalNotes, false);

    await assert.rejects(
      () => getOrganizationDetail(student.id, org.id),
      (e: unknown) => e instanceof HttpError && e.status === 403,
    );
    await assert.rejects(
      () => updateOrganizationBranding(trainer.id, org.id, { primaryColor: "javascript:alert(1)" }),
      (e: unknown) => e instanceof HttpError && e.status === 400,
    );

    // M-01: MANAGER não pode se autopromover para OWNER
    await addOrganizationMember(trainer.id, org.id, {
      email: merchant.email,
      role: "MANAGER",
    });
    await assert.rejects(
      () =>
        addOrganizationMember(merchant.id, org.id, {
          email: merchant.email,
          role: "OWNER",
        }),
      (e: unknown) => e instanceof HttpError && e.code === "OWNER_REQUIRED",
    );

    // Chat: lojista bloqueado de enviar DM para aluno (403)
    await assert.rejects(
      () => getOrCreateConversation(merchant.id, student.id),
      (e: unknown) => e instanceof HttpError && e.code === "MERCHANT_DM_FORBIDDEN",
    );

    // Chat entre personal vinculado e aluno funciona + block/report
    await db.trainerStudent.create({
      data: { trainerId: trainer.trainerProfile!.id, studentId: student.studentProfile!.id, status: "ACTIVE" },
    });
    const conv = await getOrCreateConversation(trainer.id, student.id);
    await sendChatMessage({ senderUserId: trainer.id, conversationId: conv.id, body: "Bom treino hoje!" });
    await reportChatConversation({ reporterId: student.id, conversationId: conv.id, reason: "Teste" });
    await updateConversationStatus({ actorUserId: student.id, conversationId: conv.id, action: "BLOCK" });
    // M-09: bloqueado não pode sobrescrever blockedById
    await assert.rejects(
      () => updateConversationStatus({ actorUserId: trainer.id, conversationId: conv.id, action: "BLOCK" }),
      (e: unknown) => e instanceof HttpError && e.code === "ALREADY_BLOCKED_BY_OTHER",
    );
    await assert.rejects(
      () => sendChatMessage({ senderUserId: trainer.id, conversationId: conv.id, body: "Bloqueada" }),
      (e: unknown) => e instanceof HttpError && e.code === "CONVERSATION_BLOCKED",
    );

    // Eventos esportivos sincronizam com Minha Rotina + bloqueio de desafio inseguro
    const today = new Date().toISOString().slice(0, 10);
    const ev = await createSportEvent(trainer.id, {
      title: `Aulão Teste ${tag}`,
      description: "Treino coletivo seguro",
      eventType: "GROUP_CLASS",
      eventDate: today,
      organizerName: `Coach ${tag}`,
      maxParticipants: 1,
    });
    createdEventIds.push(ev.id);

    await updateEventParticipation({
      eventId: ev.id,
      userId: student.id,
      studentId: student.studentProfile!.id,
      status: "CONFIRMED",
    });

    const routine = await getStudentRoutine(student.studentProfile!.id, today);
    assert.ok(routine.activities.some((a) => a.title === `Aulão Teste ${tag}`));

    // Capacidade atingida -> 409 EVENT_FULL
    await assert.rejects(
      () => updateEventParticipation({ eventId: ev.id, userId: admin.id, status: "CONFIRMED" }),
      (e: unknown) => e instanceof HttpError && e.code === "EVENT_FULL",
    );

    // Desafio inseguro bloqueado
    await assert.rejects(
      () =>
        createCollectiveChallenge(trainer.id, [student.studentProfile!.id], {
          code: `BAD-${tag}`,
          title: "Perder 10kg com jejum extremo",
          description: "Restrição alimentar total",
          period: "WEEKLY",
          metricType: "WORKOUTS",
          targetValue: 5,
          startDate: today,
          endDate: today,
        }),
      (e: unknown) => e instanceof HttpError && e.code === "UNSAFE_CHALLENGE_BLOCKED",
    );
  });
});
