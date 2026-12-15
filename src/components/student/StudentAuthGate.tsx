"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Lock, LogIn } from "lucide-react";
import { Button, Card } from "@/components/ui/primitives";

const ALLOW_DEMO_LOGIN = process.env.NODE_ENV !== "production";

export function StudentAuthPrompt({
  onAuthenticated,
}: {
  onAuthenticated: () => void;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleQuickStudentLogin() {
    if (!ALLOW_DEMO_LOGIN) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "aluno1@academia.dev",
          password: "Aluno@123456",
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error ?? "Erro ao entrar como aluno.");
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
      <div className="flex flex-col gap-4">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-[#CDFA48]/15 text-[#CDFA48]">
            <Lock className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-[#F5F5F5]">
              Sessão de Aluno necessária
            </h2>
            <p className="mt-1 text-sm text-[#A1A1AA]">
              Entre com sua conta de aluno para acessar sua ficha prescrita, registrar séries e acompanhar sua evolução.
            </p>
            {error && <p className="mt-2 text-xs text-red-400">{error}</p>}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {ALLOW_DEMO_LOGIN && (
            <Button
              variant="primary"
              onClick={handleQuickStudentLogin}
              loading={loading}
            >
              <LogIn className="h-4 w-4" />
              Entrar como Aluno Demo
            </Button>
          )}
          <Link
            href="/login"
            className="inline-flex min-h-[44px] items-center justify-center rounded-[12px] border border-white/15 px-4 text-sm font-medium text-[#F5F5F5] hover:bg-white/5"
          >
            Fazer login
          </Link>
        </div>
      </div>
    </Card>
  );
}
