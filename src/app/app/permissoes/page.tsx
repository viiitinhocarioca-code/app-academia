"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Bell,
  Bluetooth,
  Camera,
  FolderOpen,
  MapPin,
  RefreshCw,
  Shield,
  Smartphone,
} from "lucide-react";
import { StudentShell } from "@/components/layout/StudentShell";
import { Badge, Button, Card } from "@/components/ui/primitives";

type PermState = "granted" | "denied" | "prompt" | "unsupported" | "on-demand";

interface PermissionCheckResult {
  notifications: PermState;
  geolocation: PermState;
  camera: PermState;
  gallery: PermState;
  pwaInstalled: boolean;
  serviceWorkerActive: boolean;
  vibrationSupported: boolean;
  wakeLockSupported: boolean;
  bluetoothSupported: boolean;
}

const INITIAL_STATE: PermissionCheckResult = {
  notifications: "unsupported",
  geolocation: "unsupported",
  camera: "unsupported",
  gallery: "on-demand",
  pwaInstalled: false,
  serviceWorkerActive: false,
  vibrationSupported: false,
  wakeLockSupported: false,
  bluetoothSupported: false,
};

function badgeToneFor(state: PermState): "success" | "danger" | "warning" | "neutral" {
  if (state === "granted") return "success";
  if (state === "denied") return "danger";
  if (state === "prompt") return "warning";
  return "neutral";
}

function labelFor(state: PermState): string {
  switch (state) {
    case "granted":
      return "Permitida";
    case "denied":
      return "Bloqueada no sistema";
    case "prompt":
      return "Aguardando solicitação";
    case "on-demand":
      return "Sob demanda (seletor nativo)";
    default:
      return "Indisponível neste navegador";
  }
}

