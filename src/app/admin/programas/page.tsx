import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getCurrentSessionUser } from "@/lib/auth";
import Link from "next/link";
import { db } from "@/lib/db";
import type { ProgramDayDraft } from "@/modules/programs/service";
import Decision from "./Decision";

export default async function ProgramQueue() {
  await connection();
  const user = await getCurrentSessionUser();
  if (!user) redirect("/login");
  if (user.role !== "ADMIN") redirect("/");
  const rows = await db.trainingProgram.findMany({
    where: { scope: "OFFICIAL", validationStatus: "PENDING_REVIEW", isArchived: false },
    include: { author: { select: { name: true, trainerProfile: { select: { approvalStatus: true } } } } },
    orderBy: { createdAt: "asc" },
  });
  return <main className="mx-auto max-w-3xl space-y-4 p-5 text-sm text-white">
    <Link href="/admin" className="text-[#CDFA48]">Voltar à administração</Link>
    <h1 className="text-2xl font-bold">Revisão de programas oficiais</h1>
    <p>Confirme a habilitação do autor e confira as referências e orientações antes da publicação global.</p>
    {!rows.length && <p>Não há envios pendentes.</p>}
    {rows.map(p => <details key={p.id} className="space-y-3 rounded-xl bg-neutral-900 p-4">
      <summary className="cursor-pointer font-medium">{p.name} · v{p.version} · {p.author.name} · {p.createdAt.toLocaleDateString("pt-BR")}</summary>
      <p>{p.description}</p>
      <p>{p.level} · {p.modality} · {p.goal} · {p.category} · {p.environmentType} · {p.divisionType}</p>
      <p>{p.plannedWeeks} semanas · {p.frequencyPerWeek}x/sem · {p.estimatedMinutes} min · {p.requiredEquipment.join(", ")}</p>
      <p>Restrições — {JSON.stringify(p.restrictionsJson)}</p>
      {(p.daysJson as unknown as ProgramDayDraft[]).map((d,i)=><section key={i}>
        <h2 className="font-semibold">{d.label} · {d.name}</h2>
        {d.exercises.map((x,j)=><p key={j}>{x.namePt} · {x.sets} × {x.repsRange} · {x.restSeconds??60}s · {x.trainingMethod} · {x.notes}</p>)}
      </section>)}
      <p>Fontes — {p.referencesText}</p>
      <p>Cadastro profissional — {p.author.trainerProfile?.approvalStatus??"Ausente"}</p>
      <Decision id={p.id} />
    </details>)}
  </main>;
}