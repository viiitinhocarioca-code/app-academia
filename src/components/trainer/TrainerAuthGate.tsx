"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Lock, LogIn } from "lucide-react";
import { Button, Card } from "@/components/ui/primitives";

const ALLOW_DEMO_LOGIN = process.env.NODE_ENV !== "production";

export function TrainerAuthPrompt({
  onAuthenticated,
}: {
  onAuthenticated: () => void;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleQuickTrainerLogin() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "personal1@academia.dev",
          password: "Personal@123456",
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error ?? "Erro ao autenticar.");
        return;
      }
      onAuthenticated();
    } catch {
      setError("Falha de conexão com o servidor.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card padding="lg" className="border-[#CDFA48]/30">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-[#CDFA48]/15 text-[#CDFA48]">
            <Lock className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-[#F5F5F5]">
              Sessão de Personal Trainer necessária
            </h2>
            <p className="mt-1 text-sm text-[#A1A1AA]">
              Os dados deste portal são isolados por profissional no PostgreSQL. Entre com sua conta ou acesse o perfil de desenvolvimento.
            </p>
            {error && <p className="mt-2 text-xs text-red-400">{error}</p>}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {ALLOW_DEMO_LOGIN && (
            <Button
              onClick={handleQuickTrainerLogin}
              loading={loading}
              size="md"
            >
              <LogIn className="h-4 w-4" />
              Entrar como Personal (Seed)
            </Button>
          )}
          <Link
            href="/login"
            className="inline-flex min-h-[44px] items-center rounded-[12px] border border-white/10 bg-[#242424] px-4 text-sm font-medium text-[#F5F5F5] hover:bg-[#2c2c2c]"
          >
            Ir para Login
          </Link>
        </div>
      </div>
    </Card>
  );
}
