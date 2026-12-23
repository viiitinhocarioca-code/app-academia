"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { CalendarDays, Droplet, FileText, Pill, Box, Stethoscope } from "lucide-react";
import {
  api,
  ApiError,
  Card,
  DisclaimerFooter,
  ErrorState,
  LoadingState,
  MascotCard,
  Notice,
  PrimaryButton,
  SaudeShell,
  SecondaryButton,
  SectionTitle,
  SelectInput,
  TextArea,
  TextInput,
  UnitInput,
  fmtDateBr,
  fmtDecimal,
  parseDecimal,
  todayLocal,
  useResource,
} from "@/components/saude/ui";
import {
  PRESCRIPTION_SOURCE_LABEL,
  SCHEDULE_TYPE_LABEL,
  SITE_LABEL,
  TREATMENT_STATUS_LABEL,
  type ScheduleType,
  type SiteCode,
} from "@/modules/saude/contracts";
import type { ApplicationDTO, TreatmentDTO } from "@/modules/saude/service";

type Detail = TreatmentDTO & {
  versions: Array<NonNullable<TreatmentDTO["currentVersion"]>>;
};

const WEEKDAYS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

export default function TratamentoPage() {
  return (
    <Suspense fallback={null}>
      <TratamentoContent />
    </Suspense>
  );
}

function TratamentoContent() {
  const search = useSearchParams();
  const id = search.get("id");
  if (!id) return <NewTreatment />;
  return <TreatmentDetail id={id} />;
}

// ─── Prescrição (formulário reutilizado em criar e nova versão) ──

interface RxState {
  dose: string;
  volume: string;
  scheduleType: ScheduleType;
  weekday: string;
  intervalDays: string;
  timeOfDay: string;
  effectiveFrom: string;
  prescriberName: string;
  notes: string;
}

function emptyRx(): RxState {
  return {
    dose: "",
    volume: "",
    scheduleType: "WEEKLY",
    weekday: String(new Date().getDay()),
    intervalDays: "",
    timeOfDay: "09:00",
    effectiveFrom: todayLocal(),
    prescriberName: "",
    notes: "",
  };
}

function rxPayload(rx: RxState) {
  const dose = parseDecimal(rx.dose);
  const volume = parseDecimal(rx.volume);
  if (Number.isNaN(dose) || Number.isNaN(volume)) throw new ApiError("Confira os números de dose e volume.", 400);
  return {
    prescribedDoseMg: dose,
    prescribedVolumeMl: volume,
    scheduleType: rx.scheduleType,
    weekday: rx.scheduleType === "WEEKLY" ? Number(rx.weekday) : null,
    intervalDays: rx.scheduleType === "EVERY_N_DAYS" ? Number(rx.intervalDays) || null : null,
    timeOfDay: rx.timeOfDay,
    effectiveFrom: rx.effectiveFrom,
    prescriberName: rx.prescriberName.trim() || null,
    notes: rx.notes.trim() || null,
  };
}

function PrescriptionFields({ rx, set }: { rx: RxState; set: (patch: Partial<RxState>) => void }) {
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
        <UnitInput label="Dose prescrita" unit="mg" value={rx.dose} onChange={(v) => set({ dose: v })} hint="Conforme receita" />
        <UnitInput
          label="Volume (se aplicável)"
          unit="mL"
          value={rx.volume}
          onChange={(v) => set({ volume: v })}
          hint="Não é calculado a partir da dose"
        />
      </div>
      <SelectInput
        label="Agenda prescrita"
        value={rx.scheduleType}
        onChange={(v) => set({ scheduleType: v as ScheduleType })}
        options={Object.entries(SCHEDULE_TYPE_LABEL).map(([value, label]) => ({ value, label }))}
      />
      <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
        {rx.scheduleType === "WEEKLY" && (
          <SelectInput
            label="Dia da semana"
            value={rx.weekday}
            onChange={(v) => set({ weekday: v })}
            options={WEEKDAYS.map((label, i) => ({ value: String(i), label }))}
          />
        )}
        {rx.scheduleType === "EVERY_N_DAYS" && (
          <TextInput
            label="Intervalo (dias)"
            inputMode="numeric"
            value={rx.intervalDays}
            onChange={(e) => set({ intervalDays: e.target.value.replace(/\D/g, "") })}
          />
        )}
        <TextInput label="Horário" type="time" value={rx.timeOfDay} onChange={(e) => set({ timeOfDay: e.target.value })} />
      </div>
      <TextInput
        label="Vigência a partir de"
        type="date"
        value={rx.effectiveFrom}
        onChange={(e) => set({ effectiveFrom: e.target.value })}
      />
      <TextInput
        label="Médico responsável"
        value={rx.prescriberName}
        onChange={(e) => set({ prescriberName: e.target.value })}
        placeholder="Nome de quem prescreveu"
      />
      <TextArea label="Observações da receita" optional value={rx.notes} onChange={(e) => set({ notes: e.target.value })} />
      <p className="text-[12px] text-[#A7ADA7]">
        Dados copiados da sua receita e identificados como “informados por você”. O app não sugere nem altera dose.
      </p>
    </div>
  );
}

