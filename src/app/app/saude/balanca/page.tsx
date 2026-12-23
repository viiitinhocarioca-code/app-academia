"use client";

import { useRef, useState } from "react";
import { Bluetooth, Scale } from "lucide-react";
import { Card, DisclaimerFooter, Notice, PrimaryButton, SaudeShell, SecondaryButton, TextInput, UnitInput, api, parseDecimal } from "@/components/saude/ui";
import { BLE_WEIGHT_MEASUREMENT_CHAR, BLE_WEIGHT_SCALE_SERVICE, parseWeightScaleMeasurement } from "@/modules/body-evolution/ble/parser";
import { isStable, netWeight, progressToTarget } from "@/modules/saude/scale";

interface BleChar { startNotifications(): Promise<unknown>; addEventListener(t: string, f: (e: Event) => void): void; value: DataView | null }
interface BleDevice { name?: string; gatt?: { connect(): Promise<{ getPrimaryService(s: number): Promise<{ getCharacteristic(c: number): Promise<BleChar> }>; disconnect(): void; connected: boolean }> }; addEventListener(t: string, f: () => void): void }

/**
 * Pesagem de alimento com balança Bluetooth (perfil padrão Weight Scale 0x181D, Web Bluetooth —
 * Chrome/Edge no Android e computador; Safari/iPhone não suportam). Balanças com protocolo
 * proprietário não são compatíveis. Registro manual sempre disponível.
 */
