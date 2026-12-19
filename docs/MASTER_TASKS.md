# MASTER TASKS — Fila Permanente Fases 1 e 2 (ApexFit)

> Estados oficiais: `Concluída` | `Em desenvolvimento` | `Em revisão` | `Em testes` | `Bloqueada` | `Pendente`.

## 1. Fase 1 — Entregue e Validada (`commit 1640fe8`)
- **Frente A — Fundação, Auth, Multitenancy, Admin & LGPD:** `Concluída` (`fase02.test.mts` 9/9, `fase1_assessments_lgpd.test.mts` 4/4).
- **Frente B — Biblioteca, Portal Personal, Execução, Aparelho Ocupado:** `Concluída` (`fase03_fase04.test.mts` 9/9, `fase06_execution_engine.test.mts` 8/8, `fase1_hybrid_busy_dashboard.test.mts` 1/1).
- **Frente C — Mídias 3D Exercícios:** `12/1.339` aprovados (`Concluída`); `1.327` pendentes (`Bloqueada` por cota Gemini Nano Banana — ver `docs/BLOCKED_TASKS.md`).
- **Frente D — Avaliação Física, Anamnese & Fotos Privadas:** `Concluída`.
- **Frente E — Running Avançado & PoC GPS:** `Concluída` (`fase1_running_advanced.test.mts` 3/3).
- **Frente G — Auditoria de Segurança Fase 1:** `Concluída` (`0 HIGH`, `4 MEDIUM` + `5 LOW` remediados).

## 2. Fase 2 — Acompanhamento Diário, Engajamento e Retenção (`Concluída`)

| ID | Módulo | Tarefa / Subtarefa | Prioridade | Agente | Status | Evidência / Teste |
| :--- | :--- | :--- | :---: | :---: | :---: | :--- |
| `F2-DB` | Banco de Dados | Migration aditiva `20261219180000_fase2_complete_schema` (Check-in, ScheduledNotification, RetentionAlertResolution, GamificationConfig, StudentAchievement, XpTransaction, StudentChallenge) | P0 | Neon | `Concluída` | `prisma migrate deploy` + `generate` (zero `DROP`) |
| `F2-M1` | Minha Rotina | Dashboard diário, calendário diário/semanal/mensal, 6 status + reagendamento, hábitos personalizados e reflexão de avaliações publicadas | P0 | Carbon / Neon | `Concluída` | `/app/rotina`, `tests/fase2_complete.test.mts` (1) |
| `F2-M1B` | Check-in Diário | Humor, disposição, sono (qualidade/horas), cansaço, recuperação, motivação, `shareWithTrainer` preservado em update e fila offline | P0 | Carbon | `Concluída` | `/api/student/routine/checkin`, `/api/trainer/students/[studentId]/checkins` |
| `F2-M2` | Hidratação Inteligente | Presets `200..1000 ml` + favoritos, `lastLoggedAt`, comparativos semanal/mensal, matriz visual de blocos, meta configurável pelo personal e suspensão de lembretes somente do dia atual | P0 | Carbon | `Concluída` | `/app/hidratacao`, `/api/trainer/students/[studentId]/hydration-goal`, `tests/fase2_complete.test.mts` (2) |
| `F2-M2B` | Glassmorphism 3D | Esfera transparente SVG com ondas animadas em 2 camadas, cáusticas, bolhas ascendentes, reflexos especulares, celebração ao atingir meta e `prefers-reduced-motion` | P0 | Carbon | `Concluída` | `src/components/hydration/HydrationGlassOrb.tsx` |
| `F2-M3` | Notificações Inteligentes | `ScheduledNotification` idempotente, janela/dias/suspensão de hidratação, filtro por categorias, lista de lembretes agendados, `EVENT_TYPES` completos e validação HTTPS pushSubscription | P0 | Carbon / Neon | `Concluída` | `/app/notificacoes`, `/api/notifications`, `/api/notifications/preferences` |
| `F2-M4` | Inteligência de Retenção | Regras configuráveis com toggles individuais, classificação transparente Verde/Amarelo/Vermelho, `STUDENT_RETURNED`, `GOAL_NOT_MET`, resolução sem duplicação, gráfico 30d e fotos compartilhadas (vínculos `ACTIVE`) | P0 | Neon / Carbon | `Concluída` | `/personal/retencao`, `/api/trainer/retention/resolve`, `tests/fase2_complete.test.mts` (3) |
| `F2-M5` | Gamificação | Catálogo com 16 medalhas metálicas 3D, XP/Níveis configuráveis, anti-farm (teto diário treino/corrida e 1 XP água/dia sem premiar excessos), streaks respeitando descanso prescrito e desafios semanais/mensais | P0 | Neon / Carbon | `Concluída` | `/app/conquistas`, `AchievementMedal.tsx`, `tests/fase2_complete.test.mts` (4) |
| `F2-M6` | Home & Perfil Mobile | Integração compacta na Home (`/app`) com badge de notificações, rotina, água `+250 ml`, corrida e nível/sequência + atalho Conquistas no `/app/perfil` | P1 | Carbon | `Concluída` | `/app`, `/app/perfil`, `/personal/alunos/[studentId]` |
| `F2-QA` | Testes & Auditoria | Auditoria independente (`2 HIGH`, `6 MEDIUM`, `9 LOW` corrigidos), regressão Fase 1 + Fase 2 (`44/44` em 9 suítes) e `next build` (`64/64`) | P0 | Auditor / Neon | `Concluída` | `docs/TEST_REPORT.md` (`task-2668`) |
| `F2-BLK` | Externos / Dispositivos | Mídias 3D `Lote 03+`, arte 3D mascote corrida, VAPID Web Push em segundo plano e Capacitor GPS | P2 | Externo | `Bloqueada` | Ver `docs/BLOCKED_TASKS.md` |


