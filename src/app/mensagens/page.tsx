"use client";

import React from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ChatInbox } from "@/components/chat/ChatInbox";

export default function MensagensProfissionalPage() {
  return (
    <div className="min-h-dvh bg-[#090909] px-4 py-8 text-[#F5F5F5] sm:px-6">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex items-center gap-3">
          <Link href="/personal" className="rounded-xl border border-white/10 bg-[#171717] p-2.5">
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold">Mensagens Privadas</h1>
            <p className="text-xs text-[#A1A1AA]">
              Comunicação exclusiva com alunos e pacientes vinculados (lojistas bloqueados)
            </p>
          </div>
        </div>
        <ChatInbox isStudent={false} />
      </div>
    </div>
  );
}
