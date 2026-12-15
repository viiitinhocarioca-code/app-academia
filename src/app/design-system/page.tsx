"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Dumbbell, Flame, Timer } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  Input,
  ProgressBar,
} from "@/components/ui/primitives";

const COLOR_TOKENS = [
  { name: "Background", token: "--bg", hex: "#090909", usage: "Fundo base da aplicação" },
  { name: "Superfície", token: "--surface", hex: "#171717", usage: "Containers, nav inferior e painéis" },
  { name: "Cards", token: "--card", hex: "#242424", usage: "Cards elevados e chips ativos" },
  { name: "Cor Primária", token: "--primary", hex: "#CDFA48", usage: "CTAs, seleção e progresso" },
  { name: "Texto Principal", token: "--text-primary", hex: "#F5F5F5", usage: "Títulos e valores principais" },
  { name: "Texto Secundário", token: "--text-secondary", hex: "#A1A1AA", usage: "Metadados e legendas" },
];

export default function DesignSystemPage() {
  const [sampleInput, setSampleInput] = useState("");

  return (
    <div className="min-h-dvh bg-[#090909] text-[#F5F5F5]">
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-5">
          <div>
            <Link
              href="/"
              className="inline-flex min-h-[44px] items-center gap-2 text-sm text-[#A1A1AA] hover:text-[#F5F5F5]"
            >
              <ArrowLeft className="h-4 w-4" />
              Voltar ao início
            </Link>
            <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
              Design System — ApexFit
            </h1>
            <p className="mt-1 text-sm text-[#A1A1AA]">
              Tokens centralizados, escala tipográfica Inter, ícones Lucide e alvos de toque mobile-first (44–48px+).
            </p>
          </div>
          <div className="flex gap-2">
            <Link
              href="/app"
              className="inline-flex min-h-[44px] items-center rounded-[12px] bg-[#CDFA48] px-4 text-sm font-semibold text-[#090909]"
            >
              Ver App Aluno
            </Link>
            <Link
              href="/personal"
              className="inline-flex min-h-[44px] items-center rounded-[12px] border border-white/10 bg-[#171717] px-4 text-sm font-medium text-[#F5F5F5]"
            >
              Ver Painel Personal
            </Link>
          </div>
        </div>

        <section className="mt-8">
          <h2 className="text-lg font-semibold">Paleta e Tokens</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {COLOR_TOKENS.map((c) => (
              <Card key={c.token} padding="sm">
                <div className="flex items-center gap-3">
                  <div
                    className="h-12 w-12 shrink-0 rounded-[12px] border border-white/15"
                    style={{ backgroundColor: c.hex }}
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#F5F5F5]">{c.name}</p>
                    <p className="font-mono text-xs text-[#CDFA48]">{c.hex}</p>
                    <p className="truncate text-xs text-[#A1A1AA]">{c.usage}</p>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </section>

        <section className="mt-8 grid gap-6 lg:grid-cols-2">
          <Card>
            <h2 className="text-lg font-semibold">Botões e Alvos de Toque</h2>
            <p className="mt-1 text-sm text-[#A1A1AA]">
              Altura mínima de 44px (`md`) e 50px (`lg`) para operação confortável com uma mão.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Button variant="primary" size="lg">
                <Dumbbell className="h-4 w-4" />
                Iniciar Treino
              </Button>
              <Button variant="secondary" size="md">
                <Timer className="h-4 w-4" />
                Descanso 90s
              </Button>
              <Button variant="outline" size="md">
                Detalhes
              </Button>
              <Button variant="danger" size="md">
                Remover
              </Button>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <Badge tone="accent">
                <Check className="h-3 w-3" /> Selecionado
              </Badge>
              <Badge tone="success">Aprovado</Badge>
              <Badge tone="warning">Atenção</Badge>
              <Badge tone="neutral">Padrão</Badge>
            </div>
          </Card>

          <Card>
            <h2 className="text-lg font-semibold">Formulários &amp; Progresso</h2>
            <div className="mt-4 space-y-4">
              <Input
                label="Carga executada (kg)"
                placeholder="Ex: 72.5"
                value={sampleInput}
                onChange={(e) => setSampleInput(e.target.value)}
                hint="Números tabulares facilitam comparação rápida entre séries."
              />
              <ProgressBar value={3} max={4} label="Meta semanal de treinos (3/4)" />
              <div className="flex items-center gap-3 rounded-[14px] bg-[#242424] px-3.5 py-3">
                <Flame className="h-5 w-5 text-[#CDFA48]" />
                <div className="text-xs">
                  <p className="font-semibold text-[#F5F5F5]">Sequência ativa</p>
                  <p className="text-[#A1A1AA]">12 dias consecutivos dentro do plano</p>
                </div>
              </div>
            </div>
          </Card>
        </section>

        <section className="mt-8">
          <Card>
            <h2 className="text-lg font-semibold">Mapa das 15 Telas Prototipadas</h2>
            <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {[
                { label: "1. Login", href: "/login" },
                { label: "2. Recuperação de Senha", href: "/recuperar-senha" },
                { label: "3. Início do Aluno", href: "/app" },
                { label: "4. Lista de Fichas", href: "/app/treinos" },
                { label: "5. Detalhes da Ficha", href: "/app/treinos/treino-a" },
                { label: "6. Execução de Exercício", href: "/app/treinos/treino-a/executar" },
                { label: "7. Cronômetro de Descanso", href: "/app/treinos/treino-a/descanso" },
                { label: "8. Resumo do Treino", href: "/app/treinos/treino-a/resumo" },
                { label: "9. Histórico de Treinos", href: "/app/historico" },
                { label: "10. Evolução", href: "/app/evolucao" },
                { label: "11. Perfil", href: "/app/perfil" },
                { label: "12. Dashboard do Personal", href: "/personal" },
                { label: "13. Gerenciamento de Alunos", href: "/personal/alunos" },
                { label: "14. Biblioteca de Exercícios", href: "/personal/exercicios" },
                { label: "15. Construtor de Fichas", href: "/personal/fichas/nova" },
              ].map((screen) => (
                <Link
                  key={screen.href}
                  href={screen.href}
                  className="flex min-h-[44px] items-center justify-between rounded-[12px] bg-[#242424] px-3.5 text-sm font-medium text-[#F5F5F5] hover:border hover:border-[#CDFA48]/40 hover:text-[#CDFA48]"
                >
                  <span>{screen.label}</span>
                  <span className="text-xs text-[#A1A1AA]">Abrir</span>
                </Link>
              ))}
            </div>
          </Card>
        </section>
      </div>
    </div>
  );
}