export default function PermissionsCenterPage() {
  const [perms, setPerms] = useState<PermissionCheckResult>(INITIAL_STATE);
  const [feedback, setFeedback] = useState<string | null>(null);

  const inspectPermissions = useCallback(async () => {
    if (typeof window === "undefined") return;

    let notif: PermState = "unsupported";
    if ("Notification" in window) {
      notif = Notification.permission as PermState;
    }

    const queryPerm = async (name: PermissionName): Promise<PermState | null> => {
      if (!navigator.permissions?.query) return null;
      try {
        const res = await navigator.permissions.query({ name });
        return res.state as PermState;
      } catch {
        return null;
      }
    };

    const [geoPerm, camPerm] = await Promise.all([
      queryPerm("geolocation"),
      queryPerm("camera" as PermissionName),
    ]);

    const geolocation: PermState =
      geoPerm ?? ("geolocation" in navigator ? "prompt" : "unsupported");
    const camera: PermState =
      camPerm ??
      (typeof navigator.mediaDevices?.getUserMedia === "function"
        ? "prompt"
        : "unsupported");

    const pwaInstalled =
      window.matchMedia("(display-mode: standalone)").matches ||
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone);

    let serviceWorkerActive = false;
    if ("serviceWorker" in navigator) {
      try {
        const reg = await navigator.serviceWorker.getRegistration();
        serviceWorkerActive = Boolean(reg?.active);
      } catch {
        serviceWorkerActive = false;
      }
    }

    setPerms({
      notifications: notif,
      geolocation,
      camera,
      gallery: "on-demand",
      pwaInstalled,
      serviceWorkerActive,
      vibrationSupported: typeof navigator.vibrate === "function",
      wakeLockSupported: typeof navigator !== "undefined" && "wakeLock" in navigator,
      bluetoothSupported:
        typeof navigator !== "undefined" &&
        "bluetooth" in navigator,
    });
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void inspectPermissions();
    }, 0);
    return () => window.clearTimeout(id);
  }, [inspectPermissions]);

  async function requestNotificationPermission() {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setFeedback("API de notificações não suportada neste navegador.");
      return;
    }
    try {
      const result = await Notification.requestPermission();
      await inspectPermissions();
      setFeedback(
        result === "granted"
          ? "Permissão de notificações concedida!"
          : result === "denied"
            ? "Permissão negada. Para reativar, acesse os ajustes do navegador/sistema."
            : "Solicitação adiada pelo usuário.",
      );
    } catch {
      setFeedback("Não foi possível solicitar permissão de notificações agora.");
    }
  }

  return (
    <StudentShell
      header={
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/app/perfil"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-[#171717] text-[#F5F5F5]"
              aria-label="Voltar ao perfil"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <h1 className="text-base font-semibold text-[#F5F5F5]">
                Central de Permissões
              </h1>
              <p className="text-xs text-[#A1A1AA]">
                Estado real e finalidade dos recursos do dispositivo
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void inspectPermissions()}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-[#171717] text-[#F5F5F5]"
            aria-label="Reverificar permissões"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      }
    >
      <div className="space-y-4 py-2">
        {feedback && (
          <Card className="border-[#CDFA48]/30 bg-[#CDFA48]/10 py-2.5 text-xs text-[#e8ff9c]">
            {feedback}
          </Card>
        )}

        <Card className="border-white/10 bg-[#141414] py-3 text-xs text-[#A1A1AA]">
          <div className="flex items-start gap-2.5">
            <Shield className="mt-0.5 h-4 w-4 shrink-0 text-[#CDFA48]" />
            <p>
              Esta central consulta apenas o estado real retornado pelo navegador e pelo sistema operacional. Nenhuma permissão é contornada ou simulada.
            </p>
          </div>
        </Card>

        {/* Notificações */}
        <Card className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Bell className="h-4 w-4 text-[#CDFA48]" />
              <h2 className="text-sm font-semibold text-[#F5F5F5]">Notificações</h2>
            </div>
            <Badge tone={badgeToneFor(perms.notifications)}>
              {labelFor(perms.notifications)}
            </Badge>
          </div>
          <p className="text-xs text-[#A1A1AA]">
            Usada para avisar sobre novas fichas, metas de corrida, avaliações agendadas e lembretes de hidratação conforme suas preferências.
          </p>
          {perms.notifications === "prompt" && (
            <Button
              type="button"
              variant="secondary"
              onClick={() => void requestNotificationPermission()}
            >
              Solicitar permissão agora
            </Button>
          )}
          {perms.notifications === "denied" && (
            <p className="rounded-xl bg-[#202020] p-2.5 text-[11px] text-[#D4D4D8]">
              Como habilitar: no Android/Chrome toque no cadeado na barra de endereço → Permissões → Notificações. No iOS (16.4+), instale na Tela de Início e ajuste em Ajustes → ApexFit → Notificações.
            </p>
          )}
        </Card>

        {/* Localização */}
        <Card className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <MapPin className="h-4 w-4 text-[#CDFA48]" />
              <h2 className="text-sm font-semibold text-[#F5F5F5]">
                Localização (GPS)
              </h2>
            </div>
            <Badge tone={badgeToneFor(perms.geolocation)}>
              {labelFor(perms.geolocation)}
            </Badge>
          </div>
          <p className="text-xs text-[#A1A1AA]">
            Preparada para futuras etapas de corrida ao ar livre com GPS em segundo plano. Atualmente suas corridas funcionam sem coleta de GPS (cronômetro real e registro manual).
          </p>
          {perms.geolocation === "denied" && (
            <p className="rounded-xl bg-[#202020] p-2.5 text-[11px] text-[#D4D4D8]">
              Como habilitar: Ajustes do celular → Privacidade → Serviços de Localização → navegador/ApexFit.
            </p>
          )}
        </Card>

        {/* Câmera */}
        <Card className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Camera className="h-4 w-4 text-[#CDFA48]" />
              <h2 className="text-sm font-semibold text-[#F5F5F5]">Câmera</h2>
            </div>
            <Badge tone={badgeToneFor(perms.camera)}>
              {labelFor(perms.camera)}
            </Badge>
          </div>
          <p className="text-xs text-[#A1A1AA]">
            Solicitada apenas quando você optar por capturar foto de perfil, avaliação física ou mídia personalizada, sem acesso contínuo em segundo plano.
          </p>
        </Card>

        {/* Galeria / Arquivos */}
        <Card className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <FolderOpen className="h-4 w-4 text-[#CDFA48]" />
              <h2 className="text-sm font-semibold text-[#F5F5F5]">
                Galeria e Arquivos
              </h2>
            </div>
            <Badge tone="neutral">{labelFor(perms.gallery)}</Badge>
          </div>
          <p className="text-xs text-[#A1A1AA]">
            Em aplicativos web/PWA, o sistema operacional abre o seletor nativo sob demanda apenas no momento em que você seleciona uma imagem — sem acesso amplo à sua galeria.
          </p>
        </Card>

        {/* Bluetooth (Balanças Inteligentes) */}
        <Card className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Bluetooth className="h-4 w-4 text-[#CDFA48]" />
              <h2 className="text-sm font-semibold text-[#F5F5F5]">
                Bluetooth Low Energy (Balanças)
              </h2>
            </div>
            <Badge tone={perms.bluetoothSupported ? "success" : "neutral"}>
              {perms.bluetoothSupported ? "Suportado" : "Indisponível"}
            </Badge>
          </div>
          <p className="text-xs text-[#A1A1AA]">
            Utilizado opcionalmente na aba Dispositivos de Evolução Corporal para leitura direta de balanças compatíveis com os serviços GATT 0x181D e 0x181B.
          </p>
          {!perms.bluetoothSupported && (
            <p className="rounded-xl bg-[#202020] p-2.5 text-[11px] text-[#D4D4D8]">
              O Safari/PWA no iOS e o Firefox não suportam Web Bluetooth diretamente. Nesses dispositivos, utilize registro manual ou integrações em nuvem (quando habilitadas).
            </p>
          )}
        </Card>

        {/* Recursos do PWA */}
        <Card className="space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#F5F5F5]">
            <Smartphone className="h-4 w-4 text-[#CDFA48]" />
            Recursos suportados pelo dispositivo
          </div>
          <div className="grid grid-cols-1 gap-2 pt-1 text-xs sm:grid-cols-3">
            <div className="rounded-xl bg-[#202020] p-2.5">
              <p className="text-[#A1A1AA]">Modo App (PWA)</p>
              <p className="mt-0.5 font-semibold text-white">
                {perms.pwaInstalled ? "Instalado (Standalone)" : "Navegador Web"}
              </p>
            </div>
            <div className="rounded-xl bg-[#202020] p-2.5">
              <p className="text-[#A1A1AA]">Service Worker</p>
              <p className="mt-0.5 font-semibold text-white">
                {perms.serviceWorkerActive ? "Ativo (Cache v3)" : "Inativo / Dev"}
              </p>
            </div>
            <div className="rounded-xl bg-[#202020] p-2.5">
              <p className="text-[#A1A1AA]">Vibração (Cronômetro)</p>
              <p className="mt-0.5 font-semibold text-white">
                {perms.vibrationSupported
                  ? "API disponível (Android)"
                  : "Limitado / iOS Safari"}
              </p>
            </div>
            <div className="rounded-xl bg-[#202020] p-2.5 sm:col-span-3">
              <p className="text-[#A1A1AA]">Manter Tela Ativa (Screen Wake Lock API)</p>
              <p className="mt-0.5 font-semibold text-white">
                {perms.wakeLockSupported
                  ? "Suportado neste navegador durante treinos e corridas em primeiro plano"
                  : "Não suportado neste navegador; configure o bloqueio de tela do aparelho"}
              </p>
            </div>
          </div>
        </Card>
        <ClinicConsent />
      </div>
    </StudentShell>
  );
}

