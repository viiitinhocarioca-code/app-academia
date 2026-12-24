import Link from "next/link";
import { ArrowLeft } from "lucide-react";

/** Cabeçalho das telas de atividade (voltar para Treinos → Atividades). */
export function ActivityHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <Link
        href="/app/treinos?tab=atividades"
        aria-label="Voltar para atividades"
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/[0.09] bg-[#171918] text-[#F5F5F5] hover:border-white/20"
      >
        <ArrowLeft className="h-5 w-5" aria-hidden="true" />
      </Link>
      <div className="min-w-0">
        <h1 className="truncate text-[20px] font-extrabold leading-tight text-[#F3F5F1]">{title}</h1>
        {subtitle && <p className="truncate text-xs text-[#A7ADA7]">{subtitle}</p>}
      </div>
    </div>
  );
}
