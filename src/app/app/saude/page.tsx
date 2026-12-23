"use client";

import Link from "next/link";
import { useState } from "react";
import {
  Box,
  CalendarDays,
  ChevronRight,
  FileText,
  Frown,
  Heart,
  Meh,
  Plane,
  Smile,
  Stethoscope,
  TrendingUp,
  Utensils,
  Waypoints,
  Receipt,
} from "lucide-react";
import {
  DisclaimerFooter,
  ErrorState,
  LinkCard,
  LoadingState,
  MascotCard,
  SaudeShell,
  SectionTitle,
  fmtDateBr,
  fmtDecimal,
  useResource,
} from "@/components/saude/ui";
import { TREATMENT_STATUS_LABEL, WELLBEING_LEVELS } from "@/modules/saude/contracts";
import type { OverviewDTO } from "@/modules/saude/service";

const FACE = { 5: Smile, 4: Smile, 3: Meh, 2: Frown, 1: Frown } as const;

export default function MinhaSaudePage() {
  const { data, error, loading, reload } = useResource<OverviewDTO>("overview");
  const [selectedIdx, setSelectedIdx] = useState(0);

  return (
    <SaudeShell title="Minha saúde" back="/app" backLabel="Voltar ao início" active="inicio">
      {loading && !data ? (
        <LoadingState />
      ) : error && !data ? (
        <ErrorState error={error} onRetry={reload} />
      ) : data ? (
        <Overview data={data} selectedIdx={selectedIdx} onSelect={setSelectedIdx} />
      ) : null}
    </SaudeShell>
  );
}

