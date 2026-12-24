import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { recordAuditLog } from "@/lib/audit";
import { getRequestMeta } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  assertRole,
  getStudentScopeId,
  requireAuth,
} from "@/modules/tenant/guard";
import { buildActivitiesExport } from "@/modules/activities/service";

export async function GET() {
  try {
    const user = await requireAuth();
    assertRole(user, ["STUDENT"]);
    const studentId = getStudentScopeId(user);
    const { ipAddress } = await getRequestMeta();

    const [
      userRow,
      studentProfile,
      workoutPlans,
      workoutSessions,
      runningSessions,
      hydrationLogs,
      anamnesis,
      assessments,
      photos,
      nutritionAnamnesis,
      mealPlans,
      mealLogs,
      shoppingLists,
      nutritionAppointments,
      nutritionistPatients,
      productFavorites,
      notificationPreference,
    ] = await Promise.all([
      db.user.findUnique({
        where: { id: user.id },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          lgpdConsentAt: true,
          lastAccessAt: true,
          createdAt: true,
        },
      }),
      db.studentProfile.findUnique({
        where: { id: studentId },
        select: {
          id: true,
          goal: true,
          heightCm: true,
          weightKg: true,
          timezone: true,
          createdAt: true,
        },
      }),
      db.workoutPlan.findMany({
        where: { studentId, status: "PUBLISHED" },
        select: {
          id: true,
          name: true,
          goal: true,
          version: true,
          status: true,
          publishedAt: true,
        },
      }),
      db.workoutSession.findMany({
        where: { studentId },
        orderBy: { startedAt: "desc" },
        include: {
          exercises: {
            include: { sets: true },
          },
          feedback: true,
        },
      }),
      db.runningSession.findMany({
        where: { studentId },
        orderBy: { startedAt: "desc" },
      }),
      db.hydrationLog.findMany({
        where: { studentId, deletedAt: null },
        orderBy: { loggedAt: "desc" },
      }),
      db.studentAnamnesis.findUnique({
        where: { studentId },
      }),
      db.physicalAssessment.findMany({
        where: { studentId, status: { in: ["PUBLISHED", "SUPERSEDED"] } },
        orderBy: { assessmentDate: "desc" },
      }),
      db.progressPhoto.findMany({
        where: { studentId, deletedAt: null },
        select: {
          id: true,
          pose: true,
          takenDate: true,
          mimeType: true,
          sizeBytes: true,
          shareWithTrainer: true,
          notes: true,
          createdAt: true,
        },
      }),
      db.nutritionAnamnesis.findUnique({ where: { studentId } }),
      db.mealPlan.findMany({
        where: { studentId, status: { in: ["PUBLISHED", "ARCHIVED"] } },
        select: {
          id: true,
          name: true,
          goal: true,
          version: true,
          status: true,
          publishedAt: true,
          validFrom: true,
          validUntil: true,
        },
      }),
      db.mealLog.findMany({
        where: { studentId },
        orderBy: { loggedAt: "desc" },
      }),
      db.shoppingList.findMany({
        where: { studentId },
        orderBy: { updatedAt: "desc" },
      }),
      db.nutritionAppointment.findMany({
        where: { studentId },
        orderBy: { scheduledDate: "desc" },
        select: {
          id: true,
          title: true,
          scheduledDate: true,
          scheduledTime: true,
          status: true,
          studentNotes: true,
        },
      }),
      db.nutritionistPatient.findMany({
        where: { studentId },
        select: {
          id: true,
          status: true,
          createdAt: true,
          endedAt: true,
          nutritionist: { select: { clinicName: true, user: { select: { name: true } } } },
        },
      }),
      db.productFavorite.findMany({
        where: { userId: user.id },
        select: { productId: true, createdAt: true },
      }),
      db.notificationPreference.findUnique({
        where: { userId: user.id },
        select: {
          inAppEnabled: true,
          pushEnabled: true,
          hydrationReminderEnabled: true,
          mealRemindersEnabled: true,
          commercialOffersEnabled: true,
          commercialCategories: true,
          commercialMaxPerWeek: true,
          quietHoursEnabled: true,
          quietStartTime: true,
          quietEndTime: true,
        },
      }),
    ]);

    const [enrollment, wellness, weeklyCheckIns, treatments, applications, chairTests] =
      await Promise.all([
        db.strengthCareEnrollment.findUnique({ where: { studentId } }),
        db.dailyWellness.findMany({ where: { studentId }, orderBy: { localDate: "desc" } }),
        db.weeklyStrengthCheckIn.findMany({ where: { studentId }, orderBy: { weekStart: "desc" } }),
        db.medicationTreatment.findMany({ where: { studentId }, orderBy: { createdAt: "desc" } }),
        db.medicationApplication.findMany({ where: { studentId }, orderBy: { localDate: "desc" } }),
        db.chairStandTest.findMany({ where: { studentId }, orderBy: { localDate: "desc" } }),
      ]);
    const strengthCare = {
      enrollment,
      wellness,
      weeklyCheckIns,
      treatments,
      applications,
      chairTests,
    };

    // Minha Saúde: dados do titular (arquivos do cofre vão como metadados; o conteúdo fica no cofre).
    const byStudent = { where: { studentId } };
    const [
      healthProfile,
      prescriptionVersions,
      inventoryLots,
      inventoryMovements,
      healthCheckIns,
      healthSymptoms,
      healthAppointments,
      healthMealDifficulties,
      healthDocuments,
      healthExams,
      healthExpenses,
      healthTravelPlans,
      healthQuestions,
      healthReports,
      healthConsentEvents,
      healthNotificationPreference,
    ] = await Promise.all([
      db.healthProfile.findUnique(byStudent),
      db.healthPrescriptionVersion.findMany(byStudent),
      db.healthInventoryLot.findMany(byStudent),
      db.healthInventoryMovement.findMany(byStudent),
      db.healthDailyCheckIn.findMany(byStudent),
      db.healthSymptomRecord.findMany(byStudent),
      db.healthAppointment.findMany(byStudent),
      db.healthMealDifficulty.findMany(byStudent),
      db.healthDocument.findMany({
        where: { studentId },
        select: { id: true, category: true, title: true, description: true, documentDate: true, mimeType: true, sizeBytes: true, sha256: true, createdAt: true, deletedAt: true },
      }),
      db.healthExam.findMany({ where: { studentId }, include: { results: true } }),
      db.healthExpense.findMany(byStudent),
      db.healthTravelPlan.findMany({ where: { studentId }, include: { items: true } }),
      db.healthReportQuestion.findMany(byStudent),
      db.healthReport.findMany(byStudent),
      db.healthConsentEvent.findMany(byStudent),
      db.healthNotificationPreference.findUnique(byStudent),
    ]);
    const minhaSaude = {
      profile: healthProfile,
      prescriptionVersions,
      inventoryLots,
      inventoryMovements,
      checkIns: healthCheckIns,
      symptoms: healthSymptoms,
      appointments: healthAppointments,
      mealDifficulties: healthMealDifficulties,
      documentsMetadata: healthDocuments,
      exams: healthExams,
      expenses: healthExpenses,
      travelPlans: healthTravelPlans,
      questions: healthQuestions,
      reports: healthReports,
      consentEvents: healthConsentEvents,
      notificationPreference: healthNotificationPreference,
    };

    await recordAuditLog({
      actorUserId: user.id,
      action: "LGPD_DATA_EXPORTED",
      entityType: "StudentProfile",
      entityId: studentId,
      metadata: {
        sessionsCount: workoutSessions.length,
        runningSessionsCount: runningSessions.length,
        assessmentsCount: assessments.length,
      },
      ipAddress,
    });

    const payload = {
      exportedAt: new Date().toISOString(),
      lgpdNotice:
        "Exportação completa dos dados pessoais armazenados para o titular da conta no aplicativo ApexFit.",
      account: userRow,
      profile: studentProfile,
      anamnesis,
      physicalAssessments: assessments,
      progressPhotosMetadata: photos,
      workoutPlans,
      workoutSessions,
      runningSessions,
      hydrationLogs,
      nutritionAnamnesis,
      mealPlans,
      mealLogs,
      shoppingLists,
      nutritionAppointments,
      nutritionistLinks: nutritionistPatients,
      productFavorites,
      notificationPreference,
      strengthCare,
      minhaSaude,
      atividades: await buildActivitiesExport(studentId),
    };

    return new NextResponse(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": 'attachment; filename="apexfit-lgpd-export.json"',
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