---

## Fase 3 — Ecossistema Multiprofissional, Nutrição, Lojistas & Pipeline Visual (CONCLUÍDO)

| ID | Módulo | Descrição | Status | Evidência |
| --- | --- | --- | --- | --- |
| F3-01 | DB / Migration | Migration aditiva `20261219220000_fase3_ecosystem_schema` (zero `DROP`) com 21 novos modelos, enums e extensões | CONCLUÍDO | `prisma migrate deploy` exit 0 |
| F3-02 | Multiprofissional & RBAC | Cadastro em 7 combinações (`PENDING`), aprovação admin, seletor de ambiente, convites seguros (48-bit, atômicos, check de e-mail e status `APPROVED`), vínculo duplo Personal + Nutri e desvinculação preservando histórico | CONCLUÍDO | `tests/fase3_ecosystem_integration.test.mts` |
| F3-03 | Motor de Nutrição & TACO | `calculator.ts` determinístico (equivalência `equivalentPortionGrams * proportionPct / 100`, sem divisão igual de peso, medidas caseiras validadas, alertas de segurança, lista de compras), seed TACO 4ª ed. e alimentos personalizados isolados | CONCLUÍDO | `tests/fase3_nutrition_engine.test.mts` (10/10) |
| F3-04 | Portal Nutricionista (`/nutri/*`) | Dashboard, Pacientes, Ficha/Anamnese/Meta hídrica, Alimentos, Construtor de Planos (3 modalidades), Agenda sincronizada com Rotina e Retenção | CONCLUÍDO | `next build` 107/107 |
| F3-05 | App Aluno — Alimentação & Compras | `/app/alimentacao` (calculadora flexível + log), `/app/alimentacao/compras` (lista 7 dias), integração com `getStudentRoutine()` | CONCLUÍDO | `tests/fase3_ecosystem_integration.test.mts` |
| F3-06 | Portal Lojista & Vitrine (`/lojista/*`, `/app/produtos/*`) | CRUD com upload real (magic bytes + EXIF strip), compliance, moderação, cupons com validade BRT, campanhas exclusivamente opt-in (zero segmentação de saúde), métricas deduplicadas | CONCLUÍDO | `tests/fase3_ecosystem_integration.test.mts` |
| F3-07 | Admin Fase 3 (`/admin`) | Abas Multiprofissional, Moderação e Pipeline Visual | CONCLUÍDO | `next build` 107/107 |
| F3-08 | Pipeline Visual Contínuo | `scripts/visual-pipeline/daily-queue.ts` + docs `EXERCISE_VISUAL_GUIDELINES.md`, `NUTRITION_RULES.md`, `NUTRITION_MEDIA_QUEUE.md` + 5 arquivos de fila | CONCLUÍDO (geração de GIFs pausada por cota Nano Banana) | `1340` exercícios, `12` imgs, `13` anims, `1328` pendentes |
| F3-09 | Auditoria de Segurança & LGPD | Auditoria independente concluída; 18 achados reais remediados no código (path traversal, magic bytes, escopo anamnese/mealLog, convite atômico + entropia, campanhas opt-in, crash `/nutri/agenda`, exportação LGPD Fase 3) | CONCLUÍDO | `typecheck` 0, `lint` 0, `57/57` testes, `build` 107/107 |


