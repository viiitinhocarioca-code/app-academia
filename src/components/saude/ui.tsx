"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes,
} from "react";
import { ArrowLeft, Bell, CalendarDays, ChevronRight, Home, Route, TrendingUp, User } from "lucide-react";
import { StudentShell } from "@/components/layout/StudentShell";

/** Cliente fino da API do Minha Saúde. Erros viram mensagens legíveis em português. */
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
  ) {
    super(message);
  }
}

export async function api<T>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {};
  let res: Response;
  try {
    res = await fetch(`/api/student/saude/${path}`, {
      cache: "no-store",
      ...rest,
      headers: { ...(json !== undefined ? { "Content-Type": "application/json" } : {}), ...rest.headers },
      body: json !== undefined ? JSON.stringify(json) : rest.body,
    });
  } catch {
    throw new ApiError("Sem conexão. Verifique sua internet e tente novamente.", 0, "OFFLINE");
  }
  const body = (await res.json().catch(() => ({}))) as {
    error?: string;
    code?: string;
    issues?: Array<{ path: string; message: string }>;
  };
  if (!res.ok) {
    const detail = body.issues?.[0]?.message;
    throw new ApiError(detail ?? body.error ?? "Não foi possível concluir a ação.", res.status, body.code);
  }
  return body as T;
}

export function useResource<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(path !== null);
  const seq = useRef(0);

  const load = useCallback(async () => {
    if (path === null) return;
    const mine = ++seq.current;
    setLoading(true);
    setError(null);
    try {
      const result = await api<T>(path);
      if (mine === seq.current) setData(result);
    } catch (e) {
      if (mine === seq.current) setError(e instanceof ApiError ? e : new ApiError("Erro inesperado.", 0));
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  }, [path]);

  useEffect(() => {
    const id = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(id);
  }, [load]);

  return { data, error, loading, reload: load, setData };
}

// ─── Layout ──────────────────────────────────────────────────────

const NAV = [
  { key: "inicio", href: "/app/saude", label: "Início", icon: Home },
  { key: "evolucao", href: "/app/saude/evolucao", label: "Evolução", icon: TrendingUp },
  { key: "calendario", href: "/app/saude/calendario", label: "Calendário", icon: CalendarDays },
  { key: "jornada", href: "/app/saude/jornada", label: "Jornada", icon: Route },
  { key: "perfil", href: "/app/saude/perfil", label: "Perfil", icon: User },
] as const;

export type SaudeTab = (typeof NAV)[number]["key"];

