"use client";

import React, { useState } from "react";
import {
  Apple,
  Bean,
  Beef,
  Droplets,
  Leaf,
  Utensils,
  Wheat,
} from "lucide-react";
import {
  buildNutritionWebpSrcSet,
  FALLBACK_NUTRITION_ASSET_KEY,
  getNutritionWebpUrl,
  resolveNutritionImage,
} from "@/modules/nutrition/media-catalog";

const PREP_LABELS: Record<string, string> = {
  RAW: "Cru",
  COOKED: "Cozido",
  GRILLED: "Grelhado",
  BAKED: "Assado",
  BOILED: "Cozido em água",
  ROASTED: "Assado",
  FRESH: "In natura",
  PREPARED: "Preparado",
};

export function formatPrepState(state?: string | null): string | null {
  if (!state) return null;
  return PREP_LABELS[state] ?? null;
}

export function inferGroupIconKind(
  label: string,
): "carb" | "protein" | "legume" | "veggie" | "fat" | "fruit" | "default" {
  const n = label
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  if (n.includes("carb") || n.includes("arroz") || n.includes("massa") || n.includes("pao")) {
    return "carb";
  }
  if (n.includes("prote") || n.includes("carne") || n.includes("frango") || n.includes("peixe")) {
    return "protein";
  }
  if (n.includes("legumin") || n.includes("feij") || n.includes("lentilh")) {
    return "legume";
  }
  if (n.includes("legume") || n.includes("verdur") || n.includes("salad") || n.includes("veget")) {
    return "veggie";
  }
  if (n.includes("gordur") || n.includes("azeit") || n.includes("castanh")) {
    return "fat";
  }
  if (n.includes("frut")) {
    return "fruit";
  }
  return "default";
}

export function NutritionGroupIcon({
  label,
  className = "h-5 w-5",
}: {
  label: string;
  className?: string;
}) {
  const kind = inferGroupIconKind(label);
  switch (kind) {
    case "carb":
      return <Wheat className={className} aria-hidden="true" />;
    case "protein":
      return <Beef className={className} aria-hidden="true" />;
    case "legume":
      return <Bean className={className} aria-hidden="true" />;
    case "veggie":
      return <Leaf className={className} aria-hidden="true" />;
    case "fat":
      return <Droplets className={className} aria-hidden="true" />;
    case "fruit":
      return <Apple className={className} aria-hidden="true" />;
    default:
      return <Utensils className={className} aria-hidden="true" />;
  }
}

export function NutritionFoodBadge({
  name,
  imageUrl,
  imageKey,
  foodSlug,
  slotType,
  kind = "food",
  size = "md",
}: {
  name: string;
  imageUrl?: string | null;
  imageKey?: string | null;
  foodSlug?: string | null;
  slotType?: string | null;
  kind?: "food" | "option" | "meal";
  size?: "sm" | "md" | "thumb" | "lg";
  groupHint?: string;
}) {
  const [failed, setFailed] = useState(false);

  const resolved = resolveNutritionImage({
    imageUrl: failed ? null : imageUrl,
    imageKey: failed ? null : imageKey,
    foodSlug: failed ? null : foodSlug,
    slotType: failed ? null : slotType,
    kind,
  });

  const src = failed
    ? getNutritionWebpUrl(FALLBACK_NUTRITION_ASSET_KEY, 256)
    : resolved.src;
  const srcSet = failed
    ? buildNutritionWebpSrcSet(FALLBACK_NUTRITION_ASSET_KEY)
    : resolved.srcSet ?? undefined;

  const boxClass =
    size === "sm"
      ? "h-11 w-11 rounded-[10px]"
      : size === "thumb"
        ? "h-[58px] w-[72px] rounded-[12px]"
        : size === "lg"
          ? "h-[72px] w-[72px] rounded-[12px]"
          : "h-12 w-12 rounded-[12px]";

  const sizesAttr =
    size === "sm"
      ? "44px"
      : size === "thumb"
        ? "72px"
        : size === "lg"
          ? "72px"
          : "48px";

  const w = size === "thumb" || size === "lg" ? 72 : size === "sm" ? 44 : 48;
  const h = size === "thumb" ? 58 : w;

  return (
    <div
      className={`${boxClass} shrink-0 overflow-hidden bg-[#222522]`}
      style={{ aspectRatio: `${w} / ${h}` }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        srcSet={srcSet}
        sizes={sizesAttr}
        alt={name}
        width={w}
        height={h}
        loading="lazy"
        decoding="async"
        onError={() => {
          if (!failed) setFailed(true);
        }}
        className="h-full w-full object-cover"
      />
    </div>
  );
}
