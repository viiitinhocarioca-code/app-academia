# Progresso Real do Projeto — ApexFit

> Atualizado ao concluir integralmente a **Fase 2** (`44/44` testes em 9 suítes, `next build` 64/64 páginas, auditoria independente remediada).

## 1. Base Entregue na Fase 1 (`commit 1640fe8`)

| Área / Funcionalidade | Status | Evidência Verificada |
| :--- | :---: | :--- |
| Autenticação, Multitenancy, LGPD Export & `/admin` | Concluída | `tests/fase02.test.mts` (9/9) + `tests/fase1_assessments_lgpd.test.mts` (4/4) |
| Biblioteca (1.339 exercícios) + Portal do Personal | Concluída | `tests/fase03_fase04.test.mts` (9/9) |
| Animações 3D (12 ativos / 1.324 bloqueados / 1.327 pendentes) | Parcial (Cota) | `docs/EXERCISE_MEDIA_QUEUE.json` |
| Motor de Execução, Cronômetro, Aparelho Ocupado & Treino Híbrido | Concluída | `tests/fase06_execution_engine.test.mts` (8/8) + `tests/fase1_hybrid_busy_dashboard.test.mts` (1/1) |
| Avaliação Física, Anamnese & Fotos Privadas (EXIF JPEG/PNG/WebP) | Concluída | `tests/fase1_assessments_lgpd.test.mts` (4/4) |
| Running Avançado (GPS/ruído, Auto-Pause, Pace, Áudio, PoC) | Concluída | `tests/fase1_running_advanced.test.mts` (3/3) + `docs/GPS_POC_REPORT.md` |
| Fluxo E2E `1->13` & Produção | Concluída | `tests/fase08_e2e_audit.test.mts` (1/1) |

## 2. Entregas da Fase 2 (Concluídas e Validadas)

| Módulo | Entrega | Status | Evidência |
| :--- | :--- | :---: | :--- |
| Schema Aditivo | Migration `20261219180000_fase2_complete_schema` (261 linhas, zero `DROP`) | Concluída | `prisma migrate deploy` + `generate` |
| Módulo 1 — Minha Rotina | Visões Diária/Semanal/Mensal, 6 status, reagendamento, hábitos pessoais, check-in diário/sono com privacidade e fila offline | Concluída | `/app/rotina`, `tests/fase2_complete.test.mts` |
| Módulo 2 — Hidratação Inteligente | Presets `200..1000 ml`, matriz semanal, comparativos semanal/mensal, esfera Glassmorphism 3D SVG animada, meta pelo personal e janela/suspensão de lembretes | Concluída | `/app/hidratacao`, `HydrationGlassOrb.tsx` |
| Módulo 3 — Notificações Inteligentes | `ScheduledNotification` idempotente, suspensão somente do dia ao bater meta, filtro por categorias, `EVENT_TYPES` completos e validação HTTPS pushSubscription | Concluída | `/app/notificacoes`, `/api/notifications*` |
| Módulo 4 — Inteligência de Retenção | Toggles individuais de regras, classificação Verde/Amarelo/Vermelho transparente, `STUDENT_RETURNED`, `GOAL_NOT_MET`, resolução sem duplicação, gráfico 30d e fotos compartilhadas (`ACTIVE`) | Concluída | `/personal/retencao`, `/api/trainer/retention/resolve` |
| Módulo 5 — Gamificação | 16 medalhas metálicas 3D, XP/níveis configuráveis, teto diário de treino/corrida e 1 XP água/dia (anti-excesso), streaks com descanso prescrito e desafios semanais/mensais | Concluída | `/app/conquistas`, `AchievementMedal.tsx` |
| Módulo 6 — Home & Perfil | Cards compactos integrados na Home (`/app`) com badge de notificações, rotina, água `+250 ml`, corrida e nível/sequência + check-ins/meta água no perfil do aluno no portal do personal | Concluída | `/app`, `/app/perfil`, `/personal/alunos/[studentId]` |
| Módulo 7 & 8 — Segurança, Regressão & Build | Auditoria independente (`2 HIGH`, `6 MEDIUM`, `9 LOW` remediados) + `typecheck` (0), `lint` (0), **`44/44` testes em 9 suítes** e **`next build` (64/64)** | Concluída | `docs/TEST_REPORT.md` |

