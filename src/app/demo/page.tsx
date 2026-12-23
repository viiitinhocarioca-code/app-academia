import { notFound } from "next/navigation";
import { DemoStart } from "@/components/demo/DemoStart";
import { DEMO_MODE, DEMO_STEPS } from "@/lib/demo";

export default function DemoPage() {
  if (!DEMO_MODE) notFound();
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-8 px-6 py-10">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-[#F5F5F5]">
          Por que a Marina parou de evoluir?
        </h1>
        <p className="mt-3 text-base text-[#D4D4D8]">
          Ela treina e corre toda semana, mas a força está caindo. Descubra o motivo no Raio-X.
        </p>
      </div>
      <ol className="space-y-4">
        {DEMO_STEPS.map((step, i) => (
          <li key={step.key} className="flex gap-4">
            <span className="w-5 shrink-0 text-lg font-bold text-[#CDFA48]">{i + 1}</span>
            <span>
              <strong className="block text-base text-[#F5F5F5]">{step.label}</strong>
              <span className="text-sm text-[#A1A1AA]">{step.hint}</span>
            </span>
          </li>
        ))}
      </ol>
      <DemoStart />
      <p className="text-xs text-[#A1A1AA]">Pessoas e dados fictícios.</p>
    </main>
  );
}