// ─── Novo tratamento (onboarding) ────────────────────────────────

function NewTreatment() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [ingredient, setIngredient] = useState("");
  const [presentation, setPresentation] = useState("");
  const [manufacturer, setManufacturer] = useState("");
  const [concentration, setConcentration] = useState("");
  const [startedOn, setStartedOn] = useState(todayLocal());
  const [nextVisit, setNextVisit] = useState("");
  const [hasRx, setHasRx] = useState(false);
  const [rx, setRxState] = useState<RxState>(emptyRx);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setError(null);
    if (!hasRx) {
      setError("Confirme que possui receita médica para este medicamento.");
      return;
    }
    setSaving(true);
    try {
      const conc = parseDecimal(concentration);
      if (Number.isNaN(conc)) throw new ApiError("Confira a concentração.", 400);
      const created = await api<{ id: string }>("tratamentos", {
        method: "POST",
        json: {
          medicationName: name,
          activeIngredient: ingredient.trim() || null,
          manufacturer: manufacturer.trim() || null,
          presentation: presentation.trim() || null,
          concentrationMgPerMl: conc,
          startedOn,
          nextVisitDate: nextVisit || null,
          notes: null,
          hasPrescription: true,
          prescription: rxPayload(rx),
        },
      });
      router.replace(`/app/saude/tratamento?id=${created.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível salvar.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <SaudeShell title="Meu tratamento" subtitle="Informações da sua prescrição" active="inicio">
      <MascotCard title="Seu tratamento" text="Organize os registros da receita médica." />
      <SectionTitle>Prescrição</SectionTitle>
      <Card className="space-y-3">
        <TextInput label="Medicamento (nome comercial)" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: conforme a receita" />
        <TextInput label="Princípio ativo" value={ingredient} onChange={(e) => setIngredient(e.target.value)} />
        <TextInput label="Apresentação" value={presentation} onChange={(e) => setPresentation(e.target.value)} placeholder="Conforme embalagem/receita" />
        <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
          <TextInput label="Fabricante (opcional)" value={manufacturer} onChange={(e) => setManufacturer(e.target.value)} />
          <UnitInput label="Concentração (opcional)" unit="mg/mL" value={concentration} onChange={setConcentration} />
        </div>
        <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
          <TextInput label="Início do tratamento" type="date" value={startedOn} onChange={(e) => setStartedOn(e.target.value)} />
          <TextInput label="Revisão prevista (opcional)" type="date" value={nextVisit} onChange={(e) => setNextVisit(e.target.value)} />
        </div>
      </Card>
      <SectionTitle>Dados prescritos</SectionTitle>
      <Card>
        <PrescriptionFields rx={rx} set={(p) => setRxState((s) => ({ ...s, ...p }))} />
      </Card>
      <Card>
        <label className="flex min-h-[48px] items-start gap-3 text-[15px] text-[#F3F5F1]">
          <input
            type="checkbox"
            checked={hasRx}
            onChange={(e) => setHasRx(e.target.checked)}
            className="mt-1 h-5 w-5 accent-[#CDEF7F]"
          />
          <span>Tenho receita médica para este medicamento.</span>
        </label>
        <p className="mt-1 text-[12px] text-[#A7ADA7]">
          O documento da receita poderá ser anexado no Cofre de saúde.
        </p>
      </Card>
      {error && <Notice tone="error">{error}</Notice>}
      <PrimaryButton onClick={save} loading={saving}>
        Salvar tratamento
      </PrimaryButton>
      <DisclaimerFooter />
    </SaudeShell>
  );
}

// ─── Detalhe ─────────────────────────────────────────────────────

function TreatmentDetail({ id }: { id: string }) {
  const { data, error, loading, reload } = useResource<Detail>(`tratamentos?id=${encodeURIComponent(id)}`);
  const apps = useResource<{ items: ApplicationDTO[]; nextCursor: string | null }>(
    `aplicacoes?treatmentId=${encodeURIComponent(id)}&take=20`,
  );
  const [showRx, setShowRx] = useState(false);
  const [rx, setRxState] = useState<RxState>(emptyRx);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  async function changeStatus(status: "ACTIVE" | "PAUSED" | "ENDED") {
    if (status === "ENDED" && !window.confirm("Encerrar o tratamento? Os registros continuam no histórico.")) return;
    setBusy(true);
    setMsg(null);
    try {
      await api(`tratamentos?id=${encodeURIComponent(id)}`, { method: "PATCH", json: { status } });
      await reload();
      setMsg({ tone: "success", text: "Status atualizado." });
    } catch (e) {
      setMsg({ tone: "error", text: e instanceof Error ? e.message : "Erro ao atualizar." });
    } finally {
      setBusy(false);
    }
  }

  async function saveVersion() {
    setBusy(true);
    setMsg(null);
    try {
      await api("prescricoes", { method: "POST", json: { treatmentId: id, prescription: rxPayload(rx) } });
      setShowRx(false);
      await reload();
      setMsg({ tone: "success", text: "Nova versão da prescrição salva. A anterior foi preservada." });
    } catch (e) {
      setMsg({ tone: "error", text: e instanceof Error ? e.message : "Erro ao salvar." });
    } finally {
      setBusy(false);
    }
  }

  if (loading && !data) {
    return (
      <SaudeShell title="Meu tratamento" active="inicio">
        <LoadingState />
      </SaudeShell>
    );
  }
  if (error && !data) {
    return (
      <SaudeShell title="Meu tratamento" active="inicio">
        <ErrorState error={error} onRetry={reload} />
      </SaudeShell>
    );
  }
  if (!data) return null;
  const v = data.currentVersion;

  return (
    <SaudeShell title="Meu tratamento" subtitle="Informações da sua prescrição" active="inicio">
      <MascotCard title={data.medicationName} text={data.activeIngredient ?? undefined}>
        <p className="pt-1 text-[13px] font-semibold text-[#CDEF7F]">{TREATMENT_STATUS_LABEL[data.status]}</p>
      </MascotCard>

      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}

      <SectionTitle>Prescrição</SectionTitle>
      <Card className="divide-y divide-[#2C322E] p-0">
        <InfoRow icon={<Pill className="h-6 w-6" />} title="Medicamento" value={[data.medicationName, data.activeIngredient].filter(Boolean).join(" · ")} />
        <InfoRow icon={<Box className="h-6 w-6" />} title="Apresentação" value={data.presentation ?? "Não informada"} />
        <InfoRow icon={<Stethoscope className="h-6 w-6" />} title="Médico responsável" value={v?.prescriberName ?? data.prescriber ?? "Não informado"} />
        <InfoRow
          icon={<FileText className="h-6 w-6" />}
          title="Receita vinculada"
          value={v?.documentId ? "Documento anexado" : "Nenhum documento anexado"}
        />
      </Card>

      <SectionTitle aside={v ? <span className="text-[13px] text-[#A7ADA7]">versão {v.version}</span> : null}>
        Dados prescritos
      </SectionTitle>
      {v ? (
        <Card className="divide-y divide-[#2C322E] p-0">
          <InfoRow icon={<Pill className="h-6 w-6" />} title="Dose prescrita (mg)" value={v.prescribedDoseMg !== null ? `${fmtDecimal(v.prescribedDoseMg)} mg` : "Não informada"} />
          <InfoRow icon={<Droplet className="h-6 w-6" />} title="Volume (mL)" value={v.prescribedVolumeMl !== null ? `${fmtDecimal(v.prescribedVolumeMl)} mL` : "Não se aplica / não informado"} />
          <InfoRow
            icon={<CalendarDays className="h-6 w-6" />}
            title="Agenda prescrita"
            value={`${SCHEDULE_TYPE_LABEL[v.scheduleType as ScheduleType] ?? v.scheduleType}${
              v.scheduleType === "WEEKLY" && v.weekday !== null ? ` · ${WEEKDAYS[v.weekday]}` : ""
            }${v.scheduleType === "EVERY_N_DAYS" && v.intervalDays ? ` · a cada ${v.intervalDays} dias` : ""} · ${v.timeOfDay}`}
          />
          <div className="px-4 py-3 text-[13px] text-[#A7ADA7]">
            {PRESCRIPTION_SOURCE_LABEL[v.source] ?? v.source} · vigente desde {fmtDateBr(v.effectiveFrom, { day: "2-digit", month: "2-digit", year: "numeric" })}
          </div>
        </Card>
      ) : (
        <Notice>Nenhuma prescrição registrada.</Notice>
      )}

      {showRx ? (
        <Card className="space-y-3">
          <h3 className="text-[17px] font-bold text-[#F3F5F1]">Nova versão da prescrição</h3>
          <PrescriptionFields rx={rx} set={(p) => setRxState((s) => ({ ...s, ...p }))} />
          <PrimaryButton onClick={saveVersion} loading={busy}>
            Salvar nova versão
          </PrimaryButton>
          <SecondaryButton className="w-full" onClick={() => setShowRx(false)}>
            Cancelar
          </SecondaryButton>
        </Card>
      ) : (
        data.status !== "ENDED" && (
          <SecondaryButton
            className="w-full"
            onClick={() => {
              setRxState({
                ...emptyRx(),
                dose: v?.prescribedDoseMg !== null && v?.prescribedDoseMg !== undefined ? String(v.prescribedDoseMg).replace(".", ",") : "",
                volume: v?.prescribedVolumeMl !== null && v?.prescribedVolumeMl !== undefined ? String(v.prescribedVolumeMl).replace(".", ",") : "",
                scheduleType: (v?.scheduleType as ScheduleType) ?? "WEEKLY",
                weekday: String(v?.weekday ?? new Date().getDay()),
                intervalDays: v?.intervalDays ? String(v.intervalDays) : "",
                timeOfDay: v?.timeOfDay ?? "09:00",
                prescriberName: v?.prescriberName ?? "",
              });
              setShowRx(true);
            }}
          >
            Atualizar prescrição (nova versão)
          </SecondaryButton>
        )
      )}

      {data.versions.length > 1 && (
        <Card className="space-y-2">
          <h3 className="text-[16px] font-bold text-[#F3F5F1]">Histórico da prescrição</h3>
          <ul className="space-y-1.5 text-[14px] text-[#A7ADA7]">
            {data.versions.map((x) => (
              <li key={x.id}>
                v{x.version} · {x.prescribedDoseMg !== null ? `${fmtDecimal(x.prescribedDoseMg)} mg` : "dose não informada"} ·{" "}
                {fmtDateBr(x.effectiveFrom, { day: "2-digit", month: "2-digit", year: "numeric" })}
                {x.effectiveTo ? ` a ${fmtDateBr(x.effectiveTo, { day: "2-digit", month: "2-digit", year: "numeric" })}` : " (vigente)"}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <section id="aplicacoes" className="space-y-3">
        <SectionTitle
          aside={
            data.status === "ACTIVE" ? (
              <Link href={`/app/saude/aplicacao?tratamento=${data.id}`} className="text-[14px] font-semibold text-[#CDEF7F]">
                Registrar
              </Link>
            ) : null
          }
        >
          Aplicações
        </SectionTitle>
        {apps.loading && !apps.data ? (
          <LoadingState />
        ) : apps.error ? (
          <ErrorState error={apps.error} onRetry={apps.reload} />
        ) : apps.data && apps.data.items.length === 0 ? (
          <Notice>Nenhuma aplicação registrada ainda.</Notice>
        ) : (
          <ul className="space-y-2">
            {apps.data?.items.map((a) => (
              <li key={a.id}>
                <Link
                  href={`/app/saude/aplicacao?id=${a.id}&tratamento=${data.id}`}
                  className="block rounded-2xl border border-[#2C322E] bg-[#191D1B] p-3.5"
                >
                  <p className="text-[15px] font-semibold text-[#F3F5F1]">
                    {fmtDateBr(a.localDate, { day: "2-digit", month: "short", year: "numeric" })}
                    {a.localTime ? ` · ${a.localTime}` : ""}
                  </p>
                  <p className="text-[13px] text-[#A7ADA7]">
                    {[a.doseMg !== null ? `${fmtDecimal(a.doseMg)} mg` : null, a.volumeMl !== null ? `${fmtDecimal(a.volumeMl)} mL` : null, SITE_LABEL[a.site as SiteCode] ?? a.site]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  {a.divergenceNote && <p className="mt-1 text-[12px] text-amber-200">{a.divergenceNote}</p>}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <SectionTitle>Status</SectionTitle>
      <div className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-3">
        {data.status === "PAUSED" && (
          <SecondaryButton onClick={() => changeStatus("ACTIVE")} disabled={busy}>
            Retomar
          </SecondaryButton>
        )}
        {data.status === "ACTIVE" && (
          <SecondaryButton onClick={() => changeStatus("PAUSED")} disabled={busy}>
            Pausar
          </SecondaryButton>
        )}
        {data.status !== "ENDED" ? (
          <SecondaryButton onClick={() => changeStatus("ENDED")} disabled={busy}>
            Encerrar
          </SecondaryButton>
        ) : (
          <SecondaryButton onClick={() => changeStatus("ACTIVE")} disabled={busy}>
            Reativar
          </SecondaryButton>
        )}
      </div>
      <DisclaimerFooter />
    </SaudeShell>
  );
}

function InfoRow({ icon, title, value }: { icon: React.ReactNode; title: string; value: string }) {
  return (
    <div className="flex min-h-[64px] items-center gap-3 px-4 py-3">
      <span className="shrink-0 text-[#CDEF7F]" aria-hidden="true">
        {icon}
      </span>
      <div className="min-w-0">
        <p className="text-[16px] font-bold text-[#F3F5F1]">{title}</p>
        <p className="break-words text-[14px] text-[#A7ADA7]">{value}</p>
      </div>
    </div>
  );
}
