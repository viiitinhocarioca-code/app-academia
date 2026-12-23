"use client";

import { useEffect, useState } from "react";
import { Bell, FileDown, ShieldCheck, Users } from "lucide-react";
import {
  api,
  Card,
  Chip,
  DisclaimerFooter,
  ErrorState,
  LinkCard,
  LoadingState,
  Notice,
  PrimaryButton,
  SaudeShell,
  SectionTitle,
  TextInput,
  Toggle,
  useResource,
} from "@/components/saude/ui";
import { NOTIFICATION_CATEGORIES, type NotificationCategory } from "@/modules/saude/contracts";
import type { OverviewDTO } from "@/modules/saude/service";

interface Prefs {
  enabledCategories: NotificationCategory[];
  leadMinutes: number;
  checkInTime: string;
  lowStockThreshold: number;
  showMedicationOnLock: boolean;
}

export default function PerfilSaudePage() {
  const prefs = useResource<Prefs>("preferencias");
  const overview = useResource<OverviewDTO>("overview");
  const [pushState, setPushState] = useState<string>("verificando");

  useEffect(() => {
    const id = window.setTimeout(() => {
      if (typeof Notification === "undefined") setPushState("indisponível neste navegador");
      else setPushState(Notification.permission === "granted" ? "permitidas" : Notification.permission === "denied" ? "bloqueadas no aparelho" : "não solicitadas");
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  return (
    <SaudeShell title="Perfil" subtitle="Minha saúde" active="perfil">
      {overview.data && (
        <ModuleToggle enabled={overview.data.moduleEnabled} onChanged={overview.reload} />
      )}

      <div className="grid grid-cols-1 gap-3">
        <LinkCard href="/app/saude/equipe" icon={<Users className="h-6 w-6" />} title="Minha equipe" subtitle="Profissionais e permissões" />
        <LinkCard href="/app/saude/retornos" icon={<Users className="h-6 w-6" />} title="Retornos da equipe" subtitle="Respostas dos profissionais" />
        <LinkCard href="/app/saude/dispositivos" icon={<Bell className="h-6 w-6" />} title="Dispositivos e integrações" subtitle="Strava, relógios, balanças" />
        <LinkCard href="/app/saude/assistente" icon={<ShieldCheck className="h-6 w-6" />} title="Assistente" subtitle="Resumo semanal e mensal" />
        <LinkCard href="/app/saude/habitos" icon={<ShieldCheck className="h-6 w-6" />} title="Hábitos" subtitle="Metas no seu ritmo" />
        <LinkCard href="/app/saude/programas" icon={<ShieldCheck className="h-6 w-6" />} title="Programas" subtitle="Acompanhamentos e manutenção" />
        <LinkCard href="/app/saude/feminino" icon={<ShieldCheck className="h-6 w-6" />} title="Saúde feminina" subtitle="Opcional e privada" />
        <LinkCard href="/app/saude/pos-tratamento" icon={<ShieldCheck className="h-6 w-6" />} title="Pós-tratamento" subtitle="Acompanhamento após encerrar" />
        <AiConsent />
        <LinkCard href="/app/saude/tratamento?novo=1" icon={<ShieldCheck className="h-6 w-6" />} title="Cadastrar outro tratamento" />
        <LinkCard href="/app/permissoes" icon={<Bell className="h-6 w-6" />} title="Permissões do aparelho" subtitle={`Notificações: ${pushState}`} />
        <a
          href="/api/student/privacy/export"
          className="flex min-h-[64px] items-center gap-3 rounded-2xl border border-[#2C322E] bg-[#191D1B] p-3.5"
        >
          <FileDown className="h-6 w-6 shrink-0 text-[#CDEF7F]" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold text-[#F3F5F1]">Exportar meus dados (LGPD)</span>
            <span className="block text-[13px] text-[#A7ADA7]">Arquivo com seus registros pessoais</span>
          </span>
        </a>
      </div>

      <section id="lembretes" className="scroll-mt-24 space-y-3">
        <SectionTitle>Lembretes</SectionTitle>
        {prefs.loading && !prefs.data ? (
          <LoadingState />
        ) : prefs.error ? (
          <ErrorState error={prefs.error} onRetry={prefs.reload} />
        ) : prefs.data ? (
          <PrefsForm key={JSON.stringify(prefs.data)} initial={prefs.data} onSaved={prefs.reload} />
        ) : null}
      </section>
      <DisclaimerFooter />
    </SaudeShell>
  );
}

function ModuleToggle({ enabled, onChanged }: { enabled: boolean; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <Card>
      <Toggle
        label="Exibir Minha saúde no início"
        description="Ocultar não apaga seus registros."
        checked={enabled}
        onChange={async (on) => {
          if (busy) return;
          setBusy(true);
          try {
            await api("modulo", { method: "POST", json: { enabled: on } });
            onChanged();
          } finally {
            setBusy(false);
          }
        }}
      />
    </Card>
  );
}

function PrefsForm({ initial, onSaved }: { initial: Prefs; onSaved: () => void }) {
  const [cats, setCats] = useState<NotificationCategory[]>(initial.enabledCategories);
  const [lead, setLead] = useState(String(initial.leadMinutes));
  const [checkInTime, setCheckInTime] = useState(initial.checkInTime);
  const [threshold, setThreshold] = useState(String(initial.lowStockThreshold));
  const [showOnLock, setShowOnLock] = useState(initial.showMedicationOnLock);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  async function save() {
    setSaving(true);
    setMsg(null);
    try {
      await api("preferencias", {
        method: "POST",
        json: {
          enabledCategories: cats,
          leadMinutes: Number(lead) || 0,
          checkInTime,
          lowStockThreshold: Number(threshold) || 0,
          showMedicationOnLock: showOnLock,
        },
      });
      setMsg({ tone: "success", text: "Preferências salvas." });
      onSaved();
    } catch (e) {
      setMsg({ tone: "error", text: e instanceof Error ? e.message : "Não foi possível salvar." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="space-y-3">
      <p className="text-[14px] font-semibold text-[#A7ADA7]">Categorias</p>
      <div className="flex flex-wrap gap-2">
        {(Object.keys(NOTIFICATION_CATEGORIES) as NotificationCategory[]).map((c) => (
          <Chip key={c} selected={cats.includes(c)} onClick={() => setCats((s) => (s.includes(c) ? s.filter((x) => x !== c) : [...s, c]))}>
            {NOTIFICATION_CATEGORIES[c]}
          </Chip>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
        <TextInput
          label="Antecedência (min)"
          inputMode="numeric"
          value={lead}
          onChange={(e) => setLead(e.target.value.replace(/\D/g, ""))}
        />
        <TextInput label="Horário do check-in" type="time" value={checkInTime} onChange={(e) => setCheckInTime(e.target.value)} />
      </div>
      <TextInput
        label="Avisar estoque baixo quando restar"
        inputMode="numeric"
        value={threshold}
        onChange={(e) => setThreshold(e.target.value.replace(/\D/g, ""))}
      />
      <Toggle
        label="Mostrar o nome do medicamento na tela bloqueada"
        description="Desligado por padrão, para proteger sua privacidade."
        checked={showOnLock}
        onChange={setShowOnLock}
      />
      <Notice>
        O lembrete de aplicação segue a agenda da prescrição (semanal ou diária) e vale a partir da próxima atualização do tratamento. Avisos com o app fechado dependem da permissão de notificações e do serviço de push do servidor.
      </Notice>
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      <PrimaryButton onClick={save} loading={saving}>
        Salvar preferências
      </PrimaryButton>
    </Card>
  );
}

function AiConsent() {
  const status = useResource<{ enabled: boolean; consent: boolean; providerImplemented: boolean }>("ia-status");
  if (!status.data) return null;
  return (
    <div id="ia" className="scroll-mt-24"><Card>
      <Toggle
        label="Permitir IA com meus registros"
        description={
          status.data.enabled && status.data.providerImplemented
            ? "Envia apenas números agregados (sem nome ou documentos, exceto quando você pede a leitura de um documento). Pode revogar a qualquer momento."
            : "A IA está desligada nesta plataforma. Sua escolha vale quando for ativada."
        }
        checked={status.data.consent}
        onChange={async (on) => {
          await api("ia-consentimento", { method: "POST", json: { consent: on } });
          void status.reload();
        }}
      />
    </Card></div>
  );
}
