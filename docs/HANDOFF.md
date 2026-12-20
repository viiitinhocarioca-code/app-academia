# HANDOFF — Estado Executivo e Retomada do Projeto

> Permite continuidade imediata por qualquer agente sem depender do histórico completo da conversa.

## 1. Estado Atual do Sistema
- **Repositório:** `C:\Users\vitor\app-academia` (branch `main`; último commit publicado no GitHub: `1640fe8`; alterações da **Fase 2** prontas localmente aguardando autorização para commit/push).
- **Stack Validada:** Next.js `16.5.0` (Turbopack), React `19.2.8`, TypeScript `^5`, Tailwind CSS `^4`, PostgreSQL 16 (`localhost:5435`, container `app-academia-db`), Prisma ORM `7.10.1` (`@prisma/adapter-pg`), Zod `4.6.5`.
- **Última Migration Aplicada:** `20261219180000_fase2_complete_schema` (estritamente aditiva, zero `DROP TABLE`/`DROP COLUMN`).
- **Verificação Final (`task-2668`):**
  - `npm.cmd run typecheck`: **0 erros**
  - `npm.cmd run lint`: **0 erros / 0 warnings**
  - `npm.cmd test`: **44/44 testes em 9 suítes** (`0 fail`, `0 skipped`)
  - `npm.cmd run build`: **64/64** páginas/rotas compiladas

## 2. Regra Crítica de Migrations Prisma
- **NUNCA** executar `prisma migrate reset` nem `prisma migrate dev` (a migration histórica `20261215011000_fase05_06_07` precede `20261215032923_init` no prefixo cronológico).
- Sempre gerar SQL aditivo via `npx.cmd prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script`, gravar UTF-8 sem BOM em `prisma/migrations/<YYYYMMDDHHMMSS>_<nome>/migration.sql`, verificar ausência de `DROP`, e executar `npx.cmd prisma migrate deploy && npx.cmd prisma generate`.

## 3. O Que Foi Concluído na Fase 2
- **Gamificação (`src/modules/gamification/*`, `/app/conquistas`):** 16 medalhas metálicas 3D, níveis/XP configuráveis (`GamificationConfig`), anti-farm (teto diário para treinos/corridas, 1 XP água/dia sem premiar excessos nem retroagir meta reduzida), streaks respeitando descanso prescrito e desafios semanais/mensais (incluindo `MO_RUN_GOAL`).
- **Minha Rotina & Check-in (`src/modules/routine/*`, `/app/rotina`):** visões Diária/Semanal/Mensal, 6 status + reagendamento, hábitos pessoais, bloqueio de edição de consultas/avaliações do personal pelo aluno, `DailyCheckIn` preservando `shareWithTrainer`, fila offline isolada e limpa no logout.
- **Hidratação Inteligente (`src/modules/hydration/*`, `HydrationGlassOrb.tsx`, `/app/hidratacao`):** presets `200..1000 ml`, esfera Glassmorphism 3D SVG com ondas/cáusticas/bolhas/reflexos e `prefers-reduced-motion`, matriz semanal de blocos, comparativos semanal/mensal, meta ajustável pelo personal (`/api/trainer/students/[studentId]/hydration-goal`) e suspensão de lembretes apenas do próprio dia local.
- **Notificações Inteligentes (`src/modules/notifications/*`, `/app/notificacoes`):** `ScheduledNotification`, filtro por categorias, lista de agendamentos, `EVENT_TYPES` completos e validação HTTPS de `pushSubscriptionJson`.
- **Inteligência de Retenção (`src/modules/retention/*`, `/personal/retencao`):** regras com toggles individuais, classificação Verde/Amarelo/Vermelho transparente, `STUDENT_RETURNED`, `GOAL_NOT_MET`, resolução sem duplicação (`/api/trainer/retention/resolve`), gráfico de tendência 30d e fotos compartilhadas somente de vínculos `ACTIVE`.
- **Auditoria Independente Fase 2:** `2 HIGH`, `6 MEDIUM` e `9 LOW` remediados (detalhes em `docs/TEST_REPORT.md`).

## 4. Comandos Essenciais (Windows PowerShell)
```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
```

## 5. Bloqueios e Próxima Ação
- Ver `docs/BLOCKED_TASKS.md` (cota Gemini Nano Banana para `Lote 03+`, Web Push VAPID e GPS/áudio Bluetooth nativo em aparelhos físicos).
- **Próxima ação recomendada:** revisão do proprietário e autorização para commit/push da Fase 2 no GitHub.


---

## Checkpoint Fase 3 — 2026-12-19

- **Estado atual:** Fase 3 integralmente implementada, auditada, testada e compilada (`107/107` rotas).
- **Última tarefa concluída:** Remediação da auditoria independente de segurança/RBAC/nutrição + verificação completa (`typecheck` 0, `lint` 0, `57/57` testes, `next build` 107/107).
- **Arquivos/rotas principais:**
  - Migration: `prisma/migrations/20261219220000_fase3_ecosystem_schema/migration.sql`
  - Serviços: `src/modules/multiprofessional/service.ts`, `src/modules/nutrition/{calculator,taco-seed,food-service,service}.ts`, `src/modules/merchant/{service,image-storage}.ts`, `src/modules/admin/fase3-service.ts`
  - UIs: `/cadastro-profissional`, `/nutri/*`, `/lojista/*`, `/app/alimentacao/*`, `/app/produtos/*`, `/admin` (novas abas), `WorkspaceSwitcher`
  - Pipeline visual: `scripts/visual-pipeline/daily-queue.ts`
  - Testes: `tests/fase3_nutrition_engine.test.mts`, `tests/fase3_ecosystem_integration.test.mts`
