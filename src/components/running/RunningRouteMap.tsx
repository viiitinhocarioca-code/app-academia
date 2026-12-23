"use client";

import React, { useState } from "react";
import { Crosshair, Lock, MapPin, Minus, Plus, RefreshCw } from "lucide-react";
import {
  buildPrivacySafeSharedRoute,
  type FilteredRoutePoint,
} from "@/modules/running/gps-engine";

/**
 * Renderizador SVG próprio e leve para percurso GPS real sem custos de API de mapas paga.
 * Suporta zoom, centralizar, retry de sinal e ocultação de início/fim sem alterar distância original.
 */
export function RunningRouteMap({
  points,
  isPrivate = true,
  hideStartEndOnPreview = false,
  dataQualityFlag = "COMPLETE",
  gpsStatusMessage,
  onRetryGps,
}: {
  points: FilteredRoutePoint[];
  isPrivate?: boolean;
  hideStartEndOnPreview?: boolean;
  dataQualityFlag?: string;
  gpsStatusMessage?: string;
  onRetryGps?: () => void;
}) {
  const [zoom, setZoom] = useState(1);

  const safeView = hideStartEndOnPreview
    ? buildPrivacySafeSharedRoute(points, 200)
    : {
        visiblePoints: points,
        originalDistanceMeters:
          points.length > 0 ? points[points.length - 1].cumulativeMeters : 0,
        trimmedStartAndEnd: false,
      };

  const drawPoints = safeView.visiblePoints;

  if (drawPoints.length < 2) {
    return (
      <div className="flex flex-col items-center justify-center rounded-[22px] bg-[#20281D] px-5 py-10 text-center">
        <MapPin className="mb-3 h-7 w-7 text-[#D0ED83]" aria-hidden="true" />
        <p className="text-[15px] font-semibold text-[#F4F5F1]">
          {points.length === 0
            ? "Sem pontos GPS registrados"
            : hideStartEndOnPreview
              ? "Trecho protegido pela privacidade"
              : "Aguardando sinal GPS estável"}
        </p>
        <p className="mt-1.5 max-w-xs text-[12px] leading-relaxed text-[#A6AFA8]">
          {gpsStatusMessage ||
            "Coordenadas não são inventadas ou estimadas quando o sinal GPS está indisponível."}
        </p>
        {onRetryGps && (
          <button
            type="button"
            onClick={onRetryGps}
            className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#D0ED83] px-5 text-[13px] font-semibold text-[#111510]"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Tentar novamente
          </button>
        )}
      </div>
    );
  }

  const lats = drawPoints.map((p) => p.latitude);
  const lngs = drawPoints.map((p) => p.longitude);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);

  const width = 320;
  const height = 220;
  const pad = 24;
  const latSpan = Math.max(0.0002, maxLat - minLat);
  const lngSpan = Math.max(0.0002, maxLng - minLng);

  const toXY = (p: FilteredRoutePoint) => {
    const x = pad + ((p.longitude - minLng) / lngSpan) * (width - pad * 2);
    const y = height - pad - ((p.latitude - minLat) / latSpan) * (height - pad * 2);
    return { x, y, gapBefore: Boolean(p.gapBeforePoint) };
  };

  const mapped = drawPoints.map(toXY);
  const segments: Array<Array<{ x: number; y: number }>> = [];
  let currentSeg: Array<{ x: number; y: number }> = [];
  for (const pt of mapped) {
    if (pt.gapBefore && currentSeg.length > 0) {
      segments.push(currentSeg);
      currentSeg = [pt];
    } else {
      currentSeg.push(pt);
    }
  }
  if (currentSeg.length > 0) segments.push(currentSeg);

  const startPt = mapped[0];
  const endPt = mapped[mapped.length - 1];

  const vbW = width / zoom;
  const vbH = height / zoom;
  const cx = (startPt.x + endPt.x) / 2;
  const cy = (startPt.y + endPt.y) / 2;
  const vbX = Math.max(0, Math.min(width - vbW, cx - vbW / 2));
  const vbY = Math.max(0, Math.min(height - vbH, cy - vbH / 2));

  return (
    <div className="space-y-2.5 rounded-[22px] bg-[#20281D] p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
        <div className="flex items-center gap-1.5 text-[#F4F5F1]">
          <Lock className="h-3.5 w-3.5 text-[#D0ED83]" aria-hidden="true" />
          <span>{isPrivate ? "Percurso privado" : "Compartilhamento ativo"}</span>
        </div>
        <span className="text-[11px] font-medium text-[#A6AFA8]">
          {dataQualityFlag === "COMPLETE"
            ? `${drawPoints.length} pts GPS`
            : "Sinal parcial"}
        </span>
      </div>

      <div className="relative overflow-hidden rounded-[16px] bg-[#111510]">
        <svg
          viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`}
          className="h-56 w-full"
          role="img"
          aria-label="Mapa do percurso registrado por GPS"
        >
          <line x1="0" y1={height / 2} x2={width} y2={height / 2} stroke="rgba(255,255,255,0.05)" />
          <line x1={width / 2} y1="0" x2={width / 2} y2={height} stroke="rgba(255,255,255,0.05)" />

          {segments.map((seg, idx) => (
            <polyline
              key={idx}
              fill="none"
              stroke="#D0ED83"
              strokeWidth={3.5 / Math.sqrt(zoom)}
              strokeLinecap="round"
              strokeLinejoin="round"
              points={seg.map((p) => `${p.x},${p.y}`).join(" ")}
            />
          ))}

          <circle
            cx={startPt.x}
            cy={startPt.y}
            r={5.5 / Math.sqrt(zoom)}
            fill="#34d399"
            stroke="#111510"
            strokeWidth={2 / Math.sqrt(zoom)}
          />
          <circle
            cx={endPt.x}
            cy={endPt.y}
            r={6 / Math.sqrt(zoom)}
            fill="#D0ED83"
            stroke="#111510"
            strokeWidth={2 / Math.sqrt(zoom)}
          />
        </svg>

        <div className="absolute bottom-2.5 right-2.5 flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(3, Number((z + 0.5).toFixed(1))))}
            aria-label="Aproximar mapa"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#20281D]/95 text-[#F4F5F1] shadow-md"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(1, Number((z - 0.5).toFixed(1))))}
            aria-label="Afastar mapa"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#20281D]/95 text-[#F4F5F1] shadow-md"
          >
            <Minus className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setZoom(1)}
            aria-label="Centralizar percurso"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#20281D]/95 text-[#D0ED83] shadow-md"
          >
            <Crosshair className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#A6AFA8]">
        <span>
          Distância preservada:{" "}
          <strong className="font-semibold tabular-nums text-[#F4F5F1]">
            {(safeView.originalDistanceMeters / 1000).toFixed(2).replace(".", ",")} km
          </strong>
        </span>
        {hideStartEndOnPreview && (
          <span className="text-[#D0ED83]">Início e fim ocultos (200 m)</span>
        )}
      </div>
    </div>
  );
}
