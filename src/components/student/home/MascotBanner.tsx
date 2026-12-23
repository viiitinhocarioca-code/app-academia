"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ChevronRight, ShoppingBag, Sparkles, Tag } from "lucide-react";
import type { MascotVariant } from "./types";
import { MascotPitchModal } from "./MascotPitchModal";

interface MascotBannerProps {
  eyebrow?: string;
  title?: string;
  subtitle?: string;
  ctaLabel?: string;
  mascotVariant?: MascotVariant;
}

const MASCOT_ASSETS: Record<MascotVariant, string> = {
  male: "/mascots/mascot-banner-male.png",
  female: "/mascots/mascot-banner-female.png",
  gamer: "/mascots/mascot-banner-male.png",
};

const SLIDE_COUNT = 3;

export function MascotBanner({
  eyebrow = "Boneco 3D exclusivo",
  title = "Tenha seu boneco 3D no app",
  subtitle = "Personalizado com seu rosto e estilo.",
  ctaLabel = "Quero o meu",
  mascotVariant = "male",
}: MascotBannerProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [activeSlide, setActiveSlide] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);

  const mascotSrc = MASCOT_ASSETS[mascotVariant] ?? MASCOT_ASSETS.male;
  const initialModalVariant = mascotVariant === "female" ? "female" : "male";

  useEffect(() => {
    if (paused || modalOpen) return;
    const timer = window.setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % SLIDE_COUNT);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [paused, modalOpen]);

  function handleTouchStart(e: React.TouchEvent) {
    touchStartX.current = e.touches[0]?.clientX ?? null;
    setPaused(true);
  }

  function handleTouchEnd(e: React.TouchEvent) {
    const startX = touchStartX.current;
    const endX = e.changedTouches[0]?.clientX ?? null;
    touchStartX.current = null;
    if (startX !== null && endX !== null) {
      const delta = endX - startX;
      if (delta < -40) {
        setActiveSlide((prev) => (prev + 1) % SLIDE_COUNT);
      } else if (delta > 40) {
        setActiveSlide((prev) => (prev - 1 + SLIDE_COUNT) % SLIDE_COUNT);
      }
    }
    window.setTimeout(() => setPaused(false), 3500);
  }

  return (
    <>
      <section
        aria-label="Destaques e ofertas"
        className="space-y-2.5"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {/* Slide container with generous top headroom so the mascot's head pops outside */}
        <div className="relative pt-9 sm:pt-10">
          {activeSlide === 0 && (
            <div className="relative overflow-visible">
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                className="group relative flex min-h-[130px] w-full items-center rounded-[18px] border border-[#2D302D] bg-[#131914] px-4 py-3.5 text-left transition-colors hover:border-[#CBEA77]/45 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#CBEA77] sm:min-h-[138px] sm:px-5 sm:py-4"
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 overflow-hidden rounded-[17px]"
                >
                  <div
                    className="absolute inset-0"
                    style={{
                      background:
                        "radial-gradient(circle at 80% 56%, rgba(203, 234, 119, 0.2), transparent 62%)",
                    }}
                  />
                  <div className="absolute -bottom-8 right-6 h-24 w-44 rounded-full bg-[#CBEA77]/[0.12] blur-2xl" />
                </div>

                <div className="relative z-10 max-w-[60%] sm:max-w-[62%]">
                  <p className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[#CBEA77] sm:text-[11px]">
                    <Sparkles className="h-3 w-3 shrink-0" />
                    <span className="truncate">{eyebrow}</span>
                  </p>
                  <p className="mt-1 text-[18px] font-bold leading-[1.15] tracking-tight text-[#F5F5F5] sm:text-[21px]">
                    {title}
                  </p>
                  <p className="mt-1 text-xs leading-snug text-[#A1A1AA] sm:text-[13px]">
                    {subtitle}
                  </p>
                  <span className="mt-2.5 inline-flex min-h-[32px] items-center gap-1 rounded-full bg-[#CBEA77] px-3 text-xs font-bold text-[#0D0F0F] transition-colors group-hover:bg-[#d6f189]">
                    {ctaLabel}
                    <ChevronRight className="h-3.5 w-3.5" />
                  </span>
                </div>
              </button>

              {/* Enlarged transparent mascot anchored bottom-right with head clearly breaking outside */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute bottom-px right-1 z-20 flex h-[176px] w-[144px] items-end justify-end sm:right-2 sm:h-[192px] sm:w-[162px]"
              >
                <Image
                  src={mascotSrc}
                  alt=""
                  width={405}
                  height={515}
                  priority
                  className="h-full w-auto max-w-full object-contain object-bottom drop-shadow-[0_10px_20px_rgba(0,0,0,0.55)]"
                />
              </div>
            </div>
          )}

          {activeSlide === 1 && (
            <Link
              href="/app/produtos"
              className="group relative flex min-h-[130px] w-full items-center overflow-hidden rounded-[18px] border border-[#2D302D] bg-[#141715] px-4 py-3.5 text-left transition-colors hover:border-[#CBEA77]/45 sm:min-h-[138px] sm:px-5 sm:py-4"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 right-0 flex justify-end overflow-hidden"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/rotina-assets/fundos/hidratacao-960.webp"
                  alt=""
                  loading="lazy"
                  className="h-full w-auto max-w-none select-none object-cover"
                  style={{
                    maskImage:
                      "linear-gradient(to right, transparent 0%, rgba(0,0,0,0.18) 18%, rgba(0,0,0,0.75) 42%, black 62%, black 100%)",
                    WebkitMaskImage:
                      "linear-gradient(to right, transparent 0%, rgba(0,0,0,0.18) 18%, rgba(0,0,0,0.75) 42%, black 62%, black 100%)",
                  }}
                />
              </div>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#141715] via-[#141715]/82 via-46% to-transparent"
              />

              <div className="relative z-10 max-w-[64%]">
                <p className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[#CBEA77] sm:text-[11px]">
                  <ShoppingBag className="h-3 w-3 shrink-0" />
                  <span>Loja &amp; parceiros</span>
                </p>
                <p className="mt-1 text-[18px] font-bold leading-[1.15] tracking-tight text-[#F5F5F5] sm:text-[21px]">
                  Produtos de academia
                </p>
                <p className="mt-1 text-xs leading-snug text-[#A1A1AA] sm:text-[13px]">
                  Squeezes, acessórios e suplementos selecionados.
                </p>
                <span className="mt-2.5 inline-flex min-h-[32px] items-center gap-1 rounded-full bg-[#CBEA77] px-3 text-xs font-bold text-[#0D0F0F] transition-colors group-hover:bg-[#d6f189]">
                  Ver produtos
                  <ChevronRight className="h-3.5 w-3.5" />
                </span>
              </div>
            </Link>
          )}

          {activeSlide === 2 && (
            <Link
              href="/app/clube"
              className="group relative flex min-h-[130px] w-full items-center overflow-hidden rounded-[18px] border border-[#2D302D] bg-[#141715] px-4 py-3.5 text-left transition-colors hover:border-[#CBEA77]/45 sm:min-h-[138px] sm:px-5 sm:py-4"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 right-0 flex justify-end overflow-hidden"
              >
                <Image
                  src="/home-assets/next-dumbbells-v2.jpg"
                  alt=""
                  width={820}
                  height={379}
                  className="h-full w-auto max-w-none select-none"
                  style={{
                    maskImage:
                      "linear-gradient(to right, transparent 0%, rgba(0,0,0,0.18) 18%, rgba(0,0,0,0.75) 42%, black 62%, black 100%)",
                    WebkitMaskImage:
                      "linear-gradient(to right, transparent 0%, rgba(0,0,0,0.18) 18%, rgba(0,0,0,0.75) 42%, black 62%, black 100%)",
                  }}
                />
              </div>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#141715] via-[#141715]/84 via-46% to-transparent"
              />

              <div className="relative z-10 max-w-[64%]">
                <p className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[#CBEA77] sm:text-[11px]">
                  <Tag className="h-3 w-3 shrink-0" />
                  <span>Clube &amp; QR</span>
                </p>
                <p className="mt-1 text-[18px] font-bold leading-[1.15] tracking-tight text-[#F5F5F5] sm:text-[21px]">
                  Descontos em parceiros
                </p>
                <p className="mt-1 text-xs leading-snug text-[#A1A1AA] sm:text-[13px]">
                  Ative cupons e benefícios com seu passaporte digital.
                </p>
                <span className="mt-2.5 inline-flex min-h-[32px] items-center gap-1 rounded-full bg-[#CBEA77] px-3 text-xs font-bold text-[#0D0F0F] transition-colors group-hover:bg-[#d6f189]">
                  Abrir clube
                  <ChevronRight className="h-3.5 w-3.5" />
                </span>
              </div>
            </Link>
          )}
        </div>

        {/* Carousel dot indicators */}
        <div
          className="flex items-center justify-center gap-1.5"
          role="tablist"
          aria-label="Slides de destaque"
        >
          {[
            { idx: 0, label: "Boneco 3D exclusivo" },
            { idx: 1, label: "Produtos de academia" },
            { idx: 2, label: "Clube e descontos" },
          ].map((dot) => {
            const active = activeSlide === dot.idx;
            return (
              <button
                key={dot.idx}
                type="button"
                role="tab"
                aria-selected={active}
                aria-label={dot.label}
                onClick={() => {
                  setActiveSlide(dot.idx);
                  setPaused(true);
                  window.setTimeout(() => setPaused(false), 6000);
                }}
                className={`h-1.5 rounded-full transition-all ${
                  active ? "w-6 bg-[#CBEA77]" : "w-1.5 bg-[#3A3E3A] hover:bg-[#5A5F5A]"
                }`}
              />
            );
          })}
        </div>
      </section>

      <MascotPitchModal
        open={modalOpen}
        initialVariant={initialModalVariant}
        onClose={() => setModalOpen(false)}
      />
    </>
  );
}
