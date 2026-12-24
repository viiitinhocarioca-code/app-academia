"use client";

import { useState } from "react";
import {
  Check,
  Copy,
  ExternalLink,
  RotateCcw,
  Smartphone,
  Tablet,
} from "lucide-react";

const DEVICES = [
  { id: "iphone15", label: "iPhone 15 Pro", w: 390, h: 844, kind: "phone" as const },
  { id: "compact", label: "320px", w: 320, h: 680, kind: "phone" as const },
  { id: "se", label: "iPhone SE", w: 375, h: 667, kind: "phone" as const },
  { id: "pixel", label: "Android Pixel", w: 412, h: 915, kind: "phone" as const },
  { id: "plus", label: "iPhone Plus", w: 430, h: 932, kind: "phone" as const },
  { id: "tablet", label: "Tablet", w: 768, h: 1024, kind: "tablet" as const },
];

const ROUTES = [
  { path: "/app", label: "Início" },
  { path: "/app/rotina", label: "Minha rotina" },
  { path: "/app/treinos", label: "Treinos" },
  { path: "/app/alimentacao", label: "Alimentação" },
  { path: "/app/evolucao-corporal", label: "Evolução Corporal" },
  { path: "/app/forca", label: "Força" },
  { path: "/app/notificacoes", label: "Avisos" },
  { path: "/app/hidratacao", label: "Hidratação" },
  { path: "/app/corrida", label: "Corrida" },
  { path: "/login", label: "Login" },
  { path: "/personal", label: "Personal" },
  { path: "/nutri", label: "Nutri" },
];

const SCALES = [0.75, 0.85, 1] as const;

