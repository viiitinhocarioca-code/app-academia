"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Mail } from "lucide-react";
import { Button, Card, Input } from "@/components/ui/primitives";

export default function RecuperarSenhaPage() {
  const [email, setEmail] = useState("");
  const [token, setToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [step, setStep] = useState<"request" | "reset" | "done">("request");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleRequest(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Erro ao solicitar recuperação.");
        return;
      }
      setMessage(data.message);
      if (data.devPreviewToken) {
        setToken(data.devPreviewToken);
      }
      setStep("reset");
    } catch {
      setError("Falha de conexão com o servidor.");
    } finally {
      setLoading(false);
    }
  }

  async function handleReset(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Não foi possível redefinir a senha.");
        return;
      }
      setStep("done");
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
          <h1 className="text-2xl font-bold tracking-tight">Recuperar senha</h1>
          <p className="mt-1 text-sm text-[#A1A1AA]">
            Informe seu e-mail para gerar um token seguro de redefinição.
          </p>
        </div>

        <Card padding="lg">
          {step === "request" && (
            <form onSubmit={handleRequest} className="space-y-4">
              <Input
                label="E-mail cadastrado"
                type="email"
                placeholder="aluno1@academia.dev"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
              {error && (
                <p className="rounded-[12px] bg-red-400/10 px-3 py-2 text-sm text-red-300">
                  {error}
                </p>
              )}
              <Button type="submit" size="lg" fullWidth loading={loading}>
                <Mail className="h-4 w-4" />
                Enviar instruções
              </Button>
            </form>
          )}

          {step === "reset" && (
            <form onSubmit={handleReset} className="space-y-4">
              {message && (
                <p className="rounded-[12px] bg-[#242424] px-3.5 py-2.5 text-xs text-[#A1A1AA]">
                  {message}
                </p>
              )}
              <Input
                label="Código de recuperação"
                placeholder="Cole o código recebido"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                required
              />
              <Input
                label="Nova senha"
                type="password"
                placeholder="Mínimo de 8 caracteres"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                minLength={8}
                required
              />
              {error && (
                <p className="rounded-[12px] bg-red-400/10 px-3 py-2 text-sm text-red-300">
                  {error}
                </p>
              )}
              <Button type="submit" size="lg" fullWidth loading={loading}>
                Definir nova senha
              </Button>
            </form>
          )}

          {step === "done" && (
            <div className="space-y-4 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#CDFA48]/15 text-[#CDFA48]">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <h2 className="text-lg font-semibold">Senha atualizada</h2>
              <p className="text-sm text-[#A1A1AA]">
                Todas as sessões anteriores foram encerradas por segurança.
              </p>
              <Link
                href="/login"
                className="inline-flex min-h-[48px] w-full items-center justify-center rounded-[14px] bg-[#CDFA48] text-sm font-semibold text-[#090909]"
              >
                Ir para o login
              </Link>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
