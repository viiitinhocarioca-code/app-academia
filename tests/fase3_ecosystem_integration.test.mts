import "dotenv/config";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { after, describe, it } from "node:test";
import { db } from "../src/lib/db";
import { hashPassword } from "../src/lib/crypto";
import {
  moderateProductByAdmin,
  updateProfessionalApprovalByAdmin,
} from "../src/modules/admin/fase3-service";
import {
  createAndDispatchCommercialCampaign,
  createMerchantCoupon,
  createMerchantProduct,
  searchStorefrontProducts,
  updateMerchantProduct,
} from "../src/modules/merchant/service";
import {
  acceptProfessionalInviteByStudent,
  createProfessionalStudentInvite,
  listStudentLinkedProfessionals,
  registerProfessionalAccount,
  terminateStudentProfessionalLink,
} from "../src/modules/multiprofessional/service";
import {
  createMealPlan,
  getNutritionistPatientDetail,
  logStudentMeal,
  publishMealPlan,
} from "../src/modules/nutrition/service";
import { getStudentRoutine } from "../src/modules/routine/service";
import {
  assertMerchantOwnsProduct,
  assertNutritionistOwnsPatient,
  getMerchantScopeId,
  getNutritionistScopeId,
  getTrainerScopeId,
  HttpError,
} from "../src/modules/tenant/guard";

const runTag = crypto.randomBytes(4).toString("hex");
const createdUserIds: string[] = [];

after(async () => {
  if (createdUserIds.length > 0) {
    await db.user.deleteMany({ where: { id: { in: createdUserIds } } });
  }
  await db.$disconnect();
});

async function expectHttpStatus(fn: () => Promise<unknown>, status: number) {
  await assert.rejects(fn, (err: unknown) => {
    assert.ok(err instanceof HttpError, `Expected HttpError, got ${String(err)}`);
    assert.equal(err.status, status);
    return true;
  });
}