export default function BalancaPage() {
  const [food, setFood] = useState("");
  const [target, setTarget] = useState("");
  const [readings, setReadings] = useState<number[]>([]);
  const [tare, setTare] = useState(0);
  const [device, setDevice] = useState<string | null>(null);
  const [status, setStatus] = useState<"idle" | "connecting" | "connected" | "disconnected">("idle");
  const [manual, setManual] = useState("");
  const [msg, setMsg] = useState<{ tone: "success" | "error" | "warning"; text: string } | null>(null);
  const devRef = useRef<BleDevice | null>(null);

  const supported = typeof navigator !== "undefined" && "bluetooth" in navigator;
  const current = readings.length ? netWeight(readings[readings.length - 1], tare) : 0;
  const stable = isStable(readings);
  const targetG = parseDecimal(target);
  const prog = progressToTarget(current, targetG && !Number.isNaN(targetG) ? targetG : null);

  async function connect() {
    setMsg(null);
    setStatus("connecting");
    try {
      const bt = (navigator as unknown as { bluetooth: { requestDevice(o: unknown): Promise<BleDevice> } }).bluetooth;
      const dev = await bt.requestDevice({ filters: [{ services: [BLE_WEIGHT_SCALE_SERVICE] }] });
      devRef.current = dev;
      dev.addEventListener("gattserverdisconnected", () => setStatus("disconnected"));
      const server = await dev.gatt!.connect();
      const ch = await (await server.getPrimaryService(BLE_WEIGHT_SCALE_SERVICE)).getCharacteristic(BLE_WEIGHT_MEASUREMENT_CHAR);
      ch.addEventListener("characteristicvaluechanged", (e) => {
        const v = (e.target as unknown as BleChar).value;
        if (!v) return;
        try {
          const g = Number((parseWeightScaleMeasurement(v).weightKg * 1000).toFixed(1));
          setReadings((r) => [...r.slice(-19), g]);
        } catch {
          /* leitura inválida ignorada */
        }
      });
      await ch.startNotifications();
      setDevice(dev.name ?? "Balança Bluetooth");
      setStatus("connected");
    } catch (e) {
      setStatus("idle");
      setMsg({ tone: "error", text: (e as Error).name === "NotFoundError" ? "Nenhuma balança compatível selecionada." : "Não foi possível conectar. A balança precisa seguir o padrão Bluetooth Weight Scale." });
    }
  }

  async function save(grams: number, isManual: boolean) {
    if (!food.trim()) return setMsg({ tone: "error", text: "Informe o alimento." });
    try {
      await api("pesagem-alimento", {
        method: "POST",
        json: { grams, foodName: food.trim(), mealPlanMealId: null, prescribedGrams: targetG && !Number.isNaN(targetG) ? targetG : null, device: isManual ? null : device, manual: isManual },
      });
      setMsg({ tone: "success", text: `${grams.toLocaleString("pt-BR")} g de ${food} registrados como consumidos.` });
    } catch (e) {
      setMsg({ tone: "error", text: (e as Error).message });
    }
  }

  return (
    <SaudeShell title="Balança nutricional" subtitle="Pese o alimento autorizado" active="inicio" back="/app/saude/nutricao">
      <Card className="space-y-3">
        <TextInput label="Alimento (do seu plano)" value={food} onChange={(e) => setFood(e.target.value)} placeholder="Ex.: Arroz" />
        <UnitInput label="Quantidade prescrita" unit="g" value={target} onChange={setTarget} hint="Como está no seu plano alimentar" />
      </Card>

      <Card className="space-y-3 text-center">
        <p className="flex items-center justify-center gap-2 text-[14px] text-[#A7ADA7]">
          <Bluetooth className="h-4 w-4" aria-hidden="true" />
          {status === "connected" ? `${device} conectada` : status === "disconnected" ? "Balança desconectada" : "Sem balança conectada"}
        </p>
        <p className="text-[48px] font-bold tabular-nums text-[#F3F5F1]" aria-live="polite">
          {current.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} g
        </p>
        <p className={`text-[13px] font-semibold ${stable ? "text-[#CDEF7F]" : "text-amber-200"}`}>{readings.length === 0 ? "Aguardando leitura" : stable ? "Leitura estável" : "Estabilizando…"}</p>
        {prog.percent !== null && (
          <>
            <div className="h-3 rounded-full bg-[#2C322E]" role="progressbar" aria-valuenow={prog.percent} aria-valuemin={0} aria-valuemax={100} aria-label="Em relação à quantidade prescrita">
              <div className="h-3 rounded-full bg-[#CDEF7F] transition-all" style={{ width: `${Math.min(100, prog.percent)}%` }} />
            </div>
            <p className="text-[14px] text-[#A7ADA7]">
              Prescrito: {targetG?.toLocaleString("pt-BR")} g · {prog.remainingG ? `faltam ${prog.remainingG.toLocaleString("pt-BR")} g` : prog.exceededG ? `${prog.exceededG.toLocaleString("pt-BR")} g acima do prescrito` : "quantidade prescrita atingida"}
            </p>
          </>
        )}
        {!supported ? (
          <Notice tone="warning">Este navegador não tem Bluetooth web (iPhone/Safari não suporta). Use o registro manual abaixo.</Notice>
        ) : status !== "connected" ? (
          <PrimaryButton onClick={connect} loading={status === "connecting"}>
            {status === "disconnected" ? "Reconectar balança" : "Conectar balança"}
          </PrimaryButton>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <SecondaryButton onClick={() => setTare(readings[readings.length - 1] ?? 0)}>Tara (zerar recipiente)</SecondaryButton>
            <PrimaryButton onClick={() => save(current, false)} disabled={!stable || current <= 0}>Confirmar peso</PrimaryButton>
          </div>
        )}
        {tare > 0 && <p className="text-[12px] text-[#A7ADA7]">Tara aplicada: {tare.toLocaleString("pt-BR")} g</p>}
      </Card>

      <Card className="space-y-2">
        <p className="flex items-center gap-2 text-[16px] font-bold text-[#F3F5F1]"><Scale className="h-5 w-5 text-[#CDEF7F]" aria-hidden="true" /> Registro manual</p>
        <UnitInput label="Peso consumido" unit="g" value={manual} onChange={setManual} />
        <SecondaryButton className="w-full" onClick={() => { const g = parseDecimal(manual); if (g && !Number.isNaN(g) && g > 0) void save(g, true); }}>Registrar manualmente</SecondaryButton>
      </Card>
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      <DisclaimerFooter>A balança mede; ela não identifica o alimento e não altera o plano prescrito. Compatível apenas com balanças no padrão Bluetooth Weight Scale.</DisclaimerFooter>
    </SaudeShell>
  );
}
