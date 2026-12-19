import Link from "next/link";
import {
  Apple,
  ArrowRight,
  Building2,
  Check,
  Dumbbell,
  ShieldCheck,
  Store,
  Users,
} from "lucide-react";

const AUDIENCES = [
  {
    title: "Personal Trainers",
    desc: "Fichas versionadas, corrida avançada, retenção CRM, avaliações físicas e biblioteca 3D.",
    icon: Dumbbell,
    href: "/cadastro-profissional",
  },
  {
    title: "Nutricionistas",
    desc: "Anamnese clínica isolada, TACO 4ª ed., equivalência proporcional exata e lista de compras.",
    icon: Apple,
    href: "/cadastro-profissional",
  },
  {
    title: "Lojistas Parceiros",
    desc: "Vitrine de produtos reais, cupons, validação QR de benefícios e campanhas opt-in.",
    icon: Store,
    href: "/cadastro-profissional",
  },
  {
    title: "Academias & Estúdios",
    desc: "Estrutura multiunidades, gestão de equipe sem vazar prontuários e marca White Label.",
    icon: Building2,
    href: "/academia",
  },
];

const FAQS = [
  {
    q: "O aluno paga para usar o aplicativo?",
    a: "Não. O aluno utiliza gratuitamente os recursos liberados pelos profissionais aos quais está vinculado, mesmo com Personal e Nutricionista simultâneos.",
  },
  {
    q: "Os pagamentos em ambiente de homologação geram cobranças reais?",
    a: "Não. O sistema opera em modo Sandbox/Homologação por padrão e usa a camada desacoplada Asaas API v3 sem armazenar número completo de cartão ou CVV.",
  },
  {
    q: "Posso combinar mais de uma modalidade profissional na mesma conta?",
    a: "Sim. Você pode atuar como Personal, Nutricionista e Lojista em uma única conta, alternando pelo seletor de ambiente sem logout.",
  },
  {
    q: "O que acontece com o histórico dos alunos se eu atingir o limite do plano?",
    a: "Nenhum dado é excluído e o acesso do aluno ao histórico é sempre preservado. Apenas novos vínculos ficam pausados até você gerenciar ou expandir seu plano.",
  },
];

export default function HomePage() {
  return (
    <div className="min-h-dvh bg-[#090909] text-[#F5F5F5]">
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-5">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-[#CDFA48] text-[#090909]">
              <Dumbbell className="h-5 w-5" strokeWidth={2.5} />
            </div>
            <span className="text-lg font-bold tracking-tight">ApexFit</span>
          </Link>

          <nav className="flex flex-wrap items-center gap-4 text-sm text-[#A1A1AA]">
            <Link href="/planos" className="hover:text-[#CDFA48]">
              Planos
            </Link>
            <Link href="/profissionais" className="hover:text-[#CDFA48]">
              Profissionais
            </Link>
            <Link href="/app/clube" className="hover:text-[#CDFA48]">
              Clube
            </Link>
            <Link href="/app/eventos" className="hover:text-[#CDFA48]">
              Eventos
            </Link>
          </nav>

          <div className="flex items-center gap-2">
            <Link
              href="/cadastro-profissional"
              className="inline-flex min-h-[42px] items-center rounded-[12px] bg-[#CDFA48] px-4 text-sm font-semibold text-[#090909] hover:bg-[#d8ff66]"
            >
              Começar agora
            </Link>
            <Link
              href="/login"
              className="inline-flex min-h-[42px] items-center rounded-[12px] border border-white/15 bg-[#171717] px-4 text-sm font-medium text-[#F5F5F5] hover:bg-[#242424]"
            >
              Entrar
            </Link>
          </div>
        </header>

        <section className="py-12 sm:py-16">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#CDFA48]/30 bg-[#CDFA48]/10 px-3 py-1 text-xs font-medium text-[#CDFA48]">
            Ecossistema Fitness SaaS
          </span>
          <h1 className="mt-4 max-w-3xl text-4xl font-bold tracking-tight sm:text-5xl">
            Uma única plataforma para treino, corrida, nutrição, comunidade e receita recorrente.
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-[#A1A1AA]">
            Conecte personal trainers, nutricionistas, lojistas parceiros e academias em um ambiente mobile-first com segurança multitenancy, LGPD nativa e zero IA inventando prescrições clínicas.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link
              href="/planos"
              className="inline-flex min-h-[48px] items-center gap-2 rounded-[14px] bg-[#CDFA48] px-6 text-sm font-semibold text-[#090909] hover:bg-[#d8ff66]"
            >
              Ver planos comerciais
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/profissionais"
              className="inline-flex min-h-[48px] items-center gap-2 rounded-[14px] border border-white/15 bg-[#171717] px-6 text-sm font-medium text-[#F5F5F5] hover:bg-[#242424]"
            >
              <Users className="h-4 w-4 text-[#CDFA48]" />
              Encontrar profissional
            </Link>
            <Link
              href="/app"
              className="inline-flex min-h-[48px] items-center rounded-[14px] px-4 text-sm font-medium text-[#A1A1AA] hover:text-[#F5F5F5]"
            >
              Abrir App do Aluno
            </Link>
          </div>
        </section>

        <section className="grid gap-4 pb-12 sm:grid-cols-2 lg:grid-cols-4">
          {AUDIENCES.map((a) => {
            const Icon = a.icon;
            return (
              <Link
                key={a.title}
                href={a.href}
                className="flex flex-col justify-between rounded-[20px] border border-white/[0.08] bg-[#171717] p-5 transition-colors hover:border-[#CDFA48]/40"
              >
                <div className="space-y-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-[#CDFA48]/15 text-[#CDFA48]">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h2 className="text-base font-semibold">{a.title}</h2>
                  <p className="text-xs leading-relaxed text-[#A1A1AA]">{a.desc}</p>
                </div>
                <span className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-[#CDFA48]">
                  Saiba mais <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </Link>
            );
          })}
        </section>

        <section className="grid gap-6 border-t border-white/[0.08] py-12 lg:grid-cols-2">
          <div className="space-y-3">
            <div className="inline-flex items-center gap-2 text-sm font-semibold text-[#CDFA48]">
              <ShieldCheck className="h-4 w-4" />
              Arquitetura pensada para produto comercial real
            </div>
            <h2 className="text-2xl font-bold">Pronto para escalar com transparência</h2>
            <ul className="space-y-2.5 text-sm text-[#A1A1AA]">
              {[
                "Isolamento lógico entre profissionais, nutricionistas e organizações",
                "Planos configuráveis no painel Admin (sem preços fixos no código)",
                "Passaporte digital do clube com QR de uso único e zero dado de saúde",
                "Integração Asaas API v3 em homologação com webhooks idempotentes",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#CDFA48]" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-3">
            <h2 className="text-xl font-bold">Perguntas frequentes</h2>
            {FAQS.map((f) => (
              <div
                key={f.q}
                className="rounded-[16px] border border-white/[0.08] bg-[#171717] p-4"
              >
                <p className="text-sm font-semibold text-[#F5F5F5]">{f.q}</p>
                <p className="mt-1 text-xs leading-relaxed text-[#A1A1AA]">{f.a}</p>
              </div>
            ))}
          </div>
        </section>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-6 text-xs text-[#A1A1AA]">
          <span>ApexFit Plataforma Fitness SaaS</span>
          <div className="flex gap-4">
            <Link href="/design-system" className="hover:text-[#F5F5F5]">
              Design System
            </Link>
            <Link href="/admin/financeiro" className="hover:text-[#F5F5F5]">
              Admin Financeiro
            </Link>
          </div>
        </footer>
      </div>
    </div>
  );
}