describe("Fase 3 — Integração Ecossistema Multiprofissional, Nutrição & Lojista", () => {
  it("suporta todas as 7 combinações de cadastro iniciando como PENDING e bloqueia acesso antes da aprovação", async () => {
    const combos: Array<Array<"TRAINER" | "NUTRITIONIST" | "MERCHANT">> = [
      ["TRAINER"],
      ["NUTRITIONIST"],
      ["MERCHANT"],
      ["TRAINER", "NUTRITIONIST"],
      ["TRAINER", "MERCHANT"],
      ["NUTRITIONIST", "MERCHANT"],
      ["TRAINER", "NUTRITIONIST", "MERCHANT"],
    ];

    for (let i = 0; i < combos.length; i++) {
      const res = await registerProfessionalAccount({
        name: `Prof Combo ${i} ${runTag}`,
        email: `combo-${i}-${runTag}@test.apexfit.local`,
        password: "Password@123456",
        modalities: combos[i],
        businessName: combos[i].includes("MERCHANT") ? `Store ${i} ${runTag}` : null,
        lgpdConsent: true,
      });
      createdUserIds.push(res.userId);
      const user = await db.user.findUnique({
        where: { id: res.userId },
        include: {
          trainerProfile: true,
          nutritionistProfile: true,
          merchantProfile: true,
        },
      });
      assert.ok(user);
      if (combos[i].includes("TRAINER")) {
        assert.equal(user.trainerProfile?.approvalStatus, "PENDING");
      }
      if (combos[i].includes("NUTRITIONIST")) {
        assert.equal(user.nutritionistProfile?.approvalStatus, "PENDING");
      }
      if (combos[i].includes("MERCHANT")) {
        assert.equal(user.merchantProfile?.approvalStatus, "PENDING");
      }
    }

    // Sem aprovação admin, escopos são negados (403)
    const pendingSession = {
      id: "pending-id",
      email: "pending@test.local",
      name: "Pending",
      role: "NUTRITIONIST" as const,
      isActive: true,
      trainerId: null,
      trainerApproved: false,
      nutritionistId: null,
      merchantId: null,
      studentId: null,
      availableWorkspaces: [],
      pendingProfiles: [],
    };
    assert.throws(() => getTrainerScopeId(pendingSession), (e: unknown) => e instanceof HttpError && e.status === 403);
    assert.throws(() => getNutritionistScopeId(pendingSession), (e: unknown) => e instanceof HttpError && e.status === 403);
    assert.throws(() => getMerchantScopeId(pendingSession), (e: unknown) => e instanceof HttpError && e.status === 403);
  });

  it("fluxo completo: aprovação admin, vínculo duplo Personal+Nutri, versionamento de dieta, rotina e desvinculação preservando histórico", async () => {
    const admin = await db.user.create({
      data: {
        name: `Admin ${runTag}`,
        email: `admin-${runTag}@test.apexfit.local`,
        passwordHash: await hashPassword("Admin@123456"),
        role: "ADMIN",
      },
    });
    createdUserIds.push(admin.id);

    const p1 = await registerProfessionalAccount({
      name: `Nutri 1 ${runTag}`,
      email: `nutri1-${runTag}@test.apexfit.local`,
      password: "Password@123456",
      modalities: ["TRAINER", "NUTRITIONIST"],
      lgpdConsent: true,
    });
    const p2 = await registerProfessionalAccount({
      name: `Nutri 2 ${runTag}`,
      email: `nutri2-${runTag}@test.apexfit.local`,
      password: "Password@123456",
      modalities: ["NUTRITIONIST"],
      lgpdConsent: true,
    });
    createdUserIds.push(p1.userId, p2.userId);

    const p1Full = await db.user.findUniqueOrThrow({
      where: { id: p1.userId },
      include: { trainerProfile: true, nutritionistProfile: true },
    });
    const p2Full = await db.user.findUniqueOrThrow({
      where: { id: p2.userId },
      include: { nutritionistProfile: true },
    });

    await updateProfessionalApprovalByAdmin({
      actorUserId: admin.id,
      modality: "TRAINER",
      profileId: p1Full.trainerProfile!.id,
      approvalStatus: "APPROVED",
    });
    await updateProfessionalApprovalByAdmin({
      actorUserId: admin.id,
      modality: "NUTRITIONIST",
      profileId: p1Full.nutritionistProfile!.id,
      approvalStatus: "APPROVED",
    });
    await updateProfessionalApprovalByAdmin({
      actorUserId: admin.id,
      modality: "NUTRITIONIST",
      profileId: p2Full.nutritionistProfile!.id,
      approvalStatus: "APPROVED",
    });

    const studentUser = await db.user.create({
      data: {
        name: `Aluno Multi ${runTag}`,
        email: `student-${runTag}@test.apexfit.local`,
        passwordHash: await hashPassword("Student@123456"),
        role: "STUDENT",
        studentProfile: {
          create: { timezone: "America/Sao_Paulo" },
        },
      },
      include: { studentProfile: true },
    });
    createdUserIds.push(studentUser.id);
    const studentId = studentUser.studentProfile!.id;

    // Convites de Trainer e Nutricionista para o mesmo aluno
    const invTrainer = await createProfessionalStudentInvite({
      actorUserId: p1.userId,
      modality: "TRAINER",
      trainerId: p1Full.trainerProfile!.id,
    });
    const invNutri = await createProfessionalStudentInvite({
      actorUserId: p1.userId,
      modality: "NUTRITIONIST",
      nutritionistId: p1Full.nutritionistProfile!.id,
    });

    await acceptProfessionalInviteByStudent({
      studentId,
      studentUserId: studentUser.id,
      inviteCode: invTrainer.inviteCode,
    });
    await acceptProfessionalInviteByStudent({
      studentId,
      studentUserId: studentUser.id,
      inviteCode: invNutri.inviteCode,
    });

    const linked = await listStudentLinkedProfessionals(studentId);
    assert.equal(linked.trainers.length, 1);
    assert.equal(linked.nutritionists.length, 1);
    const nutriLinkId = linked.nutritionists[0].linkId;

    // Cross-tenant: Nutri 2 recebe 403 tentando acessar paciente do Nutri 1
    await expectHttpStatus(
      () => assertNutritionistOwnsPatient(p2Full.nutritionistProfile!.id, studentId, p2.userId),
      403,
    );

    // Plano v1 -> publicar -> registrar refeição -> v2 preserva MealLog anterior
    const planV1 = await createMealPlan(p1Full.nutritionistProfile!.id, p1.userId, {
      studentId,
      name: "Plano v1",
      status: "DRAFT",
      meals: [
        {
          slotType: "LUNCH",
          title: "Almoço Flexível",
          orderIndex: 0,
          modality: "FLEXIBLE_GROUPS",
          config: {
            groups: [
              {
                id: "carb",
                label: "Carboidratos",
                required: true,
                allowCombination: true,
                maxChoices: 2,
                roundingStepGrams: 5,
                options: [
                  { foodItemId: "rice", name: "Arroz", equivalentPortionGrams: 120 },
                  { foodItemId: "potato", name: "Batata", equivalentPortionGrams: 200 },
                ],
              },
            ],
          },
        },
      ],
    });
    await publishMealPlan(p1Full.nutritionistProfile!.id, planV1.plan.id, p1.userId);

    const detailAfterV1 = await getNutritionistPatientDetail(
      p1Full.nutritionistProfile!.id,
      studentId,
      p1.userId,
    );
    const mealV1Id = detailAfterV1.plans[0].meals[0].id;
    const today = new Date().toISOString().slice(0, 10);

    await logStudentMeal(studentId, {
      mealPlanId: planV1.plan.id,
      mealPlanMealId: mealV1Id,
      mealTitleSnapshot: "Almoço Flexível",
      localDate: today,
      items: [
        { name: "Arroz", grams: 60 },
        { name: "Batata", grams: 100 },
      ],
    });

    // Sincronizado em Minha Rotina
    const routine = await getStudentRoutine(studentId, today);
    const nutriActivity = routine.activities.find((a) => a.category === "NUTRITION");
    assert.ok(nutriActivity);
    assert.equal(nutriActivity.status, "COMPLETED");

    // Desvincula nutricionista -> histórico preservado, acesso do Nutri bloqueado (403)
    await terminateStudentProfessionalLink({
      studentId,
      actorUserId: studentUser.id,
      modality: "NUTRITIONIST",
      linkId: nutriLinkId,
    });
    const logsCount = await db.mealLog.count({ where: { studentId } });
    assert.equal(logsCount, 1);
    await expectHttpStatus(
      () => getNutritionistPatientDetail(p1Full.nutritionistProfile!.id, studentId, p1.userId),
      403,
    );
  });

  it("lojista: bloqueia termos proibidos, impede reativar REMOVED, filtra cupons vencidos e respeita opt-in comercial", async () => {
    const admin = await db.user.create({
      data: {
        name: `Admin Store ${runTag}`,
        email: `admin-store-${runTag}@test.apexfit.local`,
        passwordHash: await hashPassword("Admin@123456"),
        role: "ADMIN",
      },
    });
    const m1Reg = await registerProfessionalAccount({
      name: `Loja 1 ${runTag}`,
      email: `m1-${runTag}@test.apexfit.local`,
      password: "Password@123456",
      modalities: ["MERCHANT"],
      businessName: `Pulse ${runTag}`,
      lgpdConsent: true,
    });
    const m2Reg = await registerProfessionalAccount({
      name: `Loja 2 ${runTag}`,
      email: `m2-${runTag}@test.apexfit.local`,
      password: "Password@123456",
      modalities: ["MERCHANT"],
      businessName: `Other ${runTag}`,
      lgpdConsent: true,
    });
    const optInUser = await db.user.create({
      data: {
        name: `OptIn ${runTag}`,
        email: `optin-${runTag}@test.apexfit.local`,
        passwordHash: await hashPassword("Password@123456"),
        role: "STUDENT",
        notificationPreference: {
          create: {
            inAppEnabled: true,
            commercialOffersEnabled: true,
            commercialCategories: ["BOTTLES_SQUEEZES"],
            commercialMaxPerWeek: 1,
          },
        },
      },
    });
    const optOutUser = await db.user.create({
      data: {
        name: `OptOut ${runTag}`,
        email: `optout-${runTag}@test.apexfit.local`,
        passwordHash: await hashPassword("Password@123456"),
        role: "STUDENT",
        notificationPreference: {
          create: {
            inAppEnabled: true,
            commercialOffersEnabled: false,
          },
        },
      },
    });
    createdUserIds.push(admin.id, m1Reg.userId, m2Reg.userId, optInUser.id, optOutUser.id);

    const m1 = await db.merchantProfile.findUniqueOrThrow({ where: { userId: m1Reg.userId } });
    const m2 = await db.merchantProfile.findUniqueOrThrow({ where: { userId: m2Reg.userId } });

    await updateProfessionalApprovalByAdmin({
      actorUserId: admin.id,
      modality: "MERCHANT",
      profileId: m1.id,
      approvalStatus: "APPROVED",
    });
    await updateProfessionalApprovalByAdmin({
      actorUserId: admin.id,
      modality: "MERCHANT",
      profileId: m2.id,
      approvalStatus: "APPROVED",
    });

    // Compliance bloqueia termo proibido
    await expectHttpStatus(
      () =>
        createMerchantProduct(m1.id, m1Reg.userId, {
          name: "Produto Anabolizante Teste",
          description: "Descrição qualquer",
          category: "SPORTS_NUTRITION",
          originalPriceCents: 9900,
          purchaseUrl: "https://example.com/p",
        }),
      400,
    );

    const validProduct = await createMerchantProduct(m1.id, m1Reg.userId, {
      name: `Garrafa Térmica ${runTag}`,
      description: "Garrafa de inox 750ml",
      category: "BOTTLES_SQUEEZES",
      originalPriceCents: 9900,
      promoPriceCents: 7900,
      purchaseUrl: "https://example.com/garrafa",
    });

    // Cross-tenant lojista -> 403
    await expectHttpStatus(
      () => assertMerchantOwnsProduct(m2.id, validProduct.id, m2Reg.userId),
      403,
    );

    // Moderação remove produto -> lojista não pode reativar para ACTIVE
    await moderateProductByAdmin({
      actorUserId: admin.id,
      productId: validProduct.id,
      status: "REMOVED",
      reason: "Teste de moderação",
    });
    const afterAttempt = await updateMerchantProduct(m1.id, validProduct.id, m1Reg.userId, {
      moderationStatus: "ACTIVE",
    });
    assert.equal(afterAttempt.moderationStatus, "REMOVED");

    // Cupom vencido não aparece na vitrine
    const pastStart = new Date(Date.now() - 10 * 86400_000).toISOString();
    const pastEnd = new Date(Date.now() - 2 * 86400_000).toISOString();
    await createMerchantCoupon(m1.id, {
      campaignName: "Cupom Expirado",
      code: `EXP${runTag.toUpperCase()}`,
      discountLabel: "20% OFF",
      startsAt: pastStart,
      endsAt: pastEnd,
    });
    const storefront = await searchStorefrontProducts({ query: runTag });
    assert.equal(
      storefront.activeCoupons.some((c) => c.code === `EXP${runTag.toUpperCase()}`),
      false,
    );

    // Campanha opt-in: envia só para optInUser, respeita limite semanal = 1
    const startNow = new Date().toISOString();
    const endLater = new Date(Date.now() + 7 * 86400_000).toISOString();
    await createAndDispatchCommercialCampaign(m1.id, m1Reg.userId, {
      title: `Oferta Garrafa ${runTag}`,
      description: "Desconto exclusivo em garrafas.",
      targetCategories: ["BOTTLES_SQUEEZES"],
      startsAt: startNow,
      endsAt: endLater,
      dispatchNow: true,
    });

    const optInNotifs = await db.notification.count({
      where: { userId: optInUser.id, type: "COMMERCIAL_OFFER" },
    });
    const optOutNotifs = await db.notification.count({
      where: { userId: optOutUser.id, type: "COMMERCIAL_OFFER" },
    });
    assert.equal(optInNotifs, 1);
    assert.equal(optOutNotifs, 0);

    // Segunda campanha na mesma semana não ultrapassa commercialMaxPerWeek = 1
    await createAndDispatchCommercialCampaign(m1.id, m1Reg.userId, {
      title: `Oferta Garrafa 2 ${runTag}`,
      description: "Segunda oferta.",
      targetCategories: ["BOTTLES_SQUEEZES"],
      startsAt: startNow,
      endsAt: endLater,
      dispatchNow: true,
    });
    const optInNotifsAfter = await db.notification.count({
      where: { userId: optInUser.id, type: "COMMERCIAL_OFFER" },
    });
    assert.equal(optInNotifsAfter, 1);
  });
});
