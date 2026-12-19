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
