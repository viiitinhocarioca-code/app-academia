"use client";

import React from "react";
import { DEMO_MODE } from "@/lib/demo";
import { StudentBottomNav } from "@/components/layout/StudentBottomNav";
import { WhatsAppFloatingButton } from "@/components/whatsapp/WhatsAppFloatingButton";

export function StudentShell({
  children,
  hideBottomNav = false,
  header,
  containerClassName = "max-w-[520px]",
  surfaceClassName = "bg-[#0D0F0F]",
}: {
  children: React.ReactNode;
  hideBottomNav?: boolean;
  header?: React.ReactNode;
  containerClassName?: string;
  surfaceClassName?: string;
}) {
  return (
    <div className={`min-h-dvh ${surfaceClassName} text-[#F5F5F5]`}>
      <div
        className={`mx-auto flex min-h-dvh w-full ${containerClassName} flex-col border-x border-[#2D302D]/40 ${surfaceClassName}`}
      >
        {header && (
          <header
            className={`safe-top sticky top-0 z-30 border-b border-white/[0.06] ${surfaceClassName}/95 px-4 pb-3 pt-3 backdrop-blur-md`}
          >
            {header}
          </header>
        )}

        <main
          className={`flex-1 px-4 pt-4 ${
            hideBottomNav ? "pb-8" : "pb-44"
          }`}
        >
          {children}
        </main>

        {!hideBottomNav && !DEMO_MODE && <WhatsAppFloatingButton />}
        {!hideBottomNav && <StudentBottomNav />}
      </div>
    </div>
  );
}
