# Progresso Real do Projeto — ApexFit

> Atualizado ao concluir integralmente os Blocos 1, 2 e 3 da **Fase 1 Completa** + Auditoria Independente de Segurança.

## 1. Inventário Real Auditado (Base Anterior)

| Área / Funcionalidade | Status Atual | Evidência Verificada |
| :--- | :---: | :--- |
| **Autenticação, Multitenancy, LGPD & AuditLog** | Concluído | `tests/fase02.test.mts` (9/9 testes) |
| **Biblioteca (1.339 exercícios) + Portal do Personal** | Concluído | `tests/fase03_fase04.test.mts` (9/9 testes) |
| **Animações 3D (12 exercícios ativos no app)** | Concluído | 5 Piloto + 5 Lote 02 + 2 equivalentes base (`unauthorizedDistributable = 0`) |
| **Motor de Execução, Cronômetro & Offline** | Concluído | `tests/fase06_execution_engine.test.mts` (8/8 testes) |
| **Fluxo Ponta a Ponta (Fases 05/07/08) & `/admin`** | Concluído | `tests/fase08_e2e_audit.test.mts` (1/1 fluxo completo 1->13) |
| **PWA (`manifest`, ícones PNG, `sw.js` v2) & Caddy/Backup** | Concluído | `npm run build` (41 rotas) + `backup-db.ps1` validado (`514.341 B`) |

## 2. Estado dos Novos Módulos (Etapa A + Etapa B)

| Ordem | Módulo / Entrega | Status | Observações Técnicas |
| :---: | :--- | :---: | :--- |
| 1 | Auditoria inicial, `ROADMAP.md` e `PROGRESS.md` | Concluído | Base completa inventariada |
| 2 | Fundação aditiva Prisma + `lastAccessAt` + `timezone.ts` | Concluído | Migration aditiva `20261218163500_add_carbon_modules` aplicada |
| 3 | Minha Rotina (`src/modules/routine`, `/app/rotina`) | Concluído | Unificação com sessões reais sem duplicidade + placeholders nutrição/sono |
| 4 | Hidratação (`src/modules/hydration`, `/app/hidratacao`, `HydrationGlassOrb`) | Concluído | Regra desacoplada + sync offline idempotente + histórico por fuso |
| 5 | Corrida (`src/modules/running`, `/app/corrida`, prescrição personal) | Concluído | Cronômetro persistido + registro manual + prescrição trainer (zero GPS/FC simulados) |
| 6 | CRM de Retenção (`/personal/retencao`) | Concluído | Regras objetivas configuráveis + follow-ups + isolamento multitenancy (zero IA preditiva) |
| 7 | Central de Notificações (`/app/notificacoes`) | Concluído | Gatilhos reais, `dedupeKey`, silêncio, preferências, `sw.js` v3 + status honesto Web Push |
| 8 | Central de Permissões (`/app/permissoes`) e Navegação | Concluído | Inspeção real via Browser APIs + nav unificada (`StudentShell` 5 abas, `TrainerShell` + Retenção) |
| 9 | Suíte Carbon (testes e regressão) | Concluído | `tests/carbon_modules.test.mts` (5/5) |
| 10 | **Fase 1 Bloco 1** — Anamnese, Avaliações Físicas, Fotos Privadas (`data/private-photos/`) & LGPD/Admin | Concluído | Migration `20261218210000_fase1_complete_schema` + `tests/fase1_assessments_lgpd.test.mts` (4/4) |
| 11 | **Fase 1 Bloco 2** — Motor GPS + Filtro de Ruído, Auto-Pause, Pace Control, Áudio Cues PT-BR, Running Mode 3 Visões & PoC (`docs/GPS_POC_REPORT.md`) | Concluído | Esteira sem GPS, privacidade de rota, recordes sem `PARTIAL_GPS_GAP`, `tests/fase1_running_advanced.test.mts` (3/3) |
| 12 | **Fase 1 Bloco 3** — Aparelho Ocupado + Alternativos Prescritos, Treinamento Híbrido, Dashboard Estendido, Wake Lock & Hardening Segurança | Concluído | Auditoria independente (`0 HIGH`, `4 MEDIUM` + `5 LOW` remediados) + `tests/fase1_hybrid_busy_dashboard.test.mts` (1/1) |
| 13 | **Verificação Final Fase 1** — Typecheck, Lint, Suíte Completa & Build | Concluído | `typecheck` (0 erros), `eslint` (0 erros), **`40/40` testes em 8 suítes**, `next build` (**60/60** páginas) |

## 3. Limitações e Pendências Conhecidas Registradas

- **Biblioteca Visual 3D:** `12/1.339` exercícios publicados e aprovados (`ORIGINAL_AI` / `isDistributable: true`), `1.324` mídias externas bloqueadas (`UNAUTHORIZED`) e `1.327` exercícios aguardando cota do Gemini Nano Banana (`Lote 03` já com YouTube e prompts prontos em `scripts/visual-pipeline/batches.ts` e `docs/EXERCISE_MEDIA_QUEUE.json`).
- **Dispositivos Físicos (Android/iOS):** GPS contínuo com tela bloqueada, reprodução de Audio Cues em fone Bluetooth com app em segundo plano e Web Push com app fechado exigem validação em aparelhos reais (PWA vs Capacitor detalhado em `docs/GPS_POC_REPORT.md`, sem simulação de sensores no app).
- **Web Push & Produção:** Web Push exige `NEXT_PUBLIC_VAPID_PUBLIC_KEY` (e instalação na Tela de Início no iOS >= 16.4); ambiente de produção exige `SESSION_SECRET` / `AUTH_SECRET` configurado no `.env`.
- **Histórico de migrations Prisma:** a migration histórica `20261215011000_fase05_06_07` possui prefixo cronológico anterior a `20261215032923_init`, impedindo `prisma migrate dev` com shadow DB; novas migrations aditivas (ex.: `20261218163500_add_carbon_modules` e `20261218210000_fase1_complete_schema`) são geradas via `prisma migrate diff --from-config-datasource --to-schema` e aplicadas com `prisma migrate deploy`, preservando 100% da integridade sem resets.
