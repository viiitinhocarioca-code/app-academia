"use client";

import React from "react";
import { ChatInbox } from "@/components/chat/ChatInbox";
import { StudentShell } from "@/components/layout/StudentShell";

export default function StudentMessagesPage() {
  return (
    <StudentShell
      header={
        <div>
          <h1 className="text-lg font-bold text-[#F5F5F5]">Mensagens</h1>
          <p className="text-xs text-[#A1A1AA]">
            Converse com seu personal trainer ou nutricionista vinculado
          </p>
        </div>
      }
    >
      <ChatInbox isStudent={true} />
    </StudentShell>
  );
}
