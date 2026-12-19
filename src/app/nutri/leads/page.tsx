"use client";

import React from "react";
import { NutritionistShell } from "@/components/layout/NutritionistShell";
import { LeadsAndProfileManager } from "@/components/marketplace/LeadsAndProfileManager";

export default function NutriLeadsPage() {
  return (
    <NutritionistShell
      title="Marketplace & Interessados"
      subtitle="Gerencie seu perfil público e acompanhe potenciais pacientes"
    >
      <LeadsAndProfileManager modality="NUTRITIONIST" />
    </NutritionistShell>
  );
}
