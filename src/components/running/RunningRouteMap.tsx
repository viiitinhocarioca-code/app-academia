"use client";

import React from "react";
import { Lock, MapPin } from "lucide-react";
import { Badge } from "@/components/ui/primitives";
import {
  buildPrivacySafeSharedRoute,
  type FilteredRoutePoint,
} from "@/modules/running/gps-engine";

/**
 * Renderizador SVG próprio e leve para percurso GPS real sem custos de API de mapas paga.
 * Suporta ocultação de pontos inicial e final sem alterar a distância original registrada.
 */
export function RunningRouteMap({
  points,
  isPrivate = true,
  hideStartEndOnPreview = false,
  dataQualityFlag = "COMPLETE",
}: {
  points: FilteredRoutePoint[];
  isPrivate?: boolean;
  hideStartEndOnPreview?: boolean;
  dataQualityFlag?: string;
}) {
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
      <div className="flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-[#141414] px-4 py-10 text-center">
        <MapPin className="mb-2 h-6 w-6 text-[#CDFA48]" />
        <p className="text-sm font-semibold text-[#F5F5F5]">
          {points.length === 0
            ? "Sem pontos GPS registrados ainda"
            : hideStartEndOnPreview
              ? "Trecho ocultado pela zona de privacidade (início/fim protegidos)"
              : "Aguardando segundo ponto GPS válido..."}
        </p>
        <p className="mt-1 max-w-xs text-xs text-[#A1A1AA]">
          Coordenadas não são inventadas ou interpoladas quando o sinal GPS está indisponível ou em esteira.
        </p>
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
  const height = 200;
  const pad = 22;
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

  return (
    <div className="space-y-2 rounded-2xl border border-white/10 bg-[#121212] p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1.5 text-[#F5F5F5]">
          <Lock className="h-3.5 w-3.5 text-[#CDFA48]" />
          <span>{isPrivate ? "Percurso privado" : "Compartilhamento habilitado"}</span>
        </div>
        <Badge tone={dataQualityFlag === "COMPLETE" ? "success" : "warning"}>
          {dataQualityFlag === "COMPLETE"
            ? `${drawPoints.length} pts GPS`
            : "Sinal parcial (lacuna registrada)"}
        </Badge>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-52 w-full rounded-xl bg-[#090909]"
        role="img"
        aria-label="Mapa do percurso registrado por GPS"
      >
        {/* Grade discreta */}
        <line x1="0" y1="100" x2={width} y2="100" stroke="rgba(255,255,255,0.04)" />
        <line x1="160" y1="0" x2="160" y2={height} stroke="rgba(255,255,255,0.04)" />

        {segments.map((seg, idx) => (
          <polyline
            key={idx}
            fill="none"
            stroke="#CDFA48"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={seg.map((p) => `${p.x},${p.y}`).join(" ")}
          />
        ))}

        {/* Ponto inicial */}
        <circle cx={startPt.x} cy={startPt.y} r="5.5" fill="#34d399" stroke="#090909" strokeWidth="2" />
        {/* Ponto atual/final */}
        <circle cx={endPt.x} cy={endPt.y} r="6" fill="#CDFA48" stroke="#090909" strokeWidth="2" />
      </svg>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#A1A1AA]">
        <span>
          Distância original preservada:{" "}
          <strong className="text-white">
            {(safeView.originalDistanceMeters / 1000).toFixed(2)} km
          </strong>
        </span>
        {hideStartEndOnPreview && (
          <span className="text-[#CDFA48]">Início/fim (200m) ocultos na prévia</span>
        )}
      </div>
    </div>
  );
}
