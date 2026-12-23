"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Check, MessageCircle, Sparkles, X } from "lucide-react";

interface MascotPitchModalProps {
  open: boolean;
  initialVariant?: "male" | "female";
  onClose: () => void;
}

interface TrainerContact {
  name: string;
  phoneDigits: string;
}

const BENEFITS = [
  "Personalização real: rosto, cabelo, barba, tatuagens e uniforme com suas cores.",
  "Aplicado em todo o app: avatar de perfil, banner inicial, conquistas e demonstrações.",
  "Ideal para alunos e personais: fortaleça sua marca e gere diferenciação imediata.",
] as const;

const WHATSAPP_MESSAGE =
  "Olá! Vi o boneco 3D exclusivo no app e quero saber como funciona para criar o meu.";

export function MascotPitchModal({
  open,
  initialVariant = "male",
  onClose,
}: MascotPitchModalProps) {
  const [previewVariant, setPreviewVariant] = useState<"male" | "female">(initialVariant);
  const [trainerContact, setTrainerContact] = useState<TrainerContact | null>(null);
  const [fetched, setFetched] = useState(false);

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    if (!fetched) {
      let cancelled = false;
      fetch("/api/student/whatsapp-context", { cache: "no-store" })
        .then(async (res) => {
          if (!res.ok || cancelled) return;
          const json = (await res.json()) as { trainer?: TrainerContact | null };
          if (!cancelled && json.trainer?.phoneDigits) {
            setTrainerContact(json.trainer);
          }
        })
        .catch(() => {
          // Silently fall back to in-app message CTA
        })
        .finally(() => {
          if (!cancelled) setFetched(true);
        });
      return () => {
        cancelled = true;
        document.removeEventListener("keydown", handleKeyDown);
        document.body.style.overflow = previousOverflow;
      };
    }

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, fetched, onClose]);

  if (!open) return null;

  const mascotSrc =
    previewVariant === "female"
      ? "/mascots/mascot-banner-female.png"
      : "/mascots/mascot-banner-male.png";

  const whatsappUrl = trainerContact?.phoneDigits
    ? `https://wa.me/${trainerContact.phoneDigits}?text=${encodeURIComponent(WHATSAPP_MESSAGE)}`
    : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="mascot-pitch-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="max-h-[90dvh] w-full max-w-[440px] overflow-y-auto rounded-[22px] border border-[#2D302D] bg-[#141615] p-5 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#CBEA77]/30 bg-[#CBEA77]/12 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#CBEA77]">
            <Sparkles className="h-3 w-3" />
            Oferta exclusiva
          </span>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar apresentação"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#2D302D] bg-[#181A19] text-[#A1A1AA] transition-colors hover:bg-[#222422] hover:text-[#F5F5F5]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Interactive 3D Mascot Showcase */}
        <div className="relative mt-4 flex flex-col items-center overflow-hidden rounded-[18px] border border-[#2D302D] bg-[#131914] px-4 pt-4">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "radial-gradient(circle at 50% 48%, rgba(203, 234, 119, 0.2), transparent 65%)",
            }}
          />

          <div className="relative z-10 flex h-[176px] w-full items-end justify-center">
            <Image
              src={mascotSrc}
              alt={
                previewVariant === "female"
                  ? "Prévia do boneco 3D feminino personalizado"
                  : "Prévia do boneco 3D masculino personalizado"
              }
              width={405}
              height={515}
              className="h-44 w-auto object-contain object-bottom drop-shadow-[0_8px_18px_rgba(0,0,0,0.5)]"
            />
          </div>

          <div className="relative z-10 mb-3 mt-1 inline-flex rounded-full border border-[#2D302D] bg-[#0D0F0F]/80 p-1">
            <button
              type="button"
              onClick={() => setPreviewVariant("male")}
              className={`rounded-full px-3.5 py-1 text-xs font-semibold transition-colors ${
                previewVariant === "male"
                  ? "bg-[#CBEA77] text-[#0D0F0F]"
                  : "text-[#A1A1AA] hover:text-[#F5F5F5]"
              }`}
            >
              Masculino
            </button>
            <button
              type="button"
              onClick={() => setPreviewVariant("female")}
              className={`rounded-full px-3.5 py-1 text-xs font-semibold transition-colors ${
                previewVariant === "female"
                  ? "bg-[#CBEA77] text-[#0D0F0F]"
                  : "text-[#A1A1AA] hover:text-[#F5F5F5]"
              }`}
            >
              Feminino
            </button>
          </div>
        </div>

        {/* Pitch Copy */}
        <div className="mt-5">
          <h2
            id="mascot-pitch-title"
            className="text-xl font-bold leading-tight tracking-tight text-[#F5F5F5]"
          >
            Seu boneco 3D exclusivo no app
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[#A1A1AA]">
            Transforme sua identidade visual com um personagem gamer 3D criado sob medida para o seu perfil ou sua consultoria.
          </p>

          <ul className="mt-4 space-y-2.5">
            {BENEFITS.map((benefit) => (
              <li key={benefit} className="flex items-start gap-2.5 text-sm text-[#E4E4E7]">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#CBEA77]/15 text-[#CBEA77]">
                  <Check className="h-3 w-3" strokeWidth={2.5} />
                </span>
                <span className="leading-snug">{benefit}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Real CTAs */}
        <div className="mt-6 flex flex-col gap-2.5">
          {whatsappUrl ? (
            <>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noreferrer"
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#CBEA77] px-5 text-sm font-bold text-[#0D0F0F] transition-colors hover:bg-[#d6f189]"
              >
                <MessageCircle className="h-4 w-4" />
                Solicitar pelo WhatsApp
              </a>
              <Link
                href="/app/mensagens"
                onClick={onClose}
                className="flex min-h-[44px] w-full items-center justify-center rounded-full border border-[#2D302D] bg-[#181A19] px-5 text-sm font-semibold text-[#F5F5F5] transition-colors hover:bg-[#222422]"
              >
                Enviar mensagem no app
              </Link>
            </>
          ) : (
            <>
              <Link
                href="/app/mensagens"
                onClick={onClose}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#CBEA77] px-5 text-sm font-bold text-[#0D0F0F] transition-colors hover:bg-[#d6f189]"
              >
                <MessageCircle className="h-4 w-4" />
                Solicitar meu boneco 3D
              </Link>
              <Link
                href="/app/produtos"
                onClick={onClose}
                className="flex min-h-[44px] w-full items-center justify-center rounded-full border border-[#2D302D] bg-[#181A19] px-5 text-sm font-semibold text-[#F5F5F5] transition-colors hover:bg-[#222422]"
              >
                Ver vitrine e benefícios
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