- **Melhoria futura recomendada (não bloqueante):** Migrar `NutritionAnamnesis` de `@unique studentId` para `@@unique([nutritionistId, studentId])` para permitir dois nutricionistas ativos com anamneses paralelas no mesmo paciente (hoje o app bloqueia overwrite/leitura cruzada com `403`).
- **Pendência operacional:** Geração em lote de GIFs 3D de exercícios continua pausada por cota do Nano Banana (`1328` pendentes; próximo lote de 10 em `docs/EXERCISE_MEDIA_PROGRESS.md`).
- **Git:** Alterações locais **não** commitadas/enviadas (`git push` requer autorização explícita do usuário).


### Atualização Visual Pós-Push — 2026-12-19
- **Fase 3 commit/push:** `30fd09e` → `origin/main`.
- **Novos ativos publicados:** `12 → 15` imagens aprovadas (`Supino Inclinado com Halteres`, `Remada Curvada com Barra`, `Prancha Abdominal Isométrica`) via `scripts/visual-pipeline/register-reference-images.ts`.
- **Próximos da fila imediata (quando cota resetar em ~44h45m):**
  1. `Crucifixo na Polia Cruzada` (`cmxo57jb8000kjgoh2wmkx5r8`) — reforçar cabos únicos da polia alta + pilha baixa.
  2. `Mesa Flexora` (`cmxo57jd3000yjgohwc90l3kv`) — reforçar pilha totalmente apoiada na base + came no pivô do joelho.
- **Capacidade real observada do Nano Banana:** ~6 gerações por janela (3–5 exercícios aprovados com margem de retry em imagem única, vs. 1–2 exercícios se gerar GIF de 3 frames). Não é possível fazer lotes de 30–45 pela cota embutida gratuita.


## Checkpoint — Fase 4 Ecossistema Comercial SaaS (Homologação)
- **Estado atual:** Fases 1, 2, 3 e **4** implementadas, auditadas e validadas localmente (`next build` com **197 rotas únicas**, **60/60 testes em 13 suítes**).
- **Últimas alterações:** Remediação completa da auditoria de segurança da Fase 4 (`H-01`..`H-09`, `M-01`..`M-10`, `L-01`..`L-11`) em `billing`, `trainer`, `multiprofessional`, `merchant`, `events`, `organizations`, `referrals`, `club`, `marketplace`, `chat` e rotas `/api/*`.
- **Documentação criada:** `docs/BILLING_RULES.md`, `docs/PAYMENT_INTEGRATION.md`, `docs/SECURITY_AUDIT.md`.
- **Migrations pendentes:** Nenhuma (8 migrations aplicadas em `localhost:5435`).
- **Pendências externas / próximos passos:**
  1. Aprovação do usuário para `git commit` e `git push` da Fase 4.
  2. Ativação de produção do Asaas (chaves reais, webhook HTTPS e autorização explícita antes de `BILLING_LIVE_ENABLED=true`).
  3. Retomada da fila visual 3D (Nano Banana) em micro-lotes quando cota resetar ou via script com `GEMINI_API_KEY` autorizada.
  4. Itens operacionais pré-escala: rate limit distribuído (Redis/Upstash), scheduler para `eligibilityDays` de indicações, verificação DNS TXT/CNAME para domínios personalizados e biblioteca QR ISO/IEC 18004 caso leitura por câmera genérica seja exigida.


## Fase 4.1 · Roteiro de homologação

Trabalhar em C:\Users\vitor\app-academia. Preservar as alterações locais anteriores. O projeto Moviq é independente. Acompanhar os critérios por seção em MASTER_TASKS.md.

1. Use uma base de homologação PostgreSQL isolada. Confira o destino antes de executar npm run db:deploy e npm run db:generate. Aplique apenas as migrações pendentes. Não use reset. Faça backup antes de atualizar ambientes com dados reais.
2. Execute npm run typecheck, npm run lint, npm test e npm run build. Com o build pronto, execute npm run test:http na base local. Consulte TEST_REPORT.md e as restrições de IMPORT_RULES.md.
3. No personal, abra Exercícios e crie um exercício particular com mídia autorizada. Em Fichas, use apenas pares profissionalmente validados. Configure cargas diferentes, salve um conjunto, marque bloqueios e agrupe um bi-set. No aluno, selecione o ambiente em /app/academias. Teste Aparelho ocupado, adiamento, retomada sem rede e retorno da conexão. Confira o histórico em /personal/academias e a ficha original.
4. Em /academia, configure duas organizações e vincule o mesmo paciente. Use /app/permissoes para liberar um registro em apenas uma clínica. Compare a visão da recepção e do profissional, retire o consentimento e repita. Tente horários conflitantes e alteração de prescrição fora da área do profissional.
5. Em /personal/programas, duplique um modelo e aplique a dois alunos. Edite apenas uma cópia. Em /personal/periodizacao, altere o ciclo futuro, confira Minha Rotina e a liberação programada. Use /admin/programas para conferir autoria, fontes e revisão independente. A ativação contínua do worker requer configuração do ambiente de operação.
6. Importe os modelos em /personal/importar e /nutri/importar, incluindo duplicatas e linhas inválidas. Revise rascunhos e confirme a preservação de dados ao arquivar vínculos importados.
7. Em Consultoria, crie plano e cobranças, configure lembretes, confira o CSV, envie um comprovante por /app/consultoria e confira pagamentos parciais e totais. Revogue o WhatsApp e abra novamente o atalho. Verifique em telas pequenas, com teclado e leitor de tela.
8. Antes de produção, validar regras e referências com profissionais, obter parecer jurídico, conferir armazenamento privado, backups e restauração. Nada nesta execução autoriza publicação externa ou cobrança real.
