-- CreateEnum
CREATE TYPE "ProfessionalApprovalStatus" AS ENUM ('PENDING', 'APPROVED', 'SUSPENDED', 'INACTIVE');

-- CreateEnum
CREATE TYPE "FoodCategory" AS ENUM ('CEREAL', 'CARB', 'PROTEIN', 'FRUIT', 'VEGETABLE', 'LEGUME', 'DAIRY', 'FAT', 'BEVERAGE', 'INDUSTRIALIZED', 'PREPARATION', 'OTHER');

-- CreateEnum
CREATE TYPE "FoodPreparationState" AS ENUM ('RAW', 'COOKED', 'GRILLED', 'BAKED', 'BOILED', 'ROASTED', 'FRESH', 'PREPARED');

-- CreateEnum
CREATE TYPE "MealPrescriptionModality" AS ENUM ('FIXED', 'MULTIPLE_OPTIONS', 'FLEXIBLE_GROUPS');

-- CreateEnum
CREATE TYPE "MealPlanStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "MealSlotType" AS ENUM ('BREAKFAST', 'MORNING_SNACK', 'LUNCH', 'AFTERNOON_SNACK', 'PRE_WORKOUT', 'POST_WORKOUT', 'DINNER', 'SUPPER', 'CUSTOM');

-- CreateEnum
CREATE TYPE "NutritionAppointmentStatus" AS ENUM ('SCHEDULED', 'COMPLETED', 'NO_SHOW', 'CANCELLED', 'RESCHEDULED');

-- CreateEnum
CREATE TYPE "ProductCategory" AS ENUM ('SPORTS_APPAREL', 'GYM_ACCESSORIES', 'EQUIPMENT', 'RUNNING_GEAR', 'BOTTLES_SQUEEZES', 'SPORTS_NUTRITION', 'OTHER');

-- CreateEnum
CREATE TYPE "ProductModerationStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'PENDING_REVIEW', 'FLAGGED', 'REMOVED');

-- CreateEnum
CREATE TYPE "CampaignStatus" AS ENUM ('DRAFT', 'ACTIVE', 'EXPIRED', 'PAUSED');

-- CreateEnum
CREATE TYPE "ShoppingCategory" AS ENUM ('PRODUCE', 'PROTEINS', 'CEREALS', 'DAIRY', 'GROCERY', 'OTHER');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NotificationEventType" ADD VALUE 'MEAL_PLAN_PUBLISHED';
ALTER TYPE "NotificationEventType" ADD VALUE 'MEAL_PLAN_UPDATED';
ALTER TYPE "NotificationEventType" ADD VALUE 'MEAL_REMINDER';
ALTER TYPE "NotificationEventType" ADD VALUE 'NUTRITION_CONSULTATION_SCHEDULED';
ALTER TYPE "NotificationEventType" ADD VALUE 'NUTRITION_PLAN_EXPIRING';
ALTER TYPE "NotificationEventType" ADD VALUE 'COMMERCIAL_OFFER';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "UserRole" ADD VALUE 'NUTRITIONIST';
ALTER TYPE "UserRole" ADD VALUE 'MERCHANT';

-- AlterTable
ALTER TABLE "Exercise" ADD COLUMN     "mediaPriority" INTEGER NOT NULL DEFAULT 50;

-- AlterTable
ALTER TABLE "NotificationPreference" ADD COLUMN     "commercialCategories" "ProductCategory"[] DEFAULT ARRAY[]::"ProductCategory"[],
ADD COLUMN     "commercialMaxPerWeek" INTEGER NOT NULL DEFAULT 3,
ADD COLUMN     "commercialOffersEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "mealRemindersEnabled" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "TrainerProfile" ADD COLUMN     "approvalStatus" "ProfessionalApprovalStatus" NOT NULL DEFAULT 'APPROVED',
ADD COLUMN     "enabledModules" TEXT[] DEFAULT ARRAY['TRAINING']::TEXT[],
ADD COLUMN     "maxClients" INTEGER NOT NULL DEFAULT 30,
ADD COLUMN     "planTier" TEXT NOT NULL DEFAULT 'FREE';

