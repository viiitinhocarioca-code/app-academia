"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, UserCheck } from "lucide-react";
import { Button, Card, Input } from "@/components/ui/primitives";

export default function AtivarContaPage() {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [password, setPassword] = useState("");
  const [lgpdConsentAccepted, setLgpdConsentAccepted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/auth/activate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password, lgpdConsentAccepted }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Não foi possível ativar a conta.");
        return;
      }
      router.push("/app");
      router.refresh();
    } catch {
      setError("Falha de conexão com o servidor.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-dvh flex-col justify-center bg-[#090909] px-4 py-8 text-[#F5F5F5]">
      <div className="mx-auto w-full max-w-md space-y-6">
        <Link
          href="/login"
          className="inline-flex min-h-[44px] items-center gap-2 text-sm text-[#A1A1AA] hover:text-[#F5F5F5]"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar para login
        </Link>

        <div>
          <h1 className="text-2xl font-bold tracking-tight">Ativar conta de aluno</h1>
          <p className="mt-1 text-sm text-[#A1A1AA]">
            Use o token de convite enviado pelo seu personal trainer.
          </p>
        </div>

        <Card padding="lg">
          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label="Código do convite"
              placeholder="Cole o token do convite"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              required
            />
            <Input
              label="Crie sua senha"
              type="password"
              placeholder="Mínimo 8 caracteres"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={8}
              required
            />

            <label className="flex min-h-[44px] cursor-pointer items-start gap-3 rounded-[12px] bg-[#242424] p-3 text-xs text-[#A1A1AA]">
              <input
                type="checkbox"
                checked={lgpdConsentAccepted}
                onChange={(e) => setLgpdConsentAccepted(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#CDFA48]"
              />
              <span>
                Concordo com o tratamento dos meus dados de treino e saúde física exclusivamente para acompanhamento pelo meu personal trainer (LGPD).
              </span>
            </label>

            {error && (
              <p className="rounded-[12px] bg-red-400/10 px-3 py-2 text-sm text-red-300">
                {error}
              </p>
            )}

            <Button type="submit" size="lg" fullWidth loading={loading}>
              <UserCheck className="h-4 w-4" />
              Ativar e entrar
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
