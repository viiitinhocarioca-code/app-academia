"use client";

export type MascotGender = "male" | "female";
export type MascotPose = "pausado" | "correndo";

interface RunningMascotImageProps {
  gender: MascotGender;
  pose: MascotPose;
  alt: string;
  sizes?: string;
  className?: string;
  priority?: boolean;
}

/**
 * Renderiza os mascotes oficiais V2 (masculino/feminino, pausado/correndo)
 * com WebP responsivo transparente e fallback PNG original.
 * Preserva proporção nativa sem cortar cabeça ou mãos (object-contain).
 */
export function RunningMascotImage({
  gender,
  pose,
  alt,
  sizes = "(max-width: 640px) 180px, 220px",
  className = "h-full w-full object-contain object-bottom",
  priority = false,
}: RunningMascotImageProps) {
  const key = gender === "female" ? `mascote-f-${pose}` : `mascote-m-${pose}`;
  const width = pose === "pausado" ? 1199 : 1024;
  const height = pose === "pausado" ? 1312 : 1536;

  return (
    <picture className="block h-full w-full">
      <source
        type="image/webp"
        srcSet={`/corrida-v2-assets/responsivos/${key}-384.webp 384w, /corrida-v2-assets/responsivos/${key}-640.webp 640w, /corrida-v2-assets/responsivos/${key}-960.webp 960w`}
        sizes={sizes}
      />
      <img
        src={`/corrida-v2-assets/originais/${key}.png`}
        alt={alt}
        width={width}
        height={height}
        loading={priority ? "eager" : "lazy"}
        decoding={priority ? "sync" : "async"}
        className={className}
        draggable={false}
      />
    </picture>
  );
}