export function MobileSimulatorClient({ lanIp = "192.168.0.181" }: { lanIp?: string }) {
  const [deviceId, setDeviceId] = useState("iphone15");
  const [route, setRoute] = useState("/app/rotina");
  const [landscape, setLandscape] = useState(false);
  const [scale, setScale] = useState<(typeof SCALES)[number]>(0.85);
  const [reloadKey, setReloadKey] = useState(0);
  const [copied, setCopied] = useState<string | null>(null);

  const device = DEVICES.find((d) => d.id === deviceId) ?? DEVICES[0];
  const frameW = landscape ? device.h : device.w;
  const frameH = landscape ? device.w : device.h;
  const lanUrl = `http://${lanIp}:3000${route}`;

  async function copyText(key: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(key);
      window.setTimeout(() => setCopied(null), 1600);
    } catch {
      // ignore clipboard errors
    }
  }

  return (
    <div className="min-h-dvh bg-[#0B0D0C] text-[#F5F5F5]">
      <div className="mx-auto flex max-w-[1440px] flex-col gap-5 p-4 lg:flex-row lg:items-start lg:p-6">
        {/* Left Control Panel */}
        <aside className="w-full shrink-0 space-y-4 rounded-[20px] border border-[#2D302D] bg-[#141615] p-4 lg:w-[320px]">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#CBEA77]">
              Modo Desenvolvimento
            </p>
            <h1 className="mt-1 text-lg font-bold text-[#F5F5F5]">
              Simulador de Celular ApexFit
            </h1>
            <p className="mt-1 text-xs text-[#A1A1AA]">
              Interaja com o app real rodando ao vivo ou aponte a câmera do seu celular para o QR abaixo.
            </p>
          </div>

          {/* Route switcher */}
          <div className="space-y-2 border-t border-[#2D302D] pt-3">
            <p className="text-xs font-semibold text-[#E4E4E7]">Tela</p>
            <div className="flex flex-wrap gap-1.5">
              {ROUTES.map((item) => (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => setRoute(item.path)}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                    route === item.path
                      ? "bg-[#CBEA77] text-[#0D0F0F]"
                      : "border border-[#2D302D] bg-[#181A19] text-[#A1A1AA] hover:text-[#F5F5F5]"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* Device switcher */}
          <div className="space-y-2 border-t border-[#2D302D] pt-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-[#E4E4E7]">Aparelho</p>
              <button
                type="button"
                onClick={() => setLandscape((v) => !v)}
                className="rounded-full border border-[#2D302D] bg-[#181A19] px-2.5 py-1 text-[11px] font-medium text-[#D4D4D8] hover:bg-[#222422]"
              >
                {landscape ? "Paisagem" : "Retrato"}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {DEVICES.map((d) => {
                const Icon = d.kind === "tablet" ? Tablet : Smartphone;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setDeviceId(d.id)}
                    className={`flex items-center gap-1.5 rounded-[12px] border px-2.5 py-2 text-left text-xs transition-colors ${
                      deviceId === d.id
                        ? "border-[#CBEA77] bg-[#CBEA77]/15 text-[#CBEA77]"
                        : "border-[#2D302D] bg-[#181A19] text-[#A1A1AA] hover:text-[#F5F5F5]"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate font-medium">{d.label}</span>
                  </button>
                );
              })}
            </div>
            <div className="flex items-center justify-between pt-1 text-xs">
              <span className="text-[#A1A1AA]">
                Zoom ({frameW}×{frameH}px)
              </span>
              <div className="flex gap-1">
                {SCALES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setScale(s)}
                    className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                      scale === s
                        ? "bg-[#CBEA77] text-[#0D0F0F]"
                        : "bg-[#222422] text-[#A1A1AA]"
                    }`}
                  >
                    {Math.round(s * 100)}%
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="flex gap-2 border-t border-[#2D302D] pt-3">
            <button
              type="button"
              onClick={() => setReloadKey((k) => k + 1)}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-full border border-[#2D302D] bg-[#181A19] px-3 py-2 text-xs font-semibold text-[#F5F5F5] hover:bg-[#222422]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Recarregar
            </button>
            <a
              href={route}
              target="_blank"
              rel="noreferrer"
              className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#CBEA77] px-3 py-2 text-xs font-bold text-[#0D0F0F] hover:bg-[#d6f189]"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Abrir aba
            </a>
          </div>

          {/* Real Phone Wi-Fi Access */}
          <div className="space-y-2.5 border-t border-[#2D302D] pt-3">
            <p className="text-xs font-semibold text-[#E4E4E7]">
              Abrir no celular real (mesmo Wi-Fi)
            </p>
            <div className="space-y-2 rounded-[14px] border border-[#2D302D] bg-[#181A19] p-3">
              <p className="text-[11px] text-[#A1A1AA]">
                Conecte o celular na mesma rede Wi-Fi deste PC e digite no navegador (Safari/Chrome):
              </p>
              <p className="break-all rounded-lg bg-[#0D0F0F] px-2.5 py-2 font-mono text-xs text-[#CBEA77]">
                {lanUrl}
              </p>
              <button
                type="button"
                onClick={() => void copyText("url", lanUrl)}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[#222422] px-3 py-1.5 text-xs font-semibold text-[#F5F5F5] hover:bg-[#2c302d]"
              >
                {copied === "url" ? (
                  <Check className="h-3.5 w-3.5 text-[#CBEA77]" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copied === "url" ? "Link copiado!" : "Copiar link do Wi-Fi"}
              </button>
            </div>
            <div className="rounded-[12px] border border-[#2D302D] bg-[#181A19] px-3 py-2 text-[11px] text-[#A1A1AA]">
              <p className="font-semibold text-[#E4E4E7]">Login aluno demo:</p>
              <p className="mt-0.5 font-mono">aluno1@academia.dev</p>
              <p className="font-mono">Aluno@123456</p>
            </div>
          </div>
        </aside>

        {/* Center Live Phone Frame */}
        <main className="flex min-w-0 flex-1 flex-col items-center justify-center overflow-auto py-2">
          <div
            className="origin-top transition-transform duration-200"
            style={{
              width: frameW + 24,
              height: frameH + 24,
              transform: `scale(${scale})`,
              marginBottom: `${Math.round((frameH + 24) * (scale - 1))}px`,
            }}
          >
            <div
              className="relative flex h-full w-full flex-col overflow-hidden rounded-[44px] border-[10px] border-[#262927] bg-[#0D0F0F] shadow-[0_30px_80px_rgba(0,0,0,0.75)]"
            >
              {/* Top dynamic island notch */}
              <div
                aria-hidden="true"
                className="pointer-events-none relative z-20 flex h-7 shrink-0 items-center justify-center bg-[#0D0F0F]"
              >
                <div className="h-4 w-24 rounded-full bg-[#000000]" />
              </div>

              <iframe
                key={`${route}-${reloadKey}`}
                src={route}
                title={`Simulador ${device.label} — ${route}`}
                className="h-full w-full flex-1 border-0 bg-[#0D0F0F]"
              />
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
