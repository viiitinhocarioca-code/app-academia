"use client";

import React from "react";
import Link from "next/link";
import { Bell, ChevronRight } from "lucide-react";
import type { RoutineActivityStatus } from "@/modules/routine/service";
import {
  RoutineResponsiveImage,
  type RoutineBackdropName,
} from "./RoutineResponsiveImage";

export function statusDotAndLabel(status: RoutineActivityStatus): {
  label: string;
  dotClass: string;
  textClass: string;
} {
  switch (status) {
    case "COMPLETED":
      return {
        label: "Concluída",
        dotClass: "bg-[#CBEA77]",
        textClass: "text-[#CBEA77]",
      };
    case "IN_PROGRESS":
      return {
        label: "Em andamento",
        dotClass: "bg-sky-400",
        textClass: "text-sky-300",
      };
    case "PARTIALLY_COMPLETED":
      return {
        label: "Parcial",
        dotClass: "bg-amber-400",
        textClass: "text-amber-300",
      };
    case "MISSED":
      return {
        label: "Não realizada",
        dotClass: "bg-rose-400",
        textClass: "text-rose-300",
      };
    case "RESCHEDULED":
      return {
        label: "Reagendada",
        dotClass: "bg-violet-400",
        textClass: "text-violet-300",
      };
    default:
      return {
        label: "Pendente",
        dotClass: "bg-[#A1A1AA]",
        textClass: "text-[#A1A1AA]",
      };
  }
}

interface RoutineActivityCardProps {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  status?: RoutineActivityStatus;
  timeLabel?: string | null;
  backdrop?: RoutineBackdropName | null;
  progressPercent?: number;
  progressLabel?: string;
  primaryAction?: {
    label: string;
    onClick?: () => void;
    href?: string;
    disabled?: boolean;
  };
  secondaryTopAction?: {
    label: string;
    onClick?: () => void;
    href?: string;
    disabled?: boolean;
  };
  cardHref?: string;
  onCardClick?: () => void;
  onBeforeNavigate?: () => void;
  onReminderClick?: () => void;
  reminderAriaLabel?: string;
  footerSlot?: React.ReactNode;
}

export function RoutineActivityCard({
  icon,
  title,
  subtitle,
  status,
  timeLabel,
  backdrop = null,
  progressPercent,
  progressLabel,
  primaryAction,
  secondaryTopAction,
  cardHref,
  onCardClick,
  onBeforeNavigate,
  onReminderClick,
  reminderAriaLabel = "Configurar lembrete",
  footerSlot,
}: RoutineActivityCardProps) {
  const st = status ? statusDotAndLabel(status) : null;

  const innerContent = (
    <div className="relative overflow-hidden rounded-[18px] border border-[#2D302D] bg-[#181A19] px-3.5 py-3.5 transition-colors hover:border-[#3c413c] sm:px-4">
      {backdrop && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden rounded-[17px]"
        >
          <div className="absolute inset-y-0 right-0 flex w-[62%] justify-end overflow-hidden sm:w-[58%]">
            <RoutineResponsiveImage
              kind="fundo"
              name={backdrop}
              sizes="(max-width: 520px) 62vw, 310px"
              className="h-full w-full object-cover object-right opacity-90"
            />
          </div>
          <div className="absolute inset-0 bg-gradient-to-r from-[#181A19] via-[#181A19]/92 via-46% to-transparent" />
        </div>
      )}

      <div className="relative z-10 flex items-start gap-3">
        <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#2D302D] bg-[#222422]/95">
          {icon}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-[15px] font-bold leading-tight text-[#F5F5F5]">
                {title}
              </p>
              {subtitle && (
                <p className="mt-0.5 text-xs leading-snug text-[#D4D4D8]/90">
                  {subtitle}
                </p>
              )}
              {(st || timeLabel) && (
                <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px]">
                  {st && (
                    <span className={`inline-flex items-center gap-1.5 font-medium ${st.textClass}`}>
                      <span className={`h-1.5 w-1.5 rounded-full ${st.dotClass}`} />
                      {st.label}
                    </span>
                  )}
                  {timeLabel && (
                    <span className="tabular-nums text-[#A1A1AA]">{timeLabel}</span>
                  )}
                </div>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {secondaryTopAction &&
                (secondaryTopAction.href ? (
                  <Link
                    href={secondaryTopAction.href}
                    onClick={(e) => {
                      e.stopPropagation();
                      onBeforeNavigate?.();
                    }}
                    className="inline-flex min-h-[30px] items-center rounded-full bg-[#CBEA77] px-2.5 text-[11px] font-bold text-[#0D0F0F] hover:bg-[#d6f189]"
                  >
                    {secondaryTopAction.label}
                  </Link>
                ) : (
                  <button
                    type="button"
                    disabled={secondaryTopAction.disabled}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      secondaryTopAction.onClick?.();
                    }}
                    className="inline-flex min-h-[30px] items-center rounded-full bg-[#CBEA77] px-2.5 text-[11px] font-bold text-[#0D0F0F] transition-colors hover:bg-[#d6f189] disabled:opacity-60"
                  >
                    {secondaryTopAction.label}
                  </button>
                ))}

              {onReminderClick && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onReminderClick();
                  }}
                  aria-label={reminderAriaLabel}
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-[#2D302D] bg-[#181A19]/90 text-[#A1A1AA] transition-colors hover:border-[#CBEA77]/50 hover:text-[#CBEA77]"
                >
                  <Bell className="h-3.5 w-3.5" />
                </button>
              )}

              {cardHref && !secondaryTopAction && !onReminderClick && (
                <ChevronRight className="mt-1 h-4 w-4 text-[#A1A1AA]" />
              )}
            </div>
          </div>

          {typeof progressPercent === "number" && (
            <div className="mt-2.5 flex items-center gap-2.5 max-w-[78%]">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#2A2D2A]">
                <div
                  className="h-full rounded-full bg-[#CBEA77] transition-all duration-300"
                  style={{ width: `${Math.min(100, Math.max(0, progressPercent))}%` }}
                />
              </div>
              {progressLabel && (
                <span className="shrink-0 text-[11px] font-semibold tabular-nums text-[#F5F5F5]">
                  {progressLabel}
                </span>
              )}
            </div>
          )}

          {primaryAction && (
            <div className="mt-2.5">
              {primaryAction.href && !cardHref ? (
                <Link
                  href={primaryAction.href}
                  onClick={() => onBeforeNavigate?.()}
                  className="inline-flex min-h-[34px] items-center justify-center rounded-full bg-[#CBEA77] px-4 text-xs font-bold text-[#0D0F0F] transition-colors hover:bg-[#d6f189]"
                >
                  {primaryAction.label}
                </Link>
              ) : primaryAction.href && cardHref ? (
                <span className="inline-flex min-h-[34px] items-center justify-center rounded-full bg-[#CBEA77] px-4 text-xs font-bold text-[#0D0F0F]">
                  {primaryAction.label}
                </span>
              ) : (
                <button
                  type="button"
                  disabled={primaryAction.disabled}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    primaryAction.onClick?.();
                  }}
                  className="inline-flex min-h-[34px] items-center justify-center rounded-full bg-[#CBEA77] px-4 text-xs font-bold text-[#0D0F0F] transition-colors hover:bg-[#d6f189] disabled:opacity-60"
                >
                  {primaryAction.label}
                </button>
              )}
            </div>
          )}

          {footerSlot}
        </div>
      </div>
    </div>
  );

  if (cardHref) {
    return (
      <Link
        href={cardHref}
        onClick={() => onBeforeNavigate?.()}
        className="block rounded-[18px] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#CBEA77]"
      >
        {innerContent}
      </Link>
    );
  }

  if (onCardClick) {
    return (
      <div
        role="button"
        tabIndex={0}
        onClick={onCardClick}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onCardClick();
          }
        }}
        className="cursor-pointer rounded-[18px] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#CBEA77]"
      >
        {innerContent}
      </div>
    );
  }

  return innerContent;
}
