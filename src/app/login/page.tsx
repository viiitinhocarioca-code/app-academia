"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Dumbbell, Lock } from "lucide-react";
import { Button, Card, Input } from "@/components/ui/primitives";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Não foi possível entrar.");
        return;
      }

      if (data.user?.role === "ADMIN") {
        router.push("/admin");
      } else if (data.user?.trainerId && data.user?.trainerApproved !== false) {
        router.push("/personal");
      } else if (data.user?.nutritionistId) {
        router.push("/nutri");
      } else if (data.user?.merchantId) {
        router.push("/lojista");
      } else {
        router.push("/app");
      }
      router.refresh();
    } catch {
      setError("Falha de conexão com o servidor.");
    } finally {
      setLoading(false);
    }
  }

const ALLOW_DEMO_SEED = process.env.NODE_ENV !== "production";

  function fillDemo(role: "student" | "trainer") {
    if (!ALLOW_DEMO_SEED) return;
    setError(null);
    if (role === "trainer") {
      setEmail("personal1@academia.dev");
      setPassword("Personal@123456");
    } else {
      setEmail("aluno1@academia.dev");
      setPassword("Aluno@123456");
    }
  }

  return (
    <div className="flex min-h-dvh flex-col justify-center bg-[#090909] px-4 py-8 text-[#F5F5F5]">
      <div className="mx-auto w-full max-w-md space-y-6">
        <div>
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center gap-2 text-sm text-[#A1A1AA] hover:text-[#F5F5F5]"
          >
            <ArrowLeft className="h-4 w-4" />
            Voltar
          </Link>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-[14px] bg-[#CDFA48] text-[#090909]">
            <Dumbbell className="h-6 w-6" strokeWidth={2.4} />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Entrar no ApexFit</h1>
            <p className="text-sm text-[#A1A1AA]">
              Acesse seu plano de treino ou painel de acompanhamento
            </p>
          </div>
        </div>

        <Card padding="lg">
          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label="E-mail"
              type="email"
              name="email"
              placeholder="seuemail@exemplo.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
            />
            <Input
              label="Senha"
              type="password"
              name="password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="current-password"
            />

            <div className="flex items-center justify-between text-sm">
              <Link
                href="/recuperar-senha"
                className="py-1 text-[#CDFA48] hover:underline"
              >
                Esqueci minha senha
              </Link>
              <Link
                href="/ativar-conta"
                className="py-1 text-[#A1A1AA] hover:text-[#F5F5F5]"
              >
                Tenho um convite
              </Link>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-[12px] border border-red-400/30 bg-red-400/10 px-3.5 py-2.5 text-sm text-red-300"
              >
                {error}
              </div>
            )}

            <Button type="submit" size="lg" fullWidth loading={loading}>
              <Lock className="h-4 w-4" />
              Entrar na conta
            </Button>

            <div className="pt-2 text-center">
              <Link
                href="/cadastro-profissional"
                className="inline-flex min-h-[40px] items-center text-xs font-medium text-[#CDFA48] hover:underline"
              >
                Sou profissional (Personal, Nutricionista ou Lojista)
              </Link>
            </div>
          </form>

          {ALLOW_DEMO_SEED && (
            <div className="mt-6 border-t border-white/[0.08] pt-4">
              <p className="text-xs font-medium text-[#A1A1AA]">
                Contas de desenvolvimento (seed):
              </p>
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => fillDemo("student")}
                >
                  Preencher Aluno
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => fillDemo("trainer")}
                >
                  Preencher Personal
                </Button>
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