-- CreateTable
CREATE TABLE "NutritionistProfile" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "crn" TEXT,
    "bio" TEXT,
    "clinicName" TEXT,
    "approvalStatus" "ProfessionalApprovalStatus" NOT NULL DEFAULT 'PENDING',
    "planTier" TEXT NOT NULL DEFAULT 'FREE',
    "maxPatients" INTEGER NOT NULL DEFAULT 30,
    "enabledModules" TEXT[] DEFAULT ARRAY['NUTRITION']::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NutritionistProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MerchantProfile" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "businessName" TEXT NOT NULL,
    "legalName" TEXT,
    "documentNumber" TEXT,
    "logoUrl" TEXT,
    "description" TEXT,
    "category" TEXT,
    "address" TEXT,
    "city" TEXT,
    "state" TEXT,
    "openingHours" TEXT,
    "whatsapp" TEXT,
    "websiteUrl" TEXT,
    "instagramUrl" TEXT,
    "approvalStatus" "ProfessionalApprovalStatus" NOT NULL DEFAULT 'PENDING',
    "planTier" TEXT NOT NULL DEFAULT 'FREE',
    "maxProducts" INTEGER NOT NULL DEFAULT 50,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MerchantProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NutritionistPatient" (
    "id" TEXT NOT NULL,
    "nutritionistId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "status" "LinkStatus" NOT NULL DEFAULT 'ACTIVE',
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NutritionistPatient_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProfessionalInvite" (
    "id" TEXT NOT NULL,
    "modality" "UserRole" NOT NULL,
    "trainerId" TEXT,
    "nutritionistId" TEXT,
    "email" TEXT,
    "inviteCode" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "acceptedAt" TIMESTAMP(3),
    "acceptedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProfessionalInvite_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NutritionistRetentionConfig" (
    "id" TEXT NOT NULL,
    "nutritionistId" TEXT NOT NULL,
    "daysWithoutAccessAlert" INTEGER NOT NULL DEFAULT 5,
    "daysWithoutMealLogAlert" INTEGER NOT NULL DEFAULT 4,
    "planExpiringDaysAhead" INTEGER NOT NULL DEFAULT 7,
    "assessmentOverdueDays" INTEGER NOT NULL DEFAULT 30,
    "ruleNoAccessEnabled" BOOLEAN NOT NULL DEFAULT true,
    "ruleNoMealLogEnabled" BOOLEAN NOT NULL DEFAULT true,
    "ruleMissedAppointmentEnabled" BOOLEAN NOT NULL DEFAULT true,
    "rulePlanExpiringEnabled" BOOLEAN NOT NULL DEFAULT true,
    "ruleAssessmentOverdueEnabled" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NutritionistRetentionConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NutritionistFollowUp" (
    "id" TEXT NOT NULL,
    "nutritionistId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "outcome" TEXT,
    "nextActionDate" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NutritionistFollowUp_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NutritionAnamnesis" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "nutritionistId" TEXT NOT NULL,
    "goals" TEXT,
    "eatingHabits" TEXT,
    "dailyRoutine" TEXT,
    "mealTimesJson" JSONB NOT NULL DEFAULT '[]',
    "foodPreferences" TEXT,
    "foodAversions" TEXT,
    "dietaryRestrictions" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "allergies" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "intolerances" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "clinicalNotes" TEXT,
    "medicationsSupplements" TEXT,
    "professionalNotes" TEXT,
    "customQuestionsJson" JSONB NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NutritionAnamnesis_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FoodItem" (
    "id" TEXT NOT NULL,
    "nutritionistId" TEXT,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "synonyms" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "category" "FoodCategory" NOT NULL,
    "shoppingCategory" "ShoppingCategory" NOT NULL DEFAULT 'OTHER',
    "preparationState" "FoodPreparationState" NOT NULL DEFAULT 'COOKED',
    "sourceName" TEXT NOT NULL,
    "sourceAttribution" TEXT,
    "referenceGrams" DOUBLE PRECISION NOT NULL DEFAULT 100,
    "energyKcal" DOUBLE PRECISION NOT NULL,
    "carbsGrams" DOUBLE PRECISION NOT NULL,
    "proteinGrams" DOUBLE PRECISION NOT NULL,
    "fatGrams" DOUBLE PRECISION NOT NULL,
    "fiberGrams" DOUBLE PRECISION,
    "sodiumMg" DOUBLE PRECISION,
    "householdMeasuresJson" JSONB NOT NULL DEFAULT '[]',
    "allergenTags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "intoleranceTags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "ingredientsList" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "purchaseConversionFactor" DOUBLE PRECISION,
    "imageUrl" TEXT,
    "notes" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FoodItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FoodFavorite" (
    "id" TEXT NOT NULL,
    "nutritionistId" TEXT NOT NULL,
    "foodItemId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FoodFavorite_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MealPlanTemplate" (
    "id" TEXT NOT NULL,
    "nutritionistId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "goal" TEXT,
    "notes" TEXT,
    "mealsJson" JSONB NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MealPlanTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MealPlan" (
    "id" TEXT NOT NULL,
    "nutritionistId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "goal" TEXT,
    "status" "MealPlanStatus" NOT NULL DEFAULT 'DRAFT',
    "version" INTEGER NOT NULL DEFAULT 1,
    "validFrom" TEXT,
    "validUntil" TEXT,
    "generalGuidelines" TEXT,
    "restrictionsJson" JSONB NOT NULL DEFAULT '[]',
    "targetsJson" JSONB NOT NULL DEFAULT '{}',
    "showCaloriesToStudent" BOOLEAN NOT NULL DEFAULT false,
    "showMacrosToStudent" BOOLEAN NOT NULL DEFAULT false,
    "safetyWarningsJson" JSONB NOT NULL DEFAULT '[]',
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MealPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MealPlanMeal" (
    "id" TEXT NOT NULL,
    "mealPlanId" TEXT NOT NULL,
    "slotType" "MealSlotType" NOT NULL,
    "title" TEXT NOT NULL,
    "scheduledTime" TEXT,
    "orderIndex" INTEGER NOT NULL DEFAULT 0,
    "modality" "MealPrescriptionModality" NOT NULL DEFAULT 'FIXED',
    "notes" TEXT,
    "configJson" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MealPlanMeal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MealLog" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "mealPlanId" TEXT,
    "mealPlanMealId" TEXT,
    "planVersion" INTEGER,
    "mealTitleSnapshot" TEXT NOT NULL,
    "localDate" TEXT NOT NULL,
    "loggedTime" TEXT,
    "selectedOption" TEXT,
    "itemsJson" JSONB NOT NULL DEFAULT '[]',
    "offPlanItemsJson" JSONB NOT NULL DEFAULT '[]',
    "isPartial" BOOLEAN NOT NULL DEFAULT false,
    "photoUrl" TEXT,
    "notes" TEXT,
    "clientMutationId" TEXT,
    "loggedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MealLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ShoppingList" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "startDate" TEXT NOT NULL,
    "endDate" TEXT NOT NULL,
    "itemsJson" JSONB NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ShoppingList_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NutritionAppointment" (
    "id" TEXT NOT NULL,
    "nutritionistId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "scheduledDate" TEXT NOT NULL,
    "scheduledTime" TEXT NOT NULL,
    "durationMin" INTEGER NOT NULL DEFAULT 45,
    "status" "NutritionAppointmentStatus" NOT NULL DEFAULT 'SCHEDULED',
    "title" TEXT NOT NULL DEFAULT 'Consulta Nutricional',
    "privateNotes" TEXT,
    "studentNotes" TEXT,
    "returnDate" TEXT,
    "routineItemId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NutritionAppointment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Product" (
    "id" TEXT NOT NULL,
    "merchantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "category" "ProductCategory" NOT NULL,
    "brand" TEXT,
    "imageUrls" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "originalPriceCents" INTEGER NOT NULL,
    "promoPriceCents" INTEGER,
    "isAvailable" BOOLEAN NOT NULL DEFAULT true,
    "offerValidUntil" TIMESTAMP(3),
    "purchaseUrl" TEXT NOT NULL,
    "supportUrl" TEXT,
    "additionalInfo" TEXT,
    "moderationStatus" "ProductModerationStatus" NOT NULL DEFAULT 'ACTIVE',
    "moderationReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Product_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductFavorite" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductFavorite_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductReport" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "reporterId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "details" TEXT,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "resolution" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProductReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MerchantCoupon" (
    "id" TEXT NOT NULL,
    "merchantId" TEXT NOT NULL,
    "campaignName" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "description" TEXT,
    "discountLabel" TEXT NOT NULL,
    "rules" TEXT,
    "productIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "targetUrl" TEXT,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MerchantCoupon_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CommercialCampaign" (
    "id" TEXT NOT NULL,
    "merchantId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "productId" TEXT,
    "couponId" TEXT,
    "imageUrl" TEXT,
    "targetCategories" "ProductCategory"[] DEFAULT ARRAY[]::"ProductCategory"[],
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "sendAt" TIMESTAMP(3),
    "status" "CampaignStatus" NOT NULL DEFAULT 'DRAFT',
    "sentCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CommercialCampaign_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CommercialMetricEvent" (
    "id" TEXT NOT NULL,
    "productId" TEXT,
    "merchantId" TEXT NOT NULL,
    "couponId" TEXT,
    "campaignId" TEXT,
    "eventType" TEXT NOT NULL,
    "actorHash" TEXT NOT NULL,
    "dedupeKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CommercialMetricEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "NutritionistProfile_userId_key" ON "NutritionistProfile"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "MerchantProfile_userId_key" ON "MerchantProfile"("userId");

-- CreateIndex
CREATE INDEX "MerchantProfile_approvalStatus_idx" ON "MerchantProfile"("approvalStatus");

-- CreateIndex
CREATE INDEX "MerchantProfile_city_state_idx" ON "MerchantProfile"("city", "state");

-- CreateIndex
CREATE INDEX "NutritionistPatient_nutritionistId_status_idx" ON "NutritionistPatient"("nutritionistId", "status");

-- CreateIndex
CREATE INDEX "NutritionistPatient_studentId_status_idx" ON "NutritionistPatient"("studentId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "NutritionistPatient_nutritionistId_studentId_key" ON "NutritionistPatient"("nutritionistId", "studentId");

-- CreateIndex
CREATE UNIQUE INDEX "ProfessionalInvite_inviteCode_key" ON "ProfessionalInvite"("inviteCode");

-- CreateIndex
CREATE UNIQUE INDEX "ProfessionalInvite_tokenHash_key" ON "ProfessionalInvite"("tokenHash");

-- CreateIndex
CREATE INDEX "ProfessionalInvite_modality_inviteCode_idx" ON "ProfessionalInvite"("modality", "inviteCode");

-- CreateIndex
CREATE INDEX "ProfessionalInvite_nutritionistId_idx" ON "ProfessionalInvite"("nutritionistId");

-- CreateIndex
CREATE UNIQUE INDEX "NutritionistRetentionConfig_nutritionistId_key" ON "NutritionistRetentionConfig"("nutritionistId");

-- CreateIndex
CREATE INDEX "NutritionistFollowUp_nutritionistId_studentId_createdAt_idx" ON "NutritionistFollowUp"("nutritionistId", "studentId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "NutritionAnamnesis_studentId_key" ON "NutritionAnamnesis"("studentId");

-- CreateIndex
CREATE INDEX "NutritionAnamnesis_nutritionistId_studentId_idx" ON "NutritionAnamnesis"("nutritionistId", "studentId");

-- CreateIndex
CREATE UNIQUE INDEX "FoodItem_slug_key" ON "FoodItem"("slug");

-- CreateIndex
CREATE INDEX "FoodItem_name_idx" ON "FoodItem"("name");

-- CreateIndex
CREATE INDEX "FoodItem_category_idx" ON "FoodItem"("category");

-- CreateIndex
CREATE INDEX "FoodItem_nutritionistId_idx" ON "FoodItem"("nutritionistId");

-- CreateIndex
CREATE UNIQUE INDEX "FoodFavorite_nutritionistId_foodItemId_key" ON "FoodFavorite"("nutritionistId", "foodItemId");

-- CreateIndex
CREATE INDEX "MealPlanTemplate_nutritionistId_idx" ON "MealPlanTemplate"("nutritionistId");

-- CreateIndex
CREATE INDEX "MealPlan_nutritionistId_studentId_status_idx" ON "MealPlan"("nutritionistId", "studentId", "status");

-- CreateIndex
CREATE INDEX "MealPlan_studentId_status_idx" ON "MealPlan"("studentId", "status");

-- CreateIndex
CREATE INDEX "MealPlanMeal_mealPlanId_orderIndex_idx" ON "MealPlanMeal"("mealPlanId", "orderIndex");

-- CreateIndex
CREATE UNIQUE INDEX "MealLog_clientMutationId_key" ON "MealLog"("clientMutationId");

-- CreateIndex
CREATE INDEX "MealLog_studentId_localDate_idx" ON "MealLog"("studentId", "localDate");

-- CreateIndex
CREATE INDEX "MealLog_mealPlanId_idx" ON "MealLog"("mealPlanId");

-- CreateIndex
CREATE INDEX "ShoppingList_studentId_createdAt_idx" ON "ShoppingList"("studentId", "createdAt");

-- CreateIndex
CREATE INDEX "NutritionAppointment_nutritionistId_scheduledDate_idx" ON "NutritionAppointment"("nutritionistId", "scheduledDate");

-- CreateIndex
CREATE INDEX "NutritionAppointment_studentId_scheduledDate_idx" ON "NutritionAppointment"("studentId", "scheduledDate");

-- CreateIndex
CREATE INDEX "Product_merchantId_moderationStatus_idx" ON "Product"("merchantId", "moderationStatus");

-- CreateIndex
CREATE INDEX "Product_category_moderationStatus_idx" ON "Product"("category", "moderationStatus");

-- CreateIndex
CREATE UNIQUE INDEX "ProductFavorite_userId_productId_key" ON "ProductFavorite"("userId", "productId");

-- CreateIndex
CREATE INDEX "ProductReport_status_createdAt_idx" ON "ProductReport"("status", "createdAt");

-- CreateIndex
CREATE INDEX "MerchantCoupon_merchantId_isActive_endsAt_idx" ON "MerchantCoupon"("merchantId", "isActive", "endsAt");

-- CreateIndex
CREATE UNIQUE INDEX "MerchantCoupon_merchantId_code_key" ON "MerchantCoupon"("merchantId", "code");

-- CreateIndex
CREATE INDEX "CommercialCampaign_merchantId_status_endsAt_idx" ON "CommercialCampaign"("merchantId", "status", "endsAt");

-- CreateIndex
CREATE UNIQUE INDEX "CommercialMetricEvent_dedupeKey_key" ON "CommercialMetricEvent"("dedupeKey");

-- CreateIndex
CREATE INDEX "CommercialMetricEvent_merchantId_eventType_createdAt_idx" ON "CommercialMetricEvent"("merchantId", "eventType", "createdAt");

-- CreateIndex
CREATE INDEX "CommercialMetricEvent_productId_eventType_idx" ON "CommercialMetricEvent"("productId", "eventType");

-- AddForeignKey
ALTER TABLE "NutritionistProfile" ADD CONSTRAINT "NutritionistProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MerchantProfile" ADD CONSTRAINT "MerchantProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NutritionistPatient" ADD CONSTRAINT "NutritionistPatient_nutritionistId_fkey" FOREIGN KEY ("nutritionistId") REFERENCES "NutritionistProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NutritionistPatient" ADD CONSTRAINT "NutritionistPatient_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProfessionalInvite" ADD CONSTRAINT "ProfessionalInvite_nutritionistId_fkey" FOREIGN KEY ("nutritionistId") REFERENCES "NutritionistProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NutritionistRetentionConfig" ADD CONSTRAINT "NutritionistRetentionConfig_nutritionistId_fkey" FOREIGN KEY ("nutritionistId") REFERENCES "NutritionistProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NutritionistFollowUp" ADD CONSTRAINT "NutritionistFollowUp_nutritionistId_fkey" FOREIGN KEY ("nutritionistId") REFERENCES "NutritionistProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NutritionistFollowUp" ADD CONSTRAINT "NutritionistFollowUp_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NutritionAnamnesis" ADD CONSTRAINT "NutritionAnamnesis_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NutritionAnamnesis" ADD CONSTRAINT "NutritionAnamnesis_nutritionistId_fkey" FOREIGN KEY ("nutritionistId") REFERENCES "NutritionistProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FoodItem" ADD CONSTRAINT "FoodItem_nutritionistId_fkey" FOREIGN KEY ("nutritionistId") REFERENCES "NutritionistProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FoodFavorite" ADD CONSTRAINT "FoodFavorite_nutritionistId_fkey" FOREIGN KEY ("nutritionistId") REFERENCES "NutritionistProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FoodFavorite" ADD CONSTRAINT "FoodFavorite_foodItemId_fkey" FOREIGN KEY ("foodItemId") REFERENCES "FoodItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MealPlanTemplate" ADD CONSTRAINT "MealPlanTemplate_nutritionistId_fkey" FOREIGN KEY ("nutritionistId") REFERENCES "NutritionistProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MealPlan" ADD CONSTRAINT "MealPlan_nutritionistId_fkey" FOREIGN KEY ("nutritionistId") REFERENCES "NutritionistProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MealPlan" ADD CONSTRAINT "MealPlan_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MealPlanMeal" ADD CONSTRAINT "MealPlanMeal_mealPlanId_fkey" FOREIGN KEY ("mealPlanId") REFERENCES "MealPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MealLog" ADD CONSTRAINT "MealLog_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MealLog" ADD CONSTRAINT "MealLog_mealPlanId_fkey" FOREIGN KEY ("mealPlanId") REFERENCES "MealPlan"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MealLog" ADD CONSTRAINT "MealLog_mealPlanMealId_fkey" FOREIGN KEY ("mealPlanMealId") REFERENCES "MealPlanMeal"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShoppingList" ADD CONSTRAINT "ShoppingList_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NutritionAppointment" ADD CONSTRAINT "NutritionAppointment_nutritionistId_fkey" FOREIGN KEY ("nutritionistId") REFERENCES "NutritionistProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NutritionAppointment" ADD CONSTRAINT "NutritionAppointment_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Product" ADD CONSTRAINT "Product_merchantId_fkey" FOREIGN KEY ("merchantId") REFERENCES "MerchantProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductFavorite" ADD CONSTRAINT "ProductFavorite_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductFavorite" ADD CONSTRAINT "ProductFavorite_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductReport" ADD CONSTRAINT "ProductReport_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductReport" ADD CONSTRAINT "ProductReport_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MerchantCoupon" ADD CONSTRAINT "MerchantCoupon_merchantId_fkey" FOREIGN KEY ("merchantId") REFERENCES "MerchantProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommercialCampaign" ADD CONSTRAINT "CommercialCampaign_merchantId_fkey" FOREIGN KEY ("merchantId") REFERENCES "MerchantProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommercialMetricEvent" ADD CONSTRAINT "CommercialMetricEvent_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE;
