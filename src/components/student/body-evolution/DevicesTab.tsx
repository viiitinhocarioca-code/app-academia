"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Bluetooth,
  CalendarClock,
  Check,
  Cloud,
  Download,
  Lock,
  RefreshCw,
  Shield,
  Smartphone,
  Trash2,
  Users,
} from "lucide-react";
import {
  connectAndReadBleScale,
  detectWebBluetoothSupport,
} from "@/modules/body-evolution/ble/web-bluetooth";
import type {
  DeviceIntegrationStatus,
  WeighingFrequency,
} from "@/modules/body-evolution/contracts";
import type { BodyEvolutionOverviewPayload } from "./types";

const STATUS_META: Record<
  DeviceIntegrationStatus,
  { label: string; cls: string }
> = {
  CONNECTED: { label: "Conectado", cls: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30" },
  DISCONNECTED: { label: "Desconectado", cls: "bg-[#222422] text-[#A1A1AA] border-[#2D302D]" },
  SYNCING: { label: "Sincronizando", cls: "bg-sky-500/15 text-sky-300 border-sky-500/30" },
  PERMISSION_PENDING: { label: "Permissão pendente", cls: "bg-amber-500/15 text-amber-300 border-amber-500/30" },
  SYNC_ERROR: { label: "Erro de sync", cls: "bg-red-500/15 text-red-300 border-red-500/30" },
  NOT_COMPATIBLE: { label: "Não compatível", cls: "bg-[#222422] text-[#A1A1AA] border-[#2D302D]" },
  IN_DEVELOPMENT: { label: "Em desenvolvimento", cls: "bg-violet-500/15 text-violet-300 border-violet-500/30" },
};

const WEEKDAY_LABELS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

type ShareTarget = "TRAINER" | "NUTRITIONIST";

/** `hideFor`: o profissional já é o autor desse dado, então não há o que liberar. */
const SHARE_OPTIONS: Array<{ category: string; label: string; hideFor?: ShareTarget }> = [
  { category: "WEIGHT", label: "Peso" },
  { category: "COMPOSITION", label: "Composição" },
  { category: "NUTRITION", label: "Alimentação", hideFor: "NUTRITIONIST" },
  { category: "SLEEP", label: "Sono" },
  { category: "TRAINING", label: "Treinos e corridas", hideFor: "TRAINER" },
  { category: "SYMPTOMS", label: "Sintomas" },
  { category: "MEDICATION", label: "Medicamento" },
];

function nextCategories(current: string[], category: string): string[] {
  if (current.includes(category)) {
    // Sem peso não há composição.
    return current.filter(
      (c) => c !== category && !(category === "WEIGHT" && c === "COMPOSITION"),
    );
  }
  return [...new Set([...current, category, ...(category === "COMPOSITION" ? ["WEIGHT"] : [])])];
}

interface DevicesTabProps {
  data: BodyEvolutionOverviewPayload;
  onReload: () => Promise<void>;
}

export function DevicesTab({ data, onReload }: DevicesTabProps) {
  useEffect(() => {
    if (window.location.hash === "#privacidade") {
      document.getElementById("privacidade")?.scrollIntoView();
    }
  }, []);

  const bleSupport = useMemo(() => detectWebBluetoothSupport(), []);
  const [bleStatus, setBleStatus] = useState<string | null>(null);
  const [bleBusy, setBleBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  // Agenda e preferências do card da Home
  const [schedEnabled, setSchedEnabled] = useState(data.schedule.enabled);
  const [frequency, setFrequency] = useState<WeighingFrequency>(data.schedule.frequency);
  const [customDays, setCustomDays] = useState(String(data.schedule.customIntervalDays ?? 10));
  const [daysOfWeek, setDaysOfWeek] = useState<number[]>(data.schedule.daysOfWeek);
  const [timeOfDay, setTimeOfDay] = useState(data.schedule.timeOfDay);
  const [reminderEnabled, setReminderEnabled] = useState(data.schedule.reminderEnabled);
  const [showHomeCard, setShowHomeCard] = useState(data.schedule.showHomeCard);
  const [homeCardMetrics, setHomeCardMetrics] = useState<string[]>(
    data.schedule.homeCardMetricCodes,
  );
  const [savingSched, setSavingSched] = useState(false);

  async function handleConnectBle() {
    setErr(null);
    setMsg(null);
    setBleBusy(true);
    try {
      const reading = await connectAndReadBleScale({
        onStatus: (s) => setBleStatus(s),
      });
      setBleStatus("Salvando leitura no servidor...");
      const res = await fetch("/api/student/body-evolution/ble-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(reading),
      });
      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        deduplicated?: boolean;
        assessment?: { needsUserConfirmation?: boolean };
      };
      if (!res.ok) {
        setErr(json.error ?? "Erro ao salvar leitura BLE.");
        return;
      }
      setMsg(
        json.deduplicated
          ? "Leitura recebida, mas já registrada anteriormente (deduplicada)."
          : json.assessment?.needsUserConfirmation
            ? "Leitura salva como pendente (balança compartilhada). Confirme na aba Visão geral."
            : "Balança Bluetooth conectada e medição registrada!",
      );
      await onReload();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Falha na conexão Bluetooth.");
    } finally {
      setBleBusy(false);
      setBleStatus(null);
    }
  }

  async function handleToggleShared(deviceId: string, current: boolean) {
    setErr(null);
    const res = await fetch(`/api/student/body-evolution/devices/${deviceId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isSharedScale: !current }),
    });
    if (res.ok) {
      setMsg(!current ? "Balança marcada como compartilhada." : "Balança definida como individual.");
      await onReload();
    }
  }

  async function handleDisconnectDevice(deviceId: string) {
    const res = await fetch(`/api/student/body-evolution/devices/${deviceId}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setMsg("Dispositivo desconectado (histórico preservado).");
      await onReload();
    }
  }

  async function handleWithingsConnect() {
    setErr(null);
    const res = await fetch("/api/student/body-evolution/integrations/withings/connect");
    const json = (await res.json().catch(() => ({}))) as {
      authorizationUrl?: string;
      error?: string;
    };
    if (!res.ok || !json.authorizationUrl) {
      setErr(json.error ?? "Withings aguarda credenciais OAuth no servidor.");
      return;
    }
    window.location.href = json.authorizationUrl;
  }

  async function handleWithingsSync() {
    setErr(null);
    setMsg(null);
    const res = await fetch("/api/student/body-evolution/integrations/withings/sync", {
      method: "POST",
    });
    const json = (await res.json().catch(() => ({}))) as {
      recordsCreated?: number;
      recordsDeduplicated?: number;
      error?: string;
    };
    if (!res.ok) {
      setErr(json.error ?? "Falha ao sincronizar Withings.");
      return;
    }
    setMsg(
      `Sincronização concluída: ${json.recordsCreated ?? 0} novo(s), ${json.recordsDeduplicated ?? 0} deduplicado(s).`,
    );
    await onReload();
  }

  async function handleSaveSchedule(e: React.FormEvent) {
    e.preventDefault();
    setSavingSched(true);
    setErr(null);
    setMsg(null);
    try {
      const res = await fetch("/api/student/body-evolution/schedule", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enabled: schedEnabled,
          frequency,
          customIntervalDays:
            frequency === "CUSTOM" ? Math.max(1, Number(customDays) || 7) : null,
          daysOfWeek,
          timeOfDay,
          reminderEnabled,
          showHomeCard,
          homeCardMetricCodes: homeCardMetrics,
        }),
      });
      if (!res.ok) {
        setErr("Não foi possível salvar preferências.");
        return;
      }
      setMsg("Agenda de pesagem e preferências da Home atualizadas!");
      await onReload();
    } finally {
      setSavingSched(false);
    }
  }

  async function savePermission(
    targetType: "TRAINER" | "NUTRITIONIST",
    targetId: string,
    categories: string[],
  ) {
    const res = await fetch("/api/student/body-evolution/permissions", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        targetType,
        targetId,
        granted: categories.length > 0,
        allowedCategories: categories,
      }),
    });
    if (res.ok) {
      setMsg("Compartilhamento atualizado.");
      await onReload();
    } else {
      setErr("Não foi possível alterar o compartilhamento agora.");
    }
  }

  function toggleWeekday(d: number) {
    setDaysOfWeek((prev) =>
      prev.includes(d)
        ? prev.length > 1
          ? prev.filter((x) => x !== d)
          : prev
        : [...prev, d].sort(),
    );
  }

  function toggleHomeMetric(code: string) {
    setHomeCardMetrics((prev) =>
      prev.includes(code)
        ? prev.filter((c) => c !== code)
        : prev.length < 3
          ? [...prev, code]
          : prev,
    );
  }

  const withingsConn = data.integrations.find((i) => i.provider === "WITHINGS");

  return (
    <div className="space-y-4">
      {msg && (
        <div className="rounded-[12px] border border-[#CBEA77]/30 bg-[#CBEA77]/10 px-3 py-2 text-xs text-[#e8ff9c]">
          {msg}
        </div>
      )}
      {err && (
        <div className="rounded-[12px] border border-red-400/30 bg-red-500/10 px-3 py-2 text-xs text-red-200">
          {err}
        </div>
      )}

      {/* Bluetooth Direto */}
      <div className="rounded-[18px] border border-[#2D302D] bg-[#181A19] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-bold text-[#F5F5F5]">
            <Bluetooth className="h-4 w-4 text-[#CBEA77]" />
            Conectar balança Bluetooth
          </h3>
          <span
            className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${
              bleSupport.supported
                ? STATUS_META.CONNECTED.cls
                : STATUS_META.NOT_COMPATIBLE.cls
            }`}
          >
            {bleSupport.supported ? "Suportado" : "Limitado"}
          </span>
        </div>
        <p className="text-xs leading-relaxed text-[#A1A1AA]">{bleSupport.reasonPt}</p>
        {bleStatus && <p className="text-xs text-[#CBEA77]">{bleStatus}</p>}
        <button
          type="button"
          disabled={!bleSupport.supported || bleBusy}
          onClick={() => void handleConnectBle()}
          className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-full bg-[#CBEA77] text-xs font-bold text-[#0D0F0F] disabled:opacity-45"
        >
          <Bluetooth className="h-4 w-4" />
          {bleBusy ? "Aguardando leitura..." : "Conectar balança (GATT 0x181D / 0x181B)"}
        </button>
      </div>

      {/* Dispositivos conectados */}
      <div className="rounded-[18px] border border-[#2D302D] bg-[#181A19] p-4 space-y-3">
        <h3 className="text-sm font-bold text-[#F5F5F5]">Dispositivos conectados</h3>
        {data.devices.length === 0 ? (
          <p className="text-xs text-[#A1A1AA]">
            Nenhum dispositivo vinculado ainda. Você pode continuar registrando manualmente a qualquer momento.
          </p>
        ) : (
          <div className="space-y-2.5">
            {data.devices.map((dev) => {
              const st = STATUS_META[dev.status] ?? STATUS_META.DISCONNECTED;
              return (
                <div
                  key={dev.id}
                  className="rounded-[14px] border border-[#2D302D] bg-[#222422] p-3 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-[#F5F5F5]">{dev.name}</p>
                      <p className="text-[10px] text-[#A1A1AA]">
                        {dev.manufacturer}
                        {dev.model ? ` · ${dev.model}` : ""}
                      </p>
                    </div>
                    <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] ${st.cls}`}>
                      {st.label}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleToggleShared(dev.id, dev.isSharedScale)}
                      className="inline-flex items-center gap-1 rounded-full border border-[#2D302D] bg-[#181A19] px-2.5 py-1 text-[10px] text-[#D4D4D8]"
                    >
                      <Users className="h-3 w-3" />
                      {dev.isSharedScale ? "Compartilhada (confirma)" : "Individual"}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDisconnectDevice(dev.id)}
                      className="inline-flex items-center gap-1 rounded-full border border-red-400/30 bg-red-500/10 px-2.5 py-1 text-[10px] text-red-300"
                    >
                      <Trash2 className="h-3 w-3" />
                      Desconectar
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Integrações em nuvem & Plataformas */}
      <div className="rounded-[18px] border border-[#2D302D] bg-[#181A19] p-4 space-y-3">
        <h3 className="flex items-center gap-2 text-sm font-bold text-[#F5F5F5]">
          <Cloud className="h-4 w-4 text-[#CBEA77]" />
          Integrações em nuvem e saúde
        </h3>

        <div className="rounded-[14px] border border-[#2D302D] bg-[#222422] p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#F5F5F5]">Withings (OAuth 2.0)</span>
            <span
              className={`rounded-full border px-2 py-0.5 text-[10px] ${
                withingsConn?.hasActiveToken
                  ? STATUS_META.CONNECTED.cls
                  : STATUS_META.PERMISSION_PENDING.cls
              }`}
            >
              {withingsConn?.hasActiveToken
                ? "Conectado"
                : data.withingsConfigured
                  ? "Pronto para conectar"
                  : "Credenciais pendentes"}
            </span>
          </div>
          <p className="text-[11px] text-[#A1A1AA]">
            Conector oficial implementado (OAuth 2.0 + webhook + renovação de token).{" "}
            {data.withingsConfigured
              ? "Autorize sua conta para sincronizar automaticamente."
              : "Aguarda definição de WITHINGS_CLIENT_ID e WITHINGS_CLIENT_SECRET no servidor."}
          </p>
          <div className="flex flex-wrap gap-2">
            {withingsConn?.hasActiveToken ? (
              <button
                type="button"
                onClick={() => void handleWithingsSync()}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full bg-[#CBEA77] px-3 text-[11px] font-bold text-[#0D0F0F]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Sincronizar agora
              </button>
            ) : (
              <button
                type="button"
                disabled={!data.withingsConfigured}
                onClick={() => void handleWithingsConnect()}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-[#2D302D] bg-[#181A19] px-3 text-[11px] font-semibold text-[#F5F5F5] disabled:opacity-45"
              >
                Autorizar Withings
              </button>
            )}
          </div>
        </div>

        <div className="rounded-[14px] border border-[#2D302D] bg-[#222422] p-3 space-y-1.5 text-[11px]">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 font-semibold text-[#F5F5F5]">
              <Smartphone className="h-3.5 w-3.5 text-[#CBEA77]" />
              Apple HealthKit & Android Health Connect
            </span>
            <span className={`rounded-full border px-2 py-0.5 text-[10px] ${STATUS_META.IN_DEVELOPMENT.cls}`}>
              Camada nativa
            </span>
          </div>
          <p className="text-[#A1A1AA]">
            Por ser um PWA, o navegador não acessa HealthKit ou Health Connect diretamente. Os contratos de backend já estão prontos para conexão futura via Capacitor sem migrar o aplicativo atual.
          </p>
        </div>
      </div>

      {/* Agenda de pesagem & Preferências da Home */}
      <form
        onSubmit={handleSaveSchedule}
        className="rounded-[18px] border border-[#2D302D] bg-[#181A19] p-4 space-y-3"
      >
        <h3 className="flex items-center gap-2 text-sm font-bold text-[#F5F5F5]">
          <CalendarClock className="h-4 w-4 text-[#CBEA77]" />
          Agenda de pesagem e Home
        </h3>

        <label className="flex items-center justify-between rounded-[12px] bg-[#222422] px-3 py-2.5 text-xs">
          <span className="text-[#F5F5F5]">Ativar pesagem na Minha Rotina</span>
          <input
            type="checkbox"
            checked={schedEnabled}
            onChange={(e) => setSchedEnabled(e.target.checked)}
            className="h-4 w-4 accent-[#CBEA77]"
          />
        </label>

        {schedEnabled && (
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 gap-2">
              <select
                aria-label="Frequência de pesagem"
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as WeighingFrequency)}
                className="min-h-[40px] rounded-[10px] border border-[#2D302D] bg-[#222422] px-2.5 text-xs text-[#F5F5F5]"
              >
                <option value="DAILY">Diária</option>
                <option value="WEEKLY">Semanal</option>
                <option value="BIWEEKLY">Quinzenal</option>
                <option value="MONTHLY">Mensal</option>
                <option value="CUSTOM">Personalizada</option>
              </select>
              <input
                type="time"
                aria-label="Horário do lembrete"
                value={timeOfDay}
                onChange={(e) => setTimeOfDay(e.target.value)}
                className="min-h-[40px] rounded-[10px] border border-[#2D302D] bg-[#222422] px-2.5 text-xs text-[#F5F5F5]"
              />
            </div>

            {frequency === "CUSTOM" && (
              <label className="flex items-center gap-2 text-xs text-[#A1A1AA]">
                <span>A cada</span>
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={customDays}
                  onChange={(e) => setCustomDays(e.target.value)}
                  className="min-h-[36px] w-20 rounded-[10px] border border-[#2D302D] bg-[#222422] px-2 text-xs text-[#F5F5F5]"
                />
                <span>dias</span>
              </label>
            )}

            {(frequency === "WEEKLY" || frequency === "BIWEEKLY") && (
              <div className="flex flex-wrap gap-1.5">
                {WEEKDAY_LABELS.map((lbl, idx) => (
                  <button
                    key={lbl}
                    type="button"
                    onClick={() => toggleWeekday(idx)}
                    className={`min-h-[32px] rounded-full border px-2.5 text-[11px] ${
                      daysOfWeek.includes(idx)
                        ? "border-[#CBEA77] bg-[#CBEA77]/15 text-[#CBEA77]"
                        : "border-[#2D302D] bg-[#222422] text-[#A1A1AA]"
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            )}

            <label className="flex items-center justify-between rounded-[12px] bg-[#222422] px-3 py-2 text-xs">
              <span className="text-[#D4D4D8]">Receber lembrete neutro no app</span>
              <input
                type="checkbox"
                checked={reminderEnabled}
                onChange={(e) => setReminderEnabled(e.target.checked)}
                className="h-4 w-4 accent-[#CBEA77]"
              />
            </label>
          </div>
        )}

        <label className="flex items-center justify-between rounded-[12px] bg-[#222422] px-3 py-2.5 text-xs">
          <span className="text-[#F5F5F5]">Exibir card na página inicial</span>
          <input
            type="checkbox"
            checked={showHomeCard}
            onChange={(e) => setShowHomeCard(e.target.checked)}
            className="h-4 w-4 accent-[#CBEA77]"
          />
        </label>

        {showHomeCard && (
          <div className="space-y-1.5">
            <p className="text-[11px] text-[#A1A1AA]">
              Indicadores extras no card da Home (até 3, se disponíveis):
            </p>
            <div className="flex flex-wrap gap-1.5">
              {["body_fat_pct", "muscle_mass_kg", "lean_mass_kg", "body_water", "bmi"].map(
                (code) => {
                  const def = data.metricsCatalog.find((m) => m.code === code);
                  if (!def) return null;
                  const active = homeCardMetrics.includes(code);
                  return (
                    <button
                      key={code}
                      type="button"
                      onClick={() => toggleHomeMetric(code)}
                      className={`rounded-full border px-2.5 py-1 text-[10px] ${
                        active
                          ? "border-[#CBEA77] bg-[#CBEA77]/15 text-[#CBEA77]"
                          : "border-[#2D302D] bg-[#222422] text-[#A1A1AA]"
                      }`}
                    >
                      {def.namePt}
                    </button>
                  );
                },
              )}
            </div>
          </div>
        )}

        <button
          type="submit"
          disabled={savingSched}
          className="min-h-[42px] w-full rounded-full bg-[#CBEA77] text-xs font-bold text-[#0D0F0F] disabled:opacity-50"
        >
          {savingSched ? "Salvando..." : "Salvar preferências"}
        </button>
      </form>

      {/* Privacidade LGPD */}
      <div
        id="privacidade"
        className="scroll-mt-20 rounded-[18px] border border-[#2D302D] bg-[#181A19] p-4 space-y-3"
      >
        <h3 className="flex items-center gap-2 text-sm font-bold text-[#F5F5F5]">
          <Shield className="h-4 w-4 text-[#CBEA77]" />
          Privacidade e compartilhamento (LGPD)
        </h3>
        <p className="text-xs text-[#A1A1AA]">
          Seus dados começam bloqueados. Toque para liberar ou bloquear quando quiser. Liberar a
          composição também libera o peso. O sono só aparece nos check-ins que você compartilhar.
        </p>
        {data.permissions.length === 0 ? (
          <p className="text-xs text-[#A1A1AA]">
            Nenhum personal ou nutricionista vinculado no momento.
          </p>
        ) : (
          <div className="space-y-2">
            {data.permissions.map((p) => (
              <div
                key={`${p.targetType}:${p.targetId}`}
                className="space-y-2.5 rounded-[12px] bg-[#222422] px-3 py-2.5 text-xs"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold text-[#F5F5F5]">{p.name}</p>
                  <p className="text-[10px] text-[#A1A1AA]">
                    {p.targetType === "TRAINER" ? "Personal Trainer" : "Nutricionista"}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {SHARE_OPTIONS.filter((opt) => opt.hideFor !== p.targetType).map((opt) => {
                    const on = p.allowedCategories.includes(opt.category);
                    return (
                      <button
                        key={opt.category}
                        type="button"
                        aria-pressed={on}
                        aria-label={`${opt.label}: ${on ? "liberado" : "bloqueado"} para ${p.name}`}
                        onClick={() =>
                          void savePermission(
                            p.targetType,
                            p.targetId,
                            nextCategories(p.allowedCategories, opt.category),
                          )
                        }
                        className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full border px-3 text-xs font-semibold ${
                          on
                            ? "border-[#CBEA77]/40 bg-[#CBEA77]/15 text-[#CBEA77]"
                            : "border-white/15 bg-transparent text-[#A1A1AA]"
                        }`}
                      >
                        {on ? (
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
        <button
          type="button"
          onClick={async () => {
            const res = await fetch("/api/student/body-evolution/permissions?export=lgpd");
            if (!res.ok) {
              setErr("Não foi possível exportar seus dados agora.");
              return;
            }
            const blob = await res.blob();
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = "apexfit-dados-corporais-lgpd.json";
            a.click();
            URL.revokeObjectURL(url);
          }}
          className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-full border border-[#2D302D] bg-[#222422] text-xs font-medium text-[#F5F5F5]"
        >
          <Download className="h-3.5 w-3.5" />
          Exportar meus dados corporais (JSON)
        </button>
      </div>

      {/* Matriz de compatibilidade */}
      <details className="rounded-[18px] border border-[#2D302D] bg-[#181A19] p-4">
        <summary className="cursor-pointer text-sm font-bold text-[#F5F5F5]">
          Matriz de compatibilidade de balanças ({data.compatibilityMatrix.length})
        </summary>
        <div className="mt-3 space-y-2">
          {data.compatibilityMatrix.map((item) => {
            const st = STATUS_META[item.homologationStatus] ?? STATUS_META.IN_DEVELOPMENT;
            return (
              <div
                key={item.provider}
                className="rounded-[12px] border border-[#2D302D] bg-[#222422] p-3 text-[11px] space-y-1"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="font-semibold text-[#F5F5F5]">{item.manufacturer}</p>
                  <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[9px] ${st.cls}`}>
                    {st.label}
                  </span>
                </div>
                <p className="text-[#A1A1AA]">{item.modelsExample}</p>
                <p className="text-[#D4D4D8]">{item.statusLabelPt}</p>
                <p className="text-[10px] text-[#A1A1AA]">{item.limitations}</p>
              </div>
            );
          })}
        </div>
      </details>
    </div>
  );
}
