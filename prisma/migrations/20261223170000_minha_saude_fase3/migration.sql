-- CreateTable
CREATE TABLE "HealthDocument" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "documentDate" TEXT,
    "storageKey" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "treatmentId" TEXT,
    "examId" TEXT,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HealthDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HealthDocumentAccessLog" (
    "id" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "actorUserId" TEXT,
    "action" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HealthDocumentAccessLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HealthExam" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "performedOn" TEXT NOT NULL,
    "laboratory" TEXT,
    "requestedBy" TEXT,
    "notes" TEXT,
    "documentId" TEXT,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HealthExam_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HealthExamResult" (
    "id" TEXT NOT NULL,
    "examId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "indicatorCode" TEXT NOT NULL,
    "customName" TEXT,
    "valueNumeric" DECIMAL(14,4),
    "valueText" TEXT,
    "unit" TEXT,
    "referenceText" TEXT,
    "source" TEXT NOT NULL DEFAULT 'MANUAL',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HealthExamResult_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HealthExpense" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "paidOn" TEXT NOT NULL,
    "paymentMethod" TEXT,
    "store" TEXT,
    "receiptDocumentId" TEXT,
    "notes" TEXT,
    "sourceType" TEXT NOT NULL DEFAULT 'MANUAL',
    "sourceId" TEXT,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HealthExpense_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HealthTravelPlan" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "startDate" TEXT NOT NULL,
    "endDate" TEXT NOT NULL,
    "destination" TEXT,
    "destinationTimezone" TEXT,
    "notes" TEXT,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HealthTravelPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HealthTravelChecklistItem" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "done" BOOLEAN NOT NULL DEFAULT false,
    "orderIndex" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "HealthTravelChecklistItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HealthReportQuestion" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "resolved" BOOLEAN NOT NULL DEFAULT false,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HealthReportQuestion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HealthReport" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "fromDate" TEXT NOT NULL,
    "toDate" TEXT NOT NULL,
    "categories" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "generatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HealthReport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "HealthDocument_storageKey_key" ON "HealthDocument"("storageKey");

-- CreateIndex
CREATE INDEX "HealthDocument_studentId_category_deletedAt_idx" ON "HealthDocument"("studentId", "category", "deletedAt");

-- CreateIndex
CREATE INDEX "HealthDocumentAccessLog_documentId_createdAt_idx" ON "HealthDocumentAccessLog"("documentId", "createdAt");

-- CreateIndex
CREATE INDEX "HealthDocumentAccessLog_studentId_createdAt_idx" ON "HealthDocumentAccessLog"("studentId", "createdAt");

-- CreateIndex
CREATE INDEX "HealthExam_studentId_performedOn_idx" ON "HealthExam"("studentId", "performedOn");

-- CreateIndex
CREATE INDEX "HealthExamResult_studentId_indicatorCode_idx" ON "HealthExamResult"("studentId", "indicatorCode");

-- CreateIndex
CREATE INDEX "HealthExpense_studentId_paidOn_idx" ON "HealthExpense"("studentId", "paidOn");

-- CreateIndex
CREATE UNIQUE INDEX "HealthExpense_sourceType_sourceId_key" ON "HealthExpense"("sourceType", "sourceId");

-- CreateIndex
CREATE INDEX "HealthTravelPlan_studentId_startDate_idx" ON "HealthTravelPlan"("studentId", "startDate");

-- CreateIndex
CREATE INDEX "HealthTravelChecklistItem_planId_orderIndex_idx" ON "HealthTravelChecklistItem"("planId", "orderIndex");

-- CreateIndex
CREATE INDEX "HealthReportQuestion_studentId_resolved_idx" ON "HealthReportQuestion"("studentId", "resolved");

-- CreateIndex
CREATE INDEX "HealthReport_studentId_generatedAt_idx" ON "HealthReport"("studentId", "generatedAt");

-- AddForeignKey
ALTER TABLE "HealthDocument" ADD CONSTRAINT "HealthDocument_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HealthDocumentAccessLog" ADD CONSTRAINT "HealthDocumentAccessLog_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "HealthDocument"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HealthExam" ADD CONSTRAINT "HealthExam_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HealthExamResult" ADD CONSTRAINT "HealthExamResult_examId_fkey" FOREIGN KEY ("examId") REFERENCES "HealthExam"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HealthExpense" ADD CONSTRAINT "HealthExpense_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HealthTravelPlan" ADD CONSTRAINT "HealthTravelPlan_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HealthTravelChecklistItem" ADD CONSTRAINT "HealthTravelChecklistItem_planId_fkey" FOREIGN KEY ("planId") REFERENCES "HealthTravelPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HealthReportQuestion" ADD CONSTRAINT "HealthReportQuestion_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HealthReport" ADD CONSTRAINT "HealthReport_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