## Fase 4 — Ecossistema Comercial SaaS (Concluída em Homologação)
| ID | Módulo | Descrição | Prioridade | Agente | Status | Evidências |
| --- | --- | --- | --- | --- | --- | --- |
| F4-01 | DB / Prisma | Migration aditiva `20261219233000_fase4_commercial_saas_schema` (712 linhas, zero `DROP`) | P0 | Gemini Neon / Carbon | CONCLUÍDO | PostgreSQL migrado (8 migrations), Prisma Client 7.10.1 |
| F4-02 | Billing & Gateway | `state-machine.ts`, `gateway.ts` (Asaas v3 Sandbox + `SANDBOX_LOCAL`), `entitlements.ts`, `service.ts` + 7 APIs | P0 | Gemini Carbon | CONCLUÍDO | `fase4_billing_finance.test.mts` (pass) |
| F4-03 | Marketplace & CRM | Perfil público opt-in, fila de verificação admin, busca, leads CRM (6 estados) | P1 | Gemini Carbon | CONCLUÍDO | `fase4_commercial_ecosystem.test.mts` (pass) |
| F4-04 | Clube de Benefícios & QR | Benefícios locais, passaporte sem dados clínicos, token 64-bit SHA-256 de uso único | P1 | Gemini Carbon | CONCLUÍDO | `fase4_commercial_ecosystem.test.mts` (pass) |
| F4-05 | Indicações, Funil & Onboarding | Códigos anti-autoindicação, recompensa/estorno real, funil allowlist e checklist | P1 | Gemini Carbon | CONCLUÍDO | `fase4_billing_finance.test.mts` (pass) |
| F4-06 | Organizações / White Label | Multi-unidade, equipe (`canAccessClinicalNotes: false`), branding hex seguro | P1 | Gemini Carbon | CONCLUÍDO | `fase4_commercial_ecosystem.test.mts` (pass) |
| F4-07 | Chat & Eventos | Chat restrito a vínculos ativos (`MERCHANT_DM_FORBIDDEN`), eventos -> Minha Rotina, desafios seguros | P1 | Gemini Carbon | CONCLUÍDO | `fase4_commercial_ecosystem.test.mts` (pass) |
| F4-08 | UIs Fase 4 (Refs 1–4) | Landing, `/planos`, `/checkout/[planSlug]`, `/admin/financeiro`, `/profissionais`, `/app/clube`, `/lojista/validar-beneficio`, `/financeiro`, `/indicacoes`, `/onboarding`, `/academia`, `/mensagens`, `/personal/eventos`, `/app/eventos` | P0 | Gemini Carbon | CONCLUÍDO | `next build` 197 rotas |
| F4-09 | Auditoria de Segurança | Revisão independente (`research`) + remediação de H-01..H-09, M-01..M-10 e L-01..L-11 | P0 | Auditor Independente | CONCLUÍDO | `docs/SECURITY_AUDIT.md`, 60/60 testes |
