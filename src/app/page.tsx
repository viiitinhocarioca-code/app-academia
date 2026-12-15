import Link from "next/link";
import {
  ArrowRight,
  Dumbbell,
  KeyRound,
  LayoutDashboard,
  Palette,
  ShieldCheck,
  Smartphone,
} from "lucide-react";

const SHORTCUTS = [
  {
    href: "/app",
    title: "App do Aluno (PWA)",
    description:
      "Experiência mobile-first com treino do dia, execução guiada, cronômetro, histórico e evolução.",
    icon: Smartphone,
    accent: true,
  },
  {
    href: "/personal",
    title: "Painel do Personal Trainer",
    description:
      "Dashboard operacional, gestão de alunos, biblioteca de exercícios e construtor de fichas.",
    icon: LayoutDashboard,
    accent: false,
  },
  {
    href: "/login",
    title: "Login & Autenticação",
    description:
      "Acesso seguro com sessão HTTP-only, recuperação de senha e ativação via convite.",
    icon: KeyRound,
    accent: false,
  },
  {
    href: "/design-system",
    title: "Design System",
    description:
      "Paleta, tokens centralizados, tipografia, alvos de toque e componentes reutilizáveis.",
    icon: Palette,
    accent: false,
  },
];

export default function HomePage() {
  return (
    <div className="min-h-dvh bg-[#090909] text-[#F5F5F5]">
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-14">
        <header className="flex items-center justify-between gap-4 border-b border-white/[0.08] pb-6">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-[14px] bg-[#CDFA48] text-[#090909]">
              <Dumbbell className="h-5 w-5" strokeWidth={2.5} />
            </div>
            <div>
              <p className="text-base font-semibold text-[#F5F5F5]">ApexFit</p>
              <p className="text-xs text-[#A1A1AA]">
                Plataforma de Treinos &amp; Personal Trainers
              </p>
            </div>
          </div>

          <Link
            href="/login"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-[12px] bg-[#CDFA48] px-4 text-sm font-semibold text-[#090909] transition-colors hover:bg-[#d8ff66]"
          >
            Entrar
            <ArrowRight className="h-4 w-4" />
          </Link>
        </header>

        <section className="mt-8 grid gap-6 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-[#F5F5F5] sm:text-4xl">
              Prescrição inteligente para o personal. Execução sem atrito para o aluno.
            </h1>
            <p className="mt-3 max-w-xl text-base leading-relaxed text-[#A1A1AA]">
              Protótipo completo das 15 telas da Fase 01 aliado à fundação técnica
              PostgreSQL, Prisma ORM, autenticação segura e isolamento multitenancy da Fase 02.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                href="/app"
                className="inline-flex min-h-[48px] items-center gap-2 rounded-[14px] bg-[#CDFA48] px-5 text-sm font-semibold text-[#090909] hover:bg-[#d8ff66]"
              >
                Abrir App do Aluno
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/personal"
                className="inline-flex min-h-[48px] items-center gap-2 rounded-[14px] border border-white/10 bg-[#171717] px-5 text-sm font-medium text-[#F5F5F5] hover:bg-[#242424]"
              >
                Painel do Personal
              </Link>
            </div>
          </div>

          <div className="rounded-[24px] border border-white/[0.08] bg-[#171717] p-5">
            <div className="flex items-center gap-2.5 text-sm font-semibold text-[#F5F5F5]">
              <ShieldCheck className="h-5 w-5 text-[#CDFA48]" />
              Ambiente Pronto para Continuidade
            </div>
            <ul className="mt-4 space-y-2.5 text-sm text-[#A1A1AA]">
              <li className="flex items-center justify-between rounded-[12px] bg-[#242424] px-3.5 py-2.5">
                <span>Design System &amp; PWA</span>
                <span className="font-medium text-[#CDFA48]">15 Telas</span>
              </li>
              <li className="flex items-center justify-between rounded-[12px] bg-[#242424] px-3.5 py-2.5">
                <span>Banco PostgreSQL + Prisma</span>
                <span className="font-medium text-[#CDFA48]">Conectado</span>
              </li>
              <li className="flex items-center justify-between rounded-[12px] bg-[#242424] px-3.5 py-2.5">
                <span>Multitenancy &amp; Snapshots</span>
                <span className="font-medium text-[#CDFA48]">Validados</span>
              </li>
            </ul>
          </div>
        </section>

        <section className="mt-10 grid gap-4 sm:grid-cols-2">
          {SHORTCUTS.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`group flex flex-col justify-between rounded-[20px] border p-5 transition-colors ${
                  item.accent
                    ? "border-[#CDFA48]/35 bg-[#171717] hover:bg-[#242424]"
                    : "border-white/[0.08] bg-[#171717] hover:border-white/20 hover:bg-[#242424]"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <div
                      className={`flex h-11 w-11 items-center justify-center rounded-[12px] ${
                        item.accent
                          ? "bg-[#CDFA48] text-[#090909]"
                          : "bg-[#242424] text-[#CDFA48]"
                      }`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <ArrowRight className="h-4 w-4 text-[#A1A1AA] transition-transform group-hover:translate-x-0.5 group-hover:text-[#CDFA48]" />
                  </div>
                  <h2 className="mt-4 text-lg font-semibold text-[#F5F5F5]">
                    {item.title}
                  </h2>
                  <p className="mt-1 text-sm text-[#A1A1AA]">
                    {item.description}
                  </p>
                </div>
              </Link>
            );
          })}
        </section>
      </div>
    </div>
  );
}
