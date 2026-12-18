# HANDOFF — Estado Executivo e Retomada do Projeto

> Este arquivo garante continuidade imediata para qualquer agente autorizado sem depender do histórico completo do chat.

## 1. Estado Atual do Sistema
- **Repositório:** `C:\Users\vitor\app-academia` (branch `main`, sincronizada com `origin/main` até commit `6ba55d2a4b6e6bc094aa955babce138560bb94cc`).
- **Stack Validada:** Next.js `16.5.0` (Turbopack, App Router), React `19.2.8`, TypeScript `^5`, Tailwind CSS `^4`, PostgreSQL 16 (`localhost:5435`, container `app-academia-db`), Prisma ORM `7.10.1` (`@prisma/adapter-pg`), Zod `4.6.5`, PWA (`public/sw.js` `apexfit-shell-v3`).
- **Último Bloco Totalmente Concluído:** **Fase 1 Completa (Blocos 1, 2 e 3 + Remediações da Auditoria Independente de Segurança)** — Avaliação Física/Anamnese/Fotos Privadas, Running Avançado com Motor GPS/Auto-Pause/Pace/Áudio, Aparelho Ocupado + Alternativos Prescritos, Treinamento Híbrido, Dashboard Personal estendido e Hardening completo.
- **Verificação Final Pós-Remediações:**
  - `npm.cmd run typecheck`: 0 erros.
  - `npm.cmd run lint`: 0 erros / 0 warnings.
  - `npm.cmd test`: **40/40 testes aprovados em 8 suítes** (`0 fail`, `0 skipped`).
  - `npm.cmd run build`: Next.js `16.5.0` compilado com **60/60 páginas estáticas/dinâmicas** geradas.
  - Auditoria Independente de Segurança/Multitenancy: `0 HIGH`, `4 MEDIUM` e `5 LOW` identificados e **100% remediados com testes de regressão**.

## 2. Histórico e Regra Crítica de Migrations Prisma
- A migration histórica `20261215011000_fase05_06_07` possui timestamp no nome anterior a `20261215032923_init` (ambas já aplicadas em `_prisma_migrations` com `rolled_back_at: null`).
- Por isso, **NUNCA** rodar `prisma migrate reset` nem `prisma migrate dev` (falha ao reexecutar no shadow DB).
- **Padrão obrigatório para novas migrations aditivas:**
  1. Editar `prisma/schema.prisma` apenas de forma aditiva.
  2. Gerar SQL via `npx.cmd prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script`.
  3. Salvar em UTF-8 **sem BOM** dentro de `prisma/migrations/<YYYYMMDDHHMMSS>_<nome>/migration.sql`.
  4. Inspecionar o SQL garantindo zero `DROP TABLE`/`DROP COLUMN`.
  5. Executar `npx.cmd prisma migrate deploy` e `npx.cmd prisma generate`.

## 3. Últimos Blocos Concluídos (Fase 1 Blocos 1, 2 e 3 + Auditoria)
- **Bloco 3 (Aparelho Ocupado, Treino Híbrido, Dashboard Estendido & Hardening):**
  1. Engine de execução e backend com `DEFER_BUSY_EXERCISE` e `SUBSTITUTE_WITH_ALTERNATIVE` restrito exclusivamente a `alternativeExerciseIds` prescritos pelo personal (`ALTERNATIVE_NOT_PRESCRIBED`), UI em `src/app/app/treinos/[id]/executar/page.tsx` e `src/components/trainer/WorkoutBuilder.tsx`.
  2. Treinamento Híbrido (`cardioConfigJson`) integrando musculação e corrida/esteira em Minha Rotina sem duplicar registros, plus indicadores de corrida/avaliações pendentes no Dashboard Personal e notificações `WORKOUT_COMPLETED`/`FEEDBACK_RECEIVED`.
  3. Status real de `Wake Lock` na Central de Permissões (`/app/permissoes`).
  4. Correções da auditoria independente: remoção de EXIF/XMP em **WebP** além de JPEG/PNG com validação fail-closed (`photo-storage.ts`), bloqueio de exclusão de fotos privadas (`shareWithTrainer: false`) e vínculos arquivados, validação cruzada de `assessmentId` e `studentId`, escopo por `trainerId` em `getBodyEvolutionSummary`, proteção de coordenadas GPS quando `routePrivate=true` ou `hideStartEndOnShare=true`, e filtro `PUBLISHED` na exportação LGPD.
- **Bloco 2 (Running Avançado):**
  1. Motor puro de GPS + filtro de ruído + Auto-Pause + Pace Control + privacidade de rota + detecção de duplicidade (`src/modules/running/gps-engine.ts`) e áudio cues PT-BR (`src/modules/running/audio-cues.ts`).
  2. Prescrição estruturada por modalidades/etapas, modelos reutilizáveis (`RunningWorkoutTemplate`), esteira sem GPS (velocidade/inclinação), exclusão de coordenadas GPS e relatórios/recordes excluindo sessões `PARTIAL_GPS_GAP` (`src/modules/running/service.ts` + APIs `/api/trainer/running-templates`, `/api/student/running/report`).
  3. Running Mode com 3 visões intercambiáveis (`Indicadores`, `Mapa`, `Personagem`) em `src/app/app/corrida/page.tsx` + construtor estruturado em `src/components/trainer/StudentRunningScheduleCard.tsx`.
  4. PoC técnica PWA vs Capacitor documentada em `docs/GPS_POC_REPORT.md` e suíte `tests/fase1_running_advanced.test.mts` (3/3).
- **Bloco 1 (Governança, Schema Aditivo, Avaliação Física & LGPD):**
  - Documentação de governança, migration aditiva `20261218210000_fase1_complete_schema`, Avaliação Física + Anamnese + Fotos Privadas (`data/private-photos/`), Exportação LGPD e ativação/desativação Admin.

## 4. Limitações de Recursos & Bloqueios Conhecidos
- **Gemini Nano Banana:** cota temporariamente limitada após entrega dos **12 exercícios 3D aprovados** (`12` distribuíveis aprovados de `1.339` totais; `1.324` externos não autorizados bloqueados; `1.327` pendentes de complementação). `lote03` (5 exercícios) está documentado com referências do YouTube e prompts prontos em `scripts/visual-pipeline/batches.ts` e `docs/EXERCISE_MEDIA_QUEUE.json`. Não bloqueia nenhuma entrega funcional da Fase 1.
- **Web Push em segundo plano / iOS Safari:** exige `NEXT_PUBLIC_VAPID_PUBLIC_KEY` no servidor e, no iOS (>= 16.4), app instalado na Tela de Início.
- **GPS em segundo plano / Áudio Bluetooth com tela bloqueada:** requer validação física em dispositivos reais Android/iOS (PoC técnica PWA vs Capacitor documentada em `docs/GPS_POC_REPORT.md`, sem simulação de sensores).
- **Observação de Ambiente:** Definir `SESSION_SECRET` / `AUTH_SECRET` no `.env` de produção (em produção o fallback estático foi removido por segurança).

## 5. Comandos Essenciais (Windows PowerShell)
```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npx.cmd tsx scripts/audit-visual-library.ts
```

## 6. Próxima Tarefa Recomendada
- **Commit / Push sob autorização:** revisar diff e publicar no GitHub apenas quando autorizado pelo proprietário.
- **Validação em Campo & Lote 03 3D:** testar GPS em segundo plano + Áudio Bluetooth em Android/iOS reais (decisão de wrapper Capacitor conforme `docs/GPS_POC_REPORT.md`) e retomar geração 3D do Lote 03+ ao liberar cota do Gemini Nano Banana.