export function SaudeNav({ active }: { active?: SaudeTab }) {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Navegação do Minha Saúde"
      className="fixed inset-x-0 bottom-0 z-40 mx-auto w-full max-w-[540px] px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:max-w-[700px]"
    >
      <ul className="flex items-stretch justify-between rounded-[22px] border border-[#2C322E] bg-[#171A18]/95 px-1.5 py-1.5 backdrop-blur-md">
        {NAV.map((item) => {
          const Icon = item.icon;
          const isActive = active ? active === item.key : pathname === item.href;
          return (
            <li key={item.key} className="min-w-0 flex-1">
              <Link
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={`flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-2xl px-1 text-[11px] font-medium transition-colors ${
                  isActive ? "text-[#CDEF7F]" : "text-[#A7ADA7] hover:text-[#F3F5F1]"
                }`}
              >
                <Icon className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
                <span className="max-w-full overflow-hidden text-ellipsis whitespace-nowrap">{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function SaudeShell({
  title,
  subtitle,
  back = "/app/saude",
  backLabel = "Voltar",
  active,
  hideNav = false,
  bell = true,
  children,
}: {
  title: string;
  subtitle?: string;
  back?: string | null;
  backLabel?: string;
  active?: SaudeTab;
  hideNav?: boolean;
  bell?: boolean;
  children: ReactNode;
}) {
  return (
    <StudentShell
      hideBottomNav
      surfaceClassName="bg-[#101211]"
      containerClassName="max-w-[540px] md:max-w-[700px]"
      header={
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            {back && (
              <Link
                href={back}
                aria-label={backLabel}
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#2C322E] bg-[#191D1B] text-[#F3F5F1]"
              >
                <ArrowLeft className="h-5 w-5" aria-hidden="true" />
              </Link>
            )}
            <div className="min-w-0">
              <h1 className="text-[22px] font-bold leading-tight text-[#F3F5F1]">{title}</h1>
              {subtitle && <p className="text-[13px] leading-snug text-[#A7ADA7]">{subtitle}</p>}
            </div>
          </div>
          {bell && (
            <Link
              href="/app/saude/perfil#lembretes"
              aria-label="Lembretes e notificações"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#2C322E] bg-[#191D1B] text-[#CDEF7F]"
            >
              <Bell className="h-5 w-5" aria-hidden="true" />
            </Link>
          )}
        </div>
      }
    >
      <div className={hideNav ? "space-y-4" : "space-y-4 pb-24"}>{children}</div>
      {!hideNav && <SaudeNav active={active} />}
    </StudentShell>
  );
}

// ─── Blocos ──────────────────────────────────────────────────────

export function Card({
  children,
  className = "",
  as: Tag = "section",
  ...rest
}: {
  children: ReactNode;
  className?: string;
  as?: "section" | "div" | "li";
  "aria-label"?: string;
  "aria-labelledby"?: string;
}) {
  return (
    <Tag className={`rounded-2xl border border-[#2C322E] bg-[#191D1B] p-4 ${className}`} {...rest}>
      {children}
    </Tag>
  );
}

export function SectionTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <h2 className="min-w-0 text-[20px] font-bold text-[#F3F5F1]">{children}</h2>
      {aside && <span className="shrink-0 whitespace-nowrap">{aside}</span>}
    </div>
  );
}

export function LinkCard({
  href,
  icon,
  title,
  subtitle,
  className = "",
}: {
  href: string;
  icon: ReactNode;
  title: string;
  subtitle?: string;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={`flex min-h-[64px] items-center gap-2 rounded-2xl border border-[#2C322E] bg-[#191D1B] p-3 transition-colors hover:border-[#495249] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#CDEF7F] ${className}`}
    >
      <span className="shrink-0 text-[#CDEF7F]" aria-hidden="true">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[14px] font-semibold leading-snug text-[#F3F5F1] [overflow-wrap:normal] min-[400px]:text-[15px]">{title}</span>
        {subtitle && <span className="mt-0.5 block break-words text-[13px] text-[#A7ADA7]">{subtitle}</span>}
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-[#A7ADA7]" aria-hidden="true" />
    </Link>
  );
}

export function PrimaryButton({
  children,
  loading,
  className = "",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { loading?: boolean }) {
  return (
    <button
      type="button"
      {...rest}
      disabled={rest.disabled || loading}
      className={`flex min-h-[52px] w-full items-center justify-center rounded-full bg-[#CDEF7F] px-5 text-[17px] font-bold text-[#101211] transition-transform active:scale-[0.99] disabled:opacity-50 ${className}`}
    >
      {loading ? "Salvando…" : children}
    </button>
  );
}

export function SecondaryButton({ children, className = "", ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...rest}
      className={`flex min-h-[48px] items-center justify-center rounded-full border border-[#2C322E] bg-[#191D1B] px-5 text-[15px] font-semibold text-[#F3F5F1] disabled:opacity-50 ${className}`}
    >
      {children}
    </button>
  );
}

export function Notice({
  tone = "info",
  children,
}: {
  tone?: "info" | "success" | "warning" | "error";
  children: ReactNode;
}) {
  const cls = {
    info: "border-[#2C322E] bg-[#191D1B] text-[#A7ADA7]",
    success: "border-[#CDEF7F]/30 bg-[#CDEF7F]/10 text-[#CDEF7F]",
    warning: "border-amber-400/30 bg-amber-400/10 text-amber-200",
    error: "border-red-500/30 bg-red-500/10 text-red-200",
  }[tone];
  return (
    <div role={tone === "error" ? "alert" : "status"} className={`rounded-2xl border px-4 py-3 text-[14px] leading-snug ${cls}`}>
      {children}
    </div>
  );
}

export function Skeleton({ className = "h-24" }: { className?: string }) {
  return <div aria-hidden="true" className={`animate-pulse rounded-2xl bg-[#191D1B] ${className}`} />;
}

export function LoadingState() {
  return (
    <div aria-busy="true" aria-label="Carregando" className="space-y-3">
      <Skeleton className="h-36" />
      <Skeleton className="h-16" />
      <Skeleton className="h-24" />
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: Error; onRetry?: () => void }) {
  return (
    <div role="alert" className="space-y-3 rounded-2xl border border-red-500/25 bg-[#1A1515] p-4 text-[14px] text-red-200">
      <p>{error.message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="min-h-[44px] rounded-full border border-red-400/40 px-4 font-semibold text-red-100"
        >
          Tentar novamente
        </button>
      )}
    </div>
  );
}

export function EmptyState({ title, text, action }: { title: string; text?: string; action?: ReactNode }) {
  return (
    <Card className="space-y-2 text-center">
      <p className="text-[16px] font-bold text-[#F3F5F1]">{title}</p>
      {text && <p className="text-[14px] text-[#A7ADA7]">{text}</p>}
      {action}
    </Card>
  );
}

/** Rodapé fixo de aviso, comum a todas as telas. */
export function DisclaimerFooter({ children }: { children?: ReactNode }) {
  return (
    <p className="px-2 text-center text-[12px] leading-snug text-[#A7ADA7]">
      {children ?? "Registros pessoais · conforme prescrição. O app não indica dose, local de aplicação nem muda tratamento."}
    </p>
  );
}

export function MascotCard({
  title,
  text,
  eyebrow,
  variant = "male",
  children,
}: {
  title: string;
  text?: string;
  eyebrow?: string;
  variant?: "male" | "female";
  children?: ReactNode;
}) {
  return (
    <section className="relative min-h-[132px] overflow-hidden rounded-2xl border border-[#2C322E] bg-[#1C2A1E] p-4">
      <div className="relative z-10 max-w-[60%] space-y-1">
        {eyebrow && <p className="text-[12px] font-bold uppercase tracking-wide text-[#CDEF7F]">{eyebrow}</p>}
        <h2 className="text-[22px] font-bold leading-tight text-[#F3F5F1]">{title}</h2>
        {text && <p className="text-[14px] leading-snug text-[#A7ADA7]">{text}</p>}
        {children}
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={variant === "female" ? "/mascots/mascot-banner-female.png" : "/mascots/mascot-banner-male.png"}
        alt=""
        aria-hidden="true"
        loading="lazy"
        draggable={false}
        className="pointer-events-none absolute bottom-0 right-0 h-full max-h-[190px] w-[52%] select-none object-contain object-right-bottom"
      />
    </section>
  );
}

// ─── Campos ──────────────────────────────────────────────────────

const inputCls =
  "min-h-[48px] w-full rounded-xl border border-[#2C322E] bg-[#101211] px-3.5 text-[16px] text-[#F3F5F1] placeholder:text-[#6F7670] focus:border-[#CDEF7F] focus:outline-none";

export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string | null;
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  return (
    <div className="min-w-0 space-y-1.5">
      <label htmlFor={id} className="block text-[14px] font-semibold text-[#A7ADA7]">
        {label}
      </label>
      {children(id)}
      {hint && !error && <p className="text-[12px] text-[#A7ADA7]">{hint}</p>}
      {error && (
        <p role="alert" className="text-[12px] text-red-300">
          {error}
        </p>
      )}
    </div>
  );
}

export function TextInput({
  label,
  hint,
  error,
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; error?: string | null }) {
  return (
    <Field label={label} hint={hint} error={error}>
      {(id) => <input id={id} {...rest} className={`${inputCls} ${rest.className ?? ""}`} />}
    </Field>
  );
}

/** Campo numérico com unidade fixa (mg, mL…). Aceita vírgula ou ponto; devolve string. */
export function UnitInput({
  label,
  unit,
  value,
  onChange,
  placeholder = "Informar",
  hint,
  error,
}: {
  label: string;
  unit: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  hint?: string;
  error?: string | null;
}) {
  return (
    <Field label={label} hint={hint} error={error}>
      {(id) => (
        <div className="flex min-h-[48px] items-center rounded-xl border border-[#2C322E] bg-[#101211] px-3.5 focus-within:border-[#CDEF7F]">
          <input
            id={id}
            inputMode="decimal"
            value={value}
            placeholder={placeholder}
            onChange={(e) => onChange(e.target.value.replace(/[^\d.,]/g, ""))}
            className="min-w-0 flex-1 bg-transparent text-[16px] text-[#F3F5F1] placeholder:text-[#6F7670] focus:outline-none"
          />
          <span className="ml-2 shrink-0 text-[15px] font-bold text-[#F3F5F1]">{unit}</span>
        </div>
      )}
    </Field>
  );
}

export function parseDecimal(value: string): number | null {
  const v = value.trim().replace(",", ".");
  if (!v) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : NaN;
}

export function TextArea({
  label,
  optional,
  ...rest
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; optional?: boolean }) {
  return (
    <Field label={optional ? `${label} (opcional)` : label}>
      {(id) => <textarea id={id} rows={3} {...rest} className={`${inputCls} py-3 ${rest.className ?? ""}`} />}
    </Field>
  );
}

export function SelectInput({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: Array<{ value: string; label: string }>;
}) {
  return (
    <Field label={label}>
      {(id) => (
        <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={inputCls}>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
}

export function Chip({
  selected,
  onClick,
  children,
  disabled,
}: {
  selected: boolean;
  onClick: () => void;
  children: ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      onClick={onClick}
      className={`min-h-[44px] rounded-full border px-4 text-[15px] font-medium transition-colors disabled:opacity-50 ${
        selected
          ? "border-[#CDEF7F] bg-[#CDEF7F]/10 text-[#CDEF7F]"
          : "border-[#2C322E] bg-[#1F2421] text-[#F3F5F1]"
      }`}
    >
      {selected && <span aria-hidden="true">✓ </span>}
      {children}
    </button>
  );
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T;
  onChange: (v: T) => void;
  options: Array<{ value: T; label: string }>;
  label: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className="grid rounded-2xl border border-[#2C322E] bg-[#191D1B] p-1"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={`min-h-[44px] rounded-xl px-3 text-[15px] font-bold transition-colors ${
            value === o.value ? "bg-[#CDEF7F] text-[#101211]" : "text-[#A7ADA7]"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function ScaleSelector({
  title,
  low,
  high,
  value,
  onChange,
  icon,
}: {
  title: string;
  low: string;
  high: string;
  value: number | null;
  onChange: (v: number | null) => void;
  icon?: ReactNode;
}) {
  return (
    <Card className="space-y-3">
      <div className="flex items-center gap-2.5">
        {icon && <span className="text-[#CDEF7F]" aria-hidden="true">{icon}</span>}
        <h3 className="text-[18px] font-bold text-[#F3F5F1]">{title}</h3>
      </div>
      <div role="radiogroup" aria-label={title} className="grid grid-cols-5 gap-2">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={`${title}: ${n} de 5`}
            onClick={() => onChange(value === n ? null : n)}
            className={`min-h-[48px] rounded-xl border text-[20px] font-bold transition-colors ${
              value === n
                ? "border-[#CDEF7F] bg-[#CDEF7F] text-[#101211]"
                : "border-[#2C322E] bg-[#232823] text-[#F3F5F1]"
            }`}
          >
            {n}
          </button>
        ))}
      </div>
      <div className="flex justify-between gap-2 text-[13px] text-[#A7ADA7]">
        <span>{low}</span>
        <span className="text-right">{high}</span>
      </div>
    </Card>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  description?: string;
}) {
  return (
    <div className="flex min-h-[56px] items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="text-[16px] font-semibold text-[#F3F5F1]">{label}</p>
        {description && <p className="text-[13px] text-[#A7ADA7]">{description}</p>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`relative h-8 w-14 shrink-0 rounded-full transition-colors ${checked ? "bg-[#CDEF7F]" : "bg-[#2C322E]"}`}
      >
        <span
          className={`absolute top-1 h-6 w-6 rounded-full bg-white transition-all ${checked ? "left-7" : "left-1"}`}
        />
      </button>
    </div>
  );
}

// ─── Datas ───────────────────────────────────────────────────────

export function todayLocal(timeZone?: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timeZone ?? "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function addDays(date: string, delta: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

export function fmtDateBr(date: string, opts: Intl.DateTimeFormatOptions = { day: "2-digit", month: "short" }): string {
  return new Intl.DateTimeFormat("pt-BR", { ...opts, timeZone: "UTC" })
    .format(new Date(`${date}T12:00:00Z`))
    .replace(/\./g, "")
    .replace(/ de /g, " ");
}

export function fmtDecimal(n: number, max = 3): string {
  return n.toLocaleString("pt-BR", { maximumFractionDigits: max });
}

export function fmtMoney(n: number): string {
  return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}
