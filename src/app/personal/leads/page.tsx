"use client";

import React from "react";
import { TrainerShell } from "@/components/layout/TrainerShell";
import { LeadsAndProfileManager } from "@/components/marketplace/LeadsAndProfileManager";

export default function PersonalLeadsPage() {
  return (
    <TrainerShell
      title="Marketplace & Interessados"
      subtitle="Gerencie seu perfil público e acompanhe potenciais alunos"
    >
      <LeadsAndProfileManager modality="TRAINER" />
    </TrainerShell>
  );
}