function Overview({
  data,
  selectedIdx,
  onSelect,
}: {
  data: OverviewDTO;
  selectedIdx: number;
  onSelect: (i: number) => void;
}) {
  const visible = data.treatments.filter((t) => t.status !== "ENDED");
  const t = visible[Math.min(selectedIdx, Math.max(0, visible.length - 1))] ?? null;
  const ended = data.treatments.filter((x) => x.status === "ENDED");

  return (
    <>
      {!data.moduleEnabled && (
        <div className="rounded-2xl border border-[#2C322E] bg-[#191D1B] px-4 py-3 text-[14px] text-[#A7ADA7]">
          O atalho do Minha saúde está oculto no início. Seus registros continuam salvos.{" "}
          <Link href="/app/saude/perfil" className="font-semibold text-[#CDEF7F]">
            Exibir de novo
          </Link>
        </div>
      )}

      {t ? (
        <>
          {visible.length > 1 && (
            <div role="tablist" aria-label="Tratamentos" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
              {visible.map((x, i) => (
                <button
                  key={x.id}
                  type="button"
                  role="tab"
                  aria-selected={x.id === t.id}
                  onClick={() => onSelect(i)}
                  className={`min-h-[44px] shrink-0 rounded-full border px-4 text-[14px] font-semibold ${
                    x.id === t.id
                      ? "border-[#CDEF7F] bg-[#CDEF7F] text-[#101211]"
                      : "border-[#2C322E] bg-[#191D1B] text-[#F3F5F1]"
                  }`}
                >
                  {x.medicationName}
                </button>
              ))}
            </div>
          )}

          <MascotCard
            title={t.medicationName}
            eyebrow={`Meu tratamento${t.status !== "ACTIVE" ? ` · ${TREATMENT_STATUS_LABEL[t.status]}` : ""}`}
          >
            {t.activeIngredient && <p className="text-[16px] text-[#A7ADA7]">{t.activeIngredient}</p>}
            <p className="pt-1 text-[13px] text-[#A7ADA7]">Próxima aplicação</p>
            <p className="text-[22px] font-bold leading-tight text-[#F3F5F1]">
              {t.status === "PAUSED"
                ? "Tratamento pausado"
                : t.nextScheduled
                  ? `${fmtDateBr(t.nextScheduled.date)} · ${t.nextScheduled.time}`
                  : "Sem agenda definida"}
            </p>
            <Link
              href={`/app/saude/tratamento?id=${t.id}`}
              className="inline-flex min-h-[44px] items-center gap-1 text-[15px] font-semibold text-[#CDEF7F]"
            >
              Ver tratamento <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </MascotCard>

          {t.status === "ACTIVE" ? (
            <Link
              href={`/app/saude/aplicacao?tratamento=${t.id}`}
              className="flex min-h-[56px] items-center justify-center rounded-full bg-[#CDEF7F] text-[18px] font-bold text-[#101211]"
            >
              Registrar aplicação
            </Link>
          ) : (
            <p className="text-center text-[13px] text-[#A7ADA7]">
              Tratamento pausado: retome em “Ver tratamento” para voltar a registrar.
            </p>
          )}
        </>
      ) : (
        <MascotCard
          title="Organize seu tratamento"
          text="Cadastre o medicamento conforme a sua receita para acompanhar aplicações, estoque e consultas."
        >
          <Link
            href="/app/saude/tratamento?novo=1"
            className="mt-2 inline-flex min-h-[44px] items-center rounded-full bg-[#CDEF7F] px-4 text-[15px] font-bold text-[#101211]"
          >
            Cadastrar tratamento
          </Link>
          {ended.length > 0 && (
            <p className="pt-2 text-[13px] text-[#A7ADA7]">
              {ended.length} {ended.length === 1 ? "tratamento encerrado" : "tratamentos encerrados"} no histórico.
            </p>
          )}
        </MascotCard>
      )}

      <SectionTitle>Seu acompanhamento</SectionTitle>
      <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
        <StatCard
          href={t ? `/app/saude/tratamento?id=${t.id}#aplicacoes` : "/app/saude/tratamento?novo=1"}
          icon={<CalendarDays className="h-6 w-6" />}
          title="Aplicações"
          value={`${data.applicationsCount} ${data.applicationsCount === 1 ? "registro" : "registros"}`}
        />
        <StatCard
          href="/app/saude/estoque"
          icon={<Box className="h-6 w-6" />}
          title="Meu estoque"
          value={
            data.stock.length === 0
              ? "Sem itens"
              : data.stock.map((s) => `${fmtDecimal(s.quantity, 2)} ${s.unit}`).join(" · ")
          }
        />
        <StatCard
          href="/app/saude/calendario"
          icon={<Stethoscope className="h-6 w-6" />}
          title="Próxima consulta"
          value={
            data.nextAppointment
              ? fmtDateBr(data.nextAppointment.localDate, { day: "2-digit", month: "short", year: "numeric" })
              : "Nenhuma agendada"
          }
        />
        <StatCard
          href="/app/saude/evolucao"
          icon={<TrendingUp className="h-6 w-6" />}
          title="Evolução corporal"
          value="Ver progresso"
        />
      </div>

      {data.stockAlerts.length > 0 && (
        <Link
          href="/app/saude/estoque"
          className="block rounded-2xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-[14px] text-amber-200"
        >
          {data.stockAlerts.map((a) => a.message).join(" ")} Ver estoque ›
        </Link>
      )}

      <section aria-labelledby="hoje" className="rounded-2xl border border-[#2C322E] bg-[#191D1B] p-4">
        <h2 id="hoje" className="text-[20px] font-bold text-[#F3F5F1]">
          Como você está hoje?
        </h2>
        <p className="text-[14px] text-[#A7ADA7]">
          {data.todayCheckIn ? "Check-in de hoje registrado. Você pode corrigir." : "Registre seu bem-estar"}
        </p>
        <div className="mt-3 grid grid-cols-5 gap-1">
          {WELLBEING_LEVELS.map((lvl) => {
            const Icon = FACE[lvl.value];
            const selected = data.todayCheckIn?.wellbeing === lvl.value;
            return (
              <Link
                key={lvl.value}
                href={`/app/saude/checkin?bemestar=${lvl.value}`}
                aria-label={`${lvl.label}: abrir check-in`}
                className="flex min-h-[72px] flex-col items-center justify-center gap-1 rounded-xl text-center"
              >
                <span
                  className={`flex h-12 w-12 items-center justify-center rounded-full border ${
                    selected ? "border-[#CDEF7F] bg-[#CDEF7F] text-[#101211]" : "border-[#2C322E] bg-[#232823] text-[#F3F5F1]"
                  }`}
                >
                  <Icon className="h-6 w-6" aria-hidden="true" />
                </span>
                <span className="text-[12px] leading-tight text-[#A7ADA7]">{lvl.label}</span>
              </Link>
            );
          })}
        </div>
        <Link
          href="/app/saude/checkin"
          className="mt-2 flex min-h-[44px] items-center justify-center gap-1 text-[16px] font-semibold text-[#CDEF7F]"
        >
          Fazer check-in <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Link>
        <p className="text-center text-[12px] text-[#A7ADA7]">Registro pessoal de bem-estar, não é avaliação clínica.</p>
      </section>

      <SectionTitle>Mais recursos</SectionTitle>
      <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
        <LinkCard href="/app/saude/exames" icon={<FileText className="h-6 w-6" />} title="Exames e documentos" />
        <LinkCard href="/app/saude/relatorio" icon={<Receipt className="h-6 w-6" />} title="Relatórios e despesas" />
        <LinkCard href="/app/saude/nutricao" icon={<Utensils className="h-6 w-6" />} title="Nutrição integrada" />
        <LinkCard href="/app/saude/sintomas" icon={<Heart className="h-6 w-6" />} title="Diário de sintomas" />
        <LinkCard href="/app/saude/entre-aplicacoes" icon={<Waypoints className="h-6 w-6" />} title="Entre aplicações" />
        <LinkCard href="/app/saude/equipe" icon={<Plane className="h-6 w-6" />} title="Viagem e minha equipe" />
      </div>

      <DisclaimerFooter />
    </>
  );
}

function StatCard({ href, icon, title, value }: { href: string; icon: React.ReactNode; title: string; value: string }) {
  return (
    <Link
      href={href}
      className="flex min-h-[96px] flex-col justify-between rounded-2xl border border-[#2C322E] bg-[#191D1B] p-3 transition-colors hover:border-[#495249]"
    >
      <span className="flex items-start gap-2">
        <span className="shrink-0 text-[#CDEF7F]" aria-hidden="true">
          {icon}
        </span>
        <span className="min-w-0 flex-1 text-[15px] font-bold leading-snug text-[#F3F5F1]">{title}</span>
        <ChevronRight className="h-4 w-4 shrink-0 text-[#A7ADA7]" aria-hidden="true" />
      </span>
      <span className="mt-2 break-words text-[16px] text-[#A7ADA7]">{value}</span>
    </Link>
  );
}
