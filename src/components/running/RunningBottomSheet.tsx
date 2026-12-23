"use client";

import React, { useEffect, useId } from "react";
import { X } from "lucide-react";

interface RunningBottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}

/**
 * Folha inferior (Mobile First) acessível para detalhes, configurações,
 * confirmação de encerramento, registro manual e painéis auxiliares.
 */
export function RunningBottomSheet({
  open,
  onClose,
  title,
  subtitle,
  children,
}: RunningBottomSheetProps) {
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="safe-bottom flex max-h-[88dvh] w-full max-w-[520px] flex-col rounded-t-[24px] border border-white/[0.08] bg-[#161C14] shadow-2xl sm:rounded-[24px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-white/15 sm:hidden" aria-hidden="true" />

        <div className="flex items-start justify-between gap-3 border-b border-white/[0.07] px-5 pb-3.5 pt-3.5">
          <div className="min-w-0">
            <h2
              id={titleId}
              className="text-[18px] font-bold leading-tight text-[#F4F5F1]"
            >
              {title}
            </h2>
            {subtitle && (
              <p className="mt-0.5 text-[12px] text-[#A6AFA8]">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar painel"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#20281D] text-[#F4F5F1] transition-colors hover:bg-[#2A3426]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  );
}