type RecordChoice = { source: string; recordId: string; label: string; enabled: boolean };
const endpoint = "/api/student/clinic-records";

function ClinicConsent() {
  const [clinics, setClinics] = useState<{id:string;name:string;slug:string}[]>([]);
  const [org, setOrg] = useState("");
  const [records, setRecords] = useState<RecordChoice[]>([]);
  const [notes,setNotes] = useState<{id:string;title?:string;body:string;updatedAt:string;author:{name:string}}[]>([]);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch(endpoint, { signal: controller.signal })
      .then(async r => {
        if (!r.ok) throw new Error();
        setClinics((await r.json()).clinics);
      })
      .catch(() => { if (!controller.signal.aborted) setError("Não foi possível consultar seus vínculos."); });
    return () => controller.abort();
  }, []);

  async function load(organizationId: string) {
    setOrg(organizationId);
    setPending(true);
    setRecords([]);
    setNotes([]);
    setError("");
    try {
      if (!organizationId) return;
      const r = await fetch(endpoint + "?organizationId=" + encodeURIComponent(organizationId));
      if (!r.ok) throw new Error();
      const data=await r.json();
      setRecords(data.items);
      setNotes(data.notes);
    } catch {
      setError("Falha ao consultar registros. Selecione a clínica novamente.");
    } finally {
      setPending(false);
    }
  }

  async function toggle(item: RecordChoice) {
    setError("");
    setPending(true);
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ organizationId: org, source: item.source, recordId: item.recordId, enabled: !item.enabled }),
      });
      if (!response.ok) throw new Error();
      await load(org);
    } catch {
      setError("Não foi possível confirmar a alteração. Verifique novamente antes de repetir.");
    } finally {
      setPending(false);
    }
  }

  if (!clinics.length && !error) return null;
  return <Card padding="lg" className="space-y-3 text-sm">
    <h2 className="font-semibold">Compartilhamento com clínicas</h2>
    <p className="text-xs text-[#A1A1AA]">Escolha os registros do seu acompanhamento que os profissionais autorizados da clínica poderão consultar. Cada autorização vale até a revogação e inclui atualizações do registro.</p>
    <select className="w-full rounded-xl bg-[#202020] p-3" aria-label="Clínica" value={org} disabled={pending} onChange={e => void load(e.target.value)}>
      <option value="">Escolha a clínica</option>
      {clinics.map(c => <option key={c.id} value={c.id}>{c.name} · {c.slug}</option>)}
    </select>
    {pending && <p role="status">Atualizando…</p>}
    {org && !pending && !error && <details>
      <summary className="cursor-pointer py-3 text-[#CDFA48]">Orientações da equipe ({notes.length})</summary>
      {!notes.length && <p>Nenhuma orientação compartilhada.</p>}
      {notes.map(n=><article key={n.id} className="border-t border-white/10 py-3">
        <h3 className="font-semibold">{n.title || n.author.name}</h3>
        <p className="text-xs text-neutral-400">{n.author.name} · {new Date(n.updatedAt).toLocaleString("pt-BR")}</p>
        <p className="mt-2 whitespace-pre-wrap break-words">{n.body}</p>
      </article>)}
    </details>}
    {error && <p role="alert" className="text-red-300">{error}</p>}
    {org && !pending && !error && !records.length && <p>Nenhum registro disponível.</p>}
    {org && records.length > 0 && <details>
      <summary className="cursor-pointer py-3 text-[#CDFA48]">Registros recentes e autorizações ({records.filter(i => i.enabled).length} ativas)</summary>
      {records.map(i => <div key={i.source+i.recordId} className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 py-2">
        <span>{i.label}</span>
        <button type="button" className="rounded-lg bg-[#202020] px-3 py-3 text-[#CDFA48]" disabled={pending} onClick={() => void toggle(i)}>{i.enabled ? "Revogar" : "Autorizar"}</button>
      </div>)}
    </details>}
  </Card>;
}
