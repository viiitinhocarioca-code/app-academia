"use client";

import Image from "next/image";
import Link from "next/link";
import { Bell, UserCheck } from "lucide-react";

interface StudentHeaderProps {
  fullDisplayName: string;
  trainerName: string;
  unreadNotificationsCount?: number;
}

export function StudentHeader({
  fullDisplayName,
  trainerName,
  unreadNotificationsCount = 0,
}: StudentHeaderProps) {
  return (
    <header className="flex items-center justify-between gap-2 pt-1">
      <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
        <Link
          href="/app/perfil"
          aria-label="Abrir perfil do aluno"
          className="relative h-11 w-11 shrink-0 overflow-hidden rounded-full border-2 border-[#CBEA77]/80 bg-[#181A19] transition-transform hover:scale-105 active:scale-95 sm:h-12 sm:w-12"
        >
          <Image
            src="/mascots/avatar-male.jpg"
            alt={`Foto de perfil de ${fullDisplayName}`}
            width={48}
            height={48}
            className="h-full w-full object-cover"
            priority
          />
        </Link>
        <div className="min-w-0">
          <p className="truncate text-[11px] font-medium text-[#A1A1AA] sm:text-xs">
            Bom treino hoje,
          </p>
          <h1 className="truncate text-base font-bold leading-tight tracking-tight text-[#F5F5F5] sm:text-xl">
            {fullDisplayName}
          </h1>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        <div
          className="flex items-center gap-1.5 rounded-full border border-[#2D302D] bg-[#181A19] p-1.5 min-[360px]:pr-3 sm:gap-2 sm:pr-3.5"
          title={`Treinador: ${trainerName}`}
        >
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#CBEA77]/15 text-[#CBEA77]">
            <UserCheck className="h-3.5 w-3.5" />
          </div>
          <div className="hidden min-w-0 leading-tight min-[360px]:block">
            <p className="text-[10px] font-medium leading-none text-[#A1A1AA]">
              Treinador
            </p>
            <p className="mt-0.5 max-w-[108px] truncate text-[11px] font-semibold leading-none text-[#F5F5F5] min-[410px]:max-w-none sm:text-xs">
              {trainerName}
            </p>
          </div>
        </div>

        <Link
          href="/app/notificacoes"
          aria-label="Central de notificações"
          className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#2D302D] bg-[#181A19] text-[#CBEA77] transition-colors hover:border-[#CBEA77]/50 hover:bg-[#222422] sm:h-11 sm:w-11"
        >
          <Bell className="h-[18px] w-[18px]" />
          {unreadNotificationsCount > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#CBEA77] px-1 text-[10px] font-bold text-[#0D0F0F]">
              {unreadNotificationsCount}
            </span>
          )}
        </Link>
      </div>
    </header>
  );
}
