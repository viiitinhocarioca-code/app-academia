CREATE TABLE "ClinicRecordConsent" (
    "organizationPatientId" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "recordId" TEXT NOT NULL,
    "confirmedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMP(3),
    CONSTRAINT "ClinicRecordConsent_pkey" PRIMARY KEY ("organizationPatientId", "source", "recordId"),
    CONSTRAINT "ClinicRecordConsent_organizationPatientId_fkey" FOREIGN KEY ("organizationPatientId")
        REFERENCES "OrganizationPatient"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