## 3. Pendências / Bloqueios Externos
Ver [BLOCKED_TASKS.md](file:///C:/Users/vitor/app-academia/docs/BLOCKED_TASKS.md) para itens dependentes de cota de IA (`Lote 03+` 3D) ou aparelhos físicos reais (VAPID Web Push e GPS nativo via Capacitor).


## Fase 3 — Ecossistema Multiprofissional (2026-12-19)

- **Status:** CONCLUÍDA E VALIDADA (`next build` 107/107, `typecheck` 0, `lint` 0, `11/11` suítes / `57/57` testes verdes).
- **Schema:** Migration aditiva `20261219220000_fase3_ecosystem_schema` aplicada (zero `DROP`).
- **Módulos entregues:**
  - Cadastro multiprofissional unificado (`/cadastro-profissional`, 7 combinações iniciando `PENDING`).
  - Seletor de ambiente (`WorkspaceSwitcher`) sem logout entre Personal, Nutricionista, Lojista, Admin e Aluno.
  - Portal do Nutricionista (`/nutri`, `/pacientes`, `/pacientes/[studentId]`, `/alimentos`, `/planos/novo`, `/agenda`, `/retencao`).
  - Área do Aluno expandida (`/app/alimentacao`, `/app/alimentacao/compras`, `/app/produtos`, `/app/produtos/[id]`, Profissionais Vinculados em `/app/perfil`, opt-in comercial em `/app/notificacoes`, `NUTRITION` ativo em Minha Rotina).
  - Portal do Lojista (`/lojista`, `/produtos`, `/cupons`, `/campanhas`, `/perfil`) + upload seguro de fotos reais.
  - Painel Admin expandido (abas Multiprofissional, Moderação e Pipeline Visual).
  - Pipeline visual contínuo (`scripts/visual-pipeline/daily-queue.ts`): **1340** exercícios ativos, **12** imagens aprovadas, **13** animações aprovadas, **1328** pendentes (lote recomendado: 10).
- **Auditoria independente:** Todos os achados High/Medium/Low aplicáveis remediados antes do build final.
- **Pendência para git:** Aguardando autorização explícita do usuário para `git commit` / `git push`.


## Checkpoint Visual — Lote 03 Parcial (2026-12-19)

- **Fase 3 enviada ao GitHub:** commit `30fd09e` em `main`.
- **Cobertura atual (PostgreSQL):** **15** imagens de referência aprovadas (+3), **13** animações aprovadas, **1.328** exercícios ainda sem animação completa.
- **Publicados nesta rodada (3/5 do Lote 03, `800×800` JPEG):**
  - `Supino Inclinado com Halteres` (`cmxo57jay000ijgohd9uxhb5i`, 33 KB)
  - `Remada Curvada com Barra` (`cmxo57jbt000ojgohhrn0dnem`, 35 KB)
  - `Prancha Abdominal Isométrica` (`cmxo57je50018jgohzrecw8me`, 20 KB)
- **Retidos por QA biomecânico + cota (2/5 do Lote 03):**
  - `Crucifixo na Polia Cruzada` (`cmxo57jb8000kjgoh2wmkx5r8`) — defeito de cabos/pilha na tentativa 1; tentativa 2 retornou `429 RESOURCE_EXHAUSTED`.
  - `Mesa Flexora` (`cmxo57jd3000yjgohwc90l3kv`) — placas flutuantes/came incorreto na tentativa 1; refinamento retornou `429 RESOURCE_EXHAUSTED`.
- **Telemetria real de cota Nano Banana:** ~6 gerações bem-sucedidas na janela antes do bloqueio `RESOURCE_EXHAUSTED` (reset indicado: ~44h45m).


## Fase 4 — Ecossistema Comercial SaaS (Concluída em Homologação)
- **Migration aditiva:** `20261219233000_fase4_commercial_saas_schema` aplicada (8 migrations no total, zero `DROP`).
- **Billing, Assinaturas & Gateway:** precificação determinística no servidor, planos flexíveis gerenciados no `/admin/financeiro`, `AsaasGatewayAdapter` (API v3 Sandbox padrão) + `SandboxLocalGatewayAdapter` com trava dupla de produção (`ASAAS_ENV=production` + `BILLING_LIVE_ENABLED=true`).
- **Marketplace, Clube QR & Indicações:** perfil público opt-in + verificação admin, CRM de leads, benefícios locais + passaporte digital sem dados clínicos (token de uso único 64-bit), indicações com bloqueio de autoindicação e estorno real.
- **Organizações White Label, Chat & Eventos:** multi-unidade com `canAccessClinicalNotes: false` por padrão, chat bloqueado para DM não solicitada de lojistas (`MERCHANT_DM_FORBIDDEN`), eventos esportivos sincronizados em `Minha Rotina`, desafios coletivos seguros.
- **Interfaces (4 referências visuais):** Landing comercial, `/planos` (toggle Mensal/Anual + "Mais Popular"), `/checkout/[planSlug]`, `/admin/financeiro` (MRR/ARR/Churn/CSV), `/profissionais`, `/app/clube`, `/lojista/validar-beneficio`, `/financeiro`, `/indicacoes`, `/onboarding`, `/academia`, `/mensagens`, `/personal/eventos`, `/app/eventos`.
- **Segurança:** auditoria independente executada; **H-01..H-09** e principais **MEDIUM/LOW** remediados e documentados em `docs/SECURITY_AUDIT.md`.
- **Verificação final:** `typecheck` 0 erros | `lint` 0 erros/warnings | `test` **13/13 suítes (60/60 testes)** | `next build` **197 rotas únicas** (56 estáticas, 141 dinâmicas).
- **Cobranças reais:** **DESABILITADAS** (`SANDBOX_LOCAL` / Asaas Sandbox). **Push GitHub:** aguardando autorização explícita do usuário.


## Fase 4.1 · Em homologação parcial

O checkpoint anterior foi reaberto. As três etapas ainda exigem revisão. A referência atual para testes é docs/TEST_REPORT.md. As tarefas abertas estão em docs/MASTER_TASKS.md e docs/BLOCKED_TASKS.md.

- A · Fichas e sessões reutilizam o motor existente. A escolha de alternativas valida região, movimento, equipamento, prescrição própria e bloqueios. A alteração é pontual. O editor inclui conjuntos reutilizáveis, blocos, sub-séries e instruções. Ambientes têm inventário. Exercícios particulares permitem solicitar revisão e usar mídia privada nova.
- B · Cadastro institucional, equipe, consultas, painel, tarefas e notas usam as organizações existentes. A nova autorização por registro delimita a clínica em que uma informação pessoal pode ser usada. A migração não concede acesso retroativo.
- C · Programas, cópias individuais, aprovação oficial, periodização versionada, rascunhos importados, mensalidades, alertas e contatos por WhatsApp têm fluxos integrados. O modo viagem exige autorização anterior. Nenhum pagamento real é processado.
- Conteúdo · Capa original em public/programas-forca.png. A revisão dos exercícios e dos programas permanece humana. Não houve publicação de material clínico ou prescrição automática.
