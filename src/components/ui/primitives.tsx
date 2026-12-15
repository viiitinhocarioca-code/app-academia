"use client";

import React from "react";
import { Loader2 } from "lucide-react";

type ButtonVariant = "primary" | "secondary" | "outline" | "ghost" | "danger";
type ButtonSize = "md" | "lg";

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  fullWidth?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-[#CDFA48] text-[#090909] font-semibold hover:bg-[#d8ff66] active:bg-[#b7e235] border border-transparent",
  secondary:
    "bg-[#242424] text-[#F5F5F5] font-medium hover:bg-[#2c2c2c] active:bg-[#333333] border border-white/10",
  outline:
    "bg-transparent text-[#F5F5F5] font-medium hover:bg-white/5 active:bg-white/10 border border-white/15",
  ghost:
    "bg-transparent text-[#A1A1AA] font-medium hover:text-[#F5F5F5] hover:bg-white/5 active:bg-white/10 border border-transparent",
  danger:
    "bg-[rgba(248,113,113,0.14)] text-[#f87171] font-medium hover:bg-[rgba(248,113,113,0.22)] border border-[#f87171]/30",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  md: "min-h-[44px] px-4 text-sm rounded-[12px]",
  lg: "min-h-[50px] px-5 text-base rounded-[14px]",
};

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  fullWidth = false,
  disabled,
  className = "",
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 transition-colors duration-150 select-none cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${fullWidth ? "w-full" : ""} ${className}`}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
}

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  elevated?: boolean;
  interactive?: boolean;
  padding?: "sm" | "md" | "lg";
}

export function Card({
  elevated = false,
  interactive = false,
  padding = "md",
  className = "",
  children,
  ...props
}: CardProps) {
  const padMap = {
    sm: "p-3.5",
    md: "p-4 sm:p-5",
    lg: "p-5 sm:p-6",
  };
  return (
    <div
      className={`rounded-[18px] border border-white/[0.08] ${
        elevated ? "bg-[#242424]" : "bg-[#171717]"
      } ${
        interactive
          ? "transition-colors duration-150 hover:border-white/20 hover:bg-[#242424]"
          : ""
      } ${padMap[padding]} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

type BadgeTone = "neutral" | "accent" | "success" | "warning" | "danger";

const BADGE_CLASSES: Record<BadgeTone, string> = {
  neutral: "bg-[#242424] text-[#A1A1AA] border-white/10",
  accent: "bg-[#CDFA48]/15 text-[#CDFA48] border-[#CDFA48]/30",
  success: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
  warning: "bg-amber-400/15 text-amber-300 border-amber-400/30",
  danger: "bg-red-400/15 text-red-400 border-red-400/30",
};

export function Badge({
  tone = "neutral",
  children,
  className = "",
}: {
  tone?: BadgeTone;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${BADGE_CLASSES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export function Input({
  label,
  error,
  hint,
  id,
  className = "",
  ...props
}: InputProps) {
  const inputId = id ?? props.name;
  return (
    <div className="space-y-1.5">
      {label && (
        <label
          htmlFor={inputId}
          className="block text-sm font-medium text-[#F5F5F5]"
        >
          {label}
        </label>
      )}
      <input
        id={inputId}
        className={`w-full min-h-[48px] rounded-[12px] border bg-[#171717] px-3.5 text-base text-[#F5F5F5] placeholder:text-[#71717A] transition-colors focus:border-[#CDFA48] focus:outline-none ${
          error ? "border-red-400/70" : "border-white/10"
        } ${className}`}
        {...props}
      />
      {error ? (
        <p className="text-xs text-red-400">{error}</p>
      ) : hint ? (
        <p className="text-xs text-[#A1A1AA]">{hint}</p>
      ) : null}
    </div>
  );
}

export function ProgressBar({
  value,
  max = 100,
  label,
  className = "",
}: {
  value: number;
  max?: number;
  label?: string;
  className?: string;
}) {
  const pct = Math.min(100, Math.max(0, Math.round((value / max) * 100)));
  return (
    <div className={`space-y-1.5 ${className}`}>
      {label && (
        <div className="flex items-center justify-between text-xs text-[#A1A1AA]">
          <span>{label}</span>
          <span className="tabular-nums font-medium text-[#F5F5F5]">{pct}%</span>
        </div>
      )}
      <div className="h-2 w-full overflow-hidden rounded-full bg-[#242424]">
        <div
          className="h-full rounded-full bg-[#CDFA48] transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <Card className="flex flex-col items-center justify-center py-10 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#242424] text-[#CDFA48]">
        {icon}
      </div>
      <h3 className="text-base font-semibold text-[#F5F5F5]">{title}</h3>
      <p className="mt-1 max-w-xs text-sm text-[#A1A1AA]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </Card>
  );
}
