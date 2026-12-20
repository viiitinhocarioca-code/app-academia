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


## Fase 4.1 · Controle de homologação

As três etapas permanecem abertas. Cada linha é um critério a verificar. Em revisão indica conferência pendente, inclusive nas áreas em que os testes automatizados passaram. O escopo de 4.1-D continua excluído. Consulte TEST_REPORT.md e BLOCKED_TASKS.md para distinguir evidências e pendências.

A ordem de integração é catálogo e autorização, prescrição e sessão, organização e consentimento, programas e calendário, importação e financeiro, regressão e homologação. A classificação profissional e o parecer jurídico são externos.

### 5. Classificação avançada dos exercícios · Em desenvolvimento

- 5.1 · Em desenvolvimento · Identificador único.
- 5.2 · Em desenvolvimento · Nome em português.
- 5.3 · Em desenvolvimento · Nome em inglês.
- 5.4 · Em desenvolvimento · Grupo muscular principal.
- 5.5 · Em desenvolvimento · Região muscular enfatizada.
- 5.6 · Em desenvolvimento · Grupos musculares secundários.
- 5.7 · Em desenvolvimento · Padrão de movimento.
- 5.8 · Em desenvolvimento · Articulações envolvidas.
- 5.9 · Em desenvolvimento · Ângulo de execução.
- 5.10 · Em desenvolvimento · Tipo de pegada.
- 5.11 · Em desenvolvimento · Equipamento utilizado.
- 5.12 · Em desenvolvimento · Modalidade de execução.
- 5.13 · Em desenvolvimento · Exercício unilateral ou bilateral.
- 5.14 · Em desenvolvimento · Tipo de resistência.
- 5.15 · Em desenvolvimento · Características de estabilidade.
- 5.16 · Em desenvolvimento · Nível de complexidade.
- 5.17 · Em desenvolvimento · Variações relacionadas.
- 5.18 · Em desenvolvimento · Alternativas autorizadas.
- 5.19 · Em desenvolvimento · Referências técnicas.
- 5.20 · Bloqueado · Status de validação profissional.
- 5.21 · Em desenvolvimento · Grupo muscular: peitoral.
- 5.22 · Em desenvolvimento · Região enfatizada: porção clavicular.
- 5.23 · Em desenvolvimento · Padrão de movimento: empurrar horizontal ou inclinado, conforme classificação técnica.
- 5.24 · Em desenvolvimento · Equipamento: máquina.
- 5.25 · Em desenvolvimento · Variações relacionadas: halteres, barra ou outro equipamento compatível.

### 6. Migração da biblioteca existente · Em desenvolvimento

- 6.1 · Em desenvolvimento · Identificadores.
- 6.2 · Em desenvolvimento · Imagens.
- 6.3 · Em desenvolvimento · GIFs.
- 6.4 · Em desenvolvimento · Históricos.
- 6.5 · Em desenvolvimento · Vínculos com fichas de treino.
- 6.6 · Em desenvolvimento · Cargas registradas.
- 6.7 · Em desenvolvimento · Estatísticas.

### 7. Função Aparelho Ocupado · Em revisão

- 7.1 · Em revisão · Substituir exercício.
- 7.2 · Em revisão · Realizar exercício posteriormente.
- 7.3 · Em revisão · Solicitar orientação ao personal.

### 8. Motor inteligente de substituição · Em revisão

- 8.1 · Em revisão · Objetivo do exercício.
- 8.2 · Em revisão · Grupo muscular.
- 8.3 · Em revisão · Região enfatizada.
- 8.4 · Em revisão · Padrão de movimento.
- 8.5 · Em revisão · Características biomecânicas relevantes.
- 8.6 · Em revisão · Modalidade de execução.
- 8.7 · Em revisão · Restrições individuais.
- 8.8 · Em revisão · Compatibilidade com os equipamentos disponíveis.
- 8.9 · Em revisão · Alternativa compatível e autorizada.
- 8.10 · Em revisão · Alternativa que exige aprovação profissional.
- 8.11 · Em revisão · Alternativa incompatível.

### 9. Configuração de alternativas pelo personal · Em revisão

- 9.1 · Em revisão · Autorize substituições.
- 9.2 · Em revisão · Selecione exercícios alternativos.
- 9.3 · Em revisão · Configure séries específicas.
- 9.4 · Em revisão · Configure repetições específicas.
- 9.5 · Em revisão · Configure cargas ou orientações de carga.
- 9.6 · Em revisão · Configure descansos.
- 9.7 · Em revisão · Defina métodos de treinamento compatíveis.
- 9.8 · Em revisão · Bloqueie determinadas alternativas.

### 10. Registro da substituição · Em revisão

- 10.1 · Em revisão · Exercício originalmente prescrito.
- 10.2 · Em revisão · Exercício efetivamente executado.
- 10.3 · Em revisão · Motivo da alteração.
- 10.4 · Em revisão · Data e horário.
- 10.5 · Em revisão · Séries.
- 10.6 · Em revisão · Repetições.
- 10.7 · Em revisão · Carga utilizada.
- 10.8 · Em revisão · Autorização correspondente.

### 11. Reorganização dos exercícios · Em revisão

- 11.1 · Em revisão · Circuitos.
- 11.2 · Em revisão · Bi-sets.
- 11.3 · Em revisão · Tri-sets.
- 11.4 · Em revisão · Sequências obrigatórias.
- 11.5 · Em revisão · Métodos dependentes de ordem.
- 11.6 · Em revisão · Etapas de aquecimento prescritas.

### 12. Biblioteca de academias e equipamentos · Em desenvolvimento

- 12.1 · Em desenvolvimento · Nome.
- 12.2 · Em desenvolvimento · Unidade.
- 12.3 · Em desenvolvimento · Localização.
- 12.4 · Em desenvolvimento · Fotografias.
- 12.5 · Em desenvolvimento · Equipamentos disponíveis.
- 12.6 · Em desenvolvimento · Marca.
- 12.7 · Em desenvolvimento · Modelo.
- 12.8 · Em desenvolvimento · Categoria.
- 12.9 · Em desenvolvimento · Características relevantes.
- 12.10 · Em desenvolvimento · Exercícios associados.
- 12.11 · Em desenvolvimento · Academia convencional.
- 12.12 · Em desenvolvimento · Academia de hotel.
- 12.13 · Em desenvolvimento · Condomínio.
- 12.14 · Em desenvolvimento · Estúdio.
- 12.15 · Em desenvolvimento · Residência.
- 12.16 · Em desenvolvimento · Ambiente externo.

### 13. Seleção da academia pelo aluno · Em revisão

- 13.1 · Em revisão · Academia principal.
- 13.2 · Em revisão · Outras academias frequentadas.
- 13.3 · Em revisão · Ambiente de treinamento atual.

### 14. Exercícios personalizados · Em desenvolvimento

- 14.1 · Em desenvolvimento · Nome.
- 14.2 · Em desenvolvimento · Grupo muscular.
- 14.3 · Em desenvolvimento · Região enfatizada.
- 14.4 · Em desenvolvimento · Equipamento.
- 14.5 · Em desenvolvimento · Descrição.
- 14.6 · Em desenvolvimento · Instruções.
- 14.7 · Em desenvolvimento · Fotografia.
- 14.8 · Em desenvolvimento · Vídeo.
- 14.9 · Em desenvolvimento · GIF, quando aplicável.
- 14.10 · Em desenvolvimento · Observações.
- 14.11 · Em desenvolvimento · Características da execução.

### 15. Métodos avançados de musculação · Em desenvolvimento

- 15.1 · Em desenvolvimento · Séries tradicionais.
- 15.2 · Em desenvolvimento · Séries de aquecimento.
- 15.3 · Em desenvolvimento · Séries preparatórias.
- 15.4 · Em desenvolvimento · Drop set.
- 15.5 · Em desenvolvimento · Bi-set.
- 15.6 · Em desenvolvimento · Tri-set.
- 15.7 · Em desenvolvimento · Supersérie.
- 15.8 · Em desenvolvimento · Rest-pause.
- 15.9 · Em desenvolvimento · Pirâmide crescente e decrescente.
- 15.10 · Em desenvolvimento · Circuitos.
- 15.11 · Em desenvolvimento · Isometria.
- 15.12 · Em desenvolvimento · Séries com cadência.
- 15.13 · Em desenvolvimento · Séries por duração.
- 15.14 · Em desenvolvimento · RPE.
- 15.15 · Em desenvolvimento · RIR.

### 16. Estrutura de séries avançadas · Em desenvolvimento

- 16.1 · Em desenvolvimento · Blocos.
- 16.2 · Em desenvolvimento · Exercícios agrupados.
- 16.3 · Em desenvolvimento · Séries.
- 16.4 · Em desenvolvimento · Sub-séries.
- 16.5 · Em desenvolvimento · Etapas.
- 16.6 · Em desenvolvimento · Intervalos.
- 16.7 · Em desenvolvimento · Ordem de execução.
- 16.8 · Em desenvolvimento · Parâmetros prescritos.
- 16.9 · Em desenvolvimento · Valores efetivamente realizados.

### 17. Experiência do aluno durante métodos avançados · Em desenvolvimento

- 17.1 · Em desenvolvimento · Executar a primeira etapa.
- 17.2 · Em desenvolvimento · Ajustar a carga conforme prescrição.
- 17.3 · Em desenvolvimento · Executar a etapa seguinte.
- 17.4 · Em desenvolvimento · Finalizar o bloco.
- 17.5 · Em desenvolvimento · Iniciar o descanso programado.
- 17.6 · Em desenvolvimento · Executar exercício A.
- 17.7 · Em desenvolvimento · Executar exercício B.
- 17.8 · Em desenvolvimento · Realizar descanso.
- 17.9 · Em desenvolvimento · Iniciar a próxima sequência.
- 17.10 · Em desenvolvimento · Etapa atual.
- 17.11 · Em desenvolvimento · Próxima etapa.
- 17.12 · Em desenvolvimento · Séries.
- 17.13 · Em desenvolvimento · Repetições.
- 17.14 · Em desenvolvimento · Carga.
- 17.15 · Em desenvolvimento · Intervalo.
- 17.16 · Em desenvolvimento · Orientações do personal.

### 18. Auditoria da central de execução do treino · Em desenvolvimento

- 18.1 · Em desenvolvimento · Contador de séries.
- 18.2 · Em desenvolvimento · Cronômetro.
- 18.3 · Em desenvolvimento · Registro de cargas.
- 18.4 · Em desenvolvimento · Registro de repetições.
- 18.5 · Em desenvolvimento · Histórico.
- 18.6 · Em desenvolvimento · Animações.
- 18.7 · Em desenvolvimento · Persistência.
- 18.8 · Em desenvolvimento · Funcionamento offline.
- 18.9 · Em desenvolvimento · Cronômetro automático ao concluir uma série.
- 18.10 · Em desenvolvimento · Exibição da última carga utilizada.
- 18.11 · Em desenvolvimento · Ajuste rápido de cargas.
- 18.12 · Em desenvolvimento · Desfazer registro de série.
- 18.13 · Em desenvolvimento · Feedback sonoro.
- 18.14 · Em desenvolvimento · Feedback tátil.
- 18.15 · Em desenvolvimento · Reorganização autorizada dos exercícios.
- 18.16 · Em desenvolvimento · Função aparelho ocupado.
- 18.17 · Em desenvolvimento · Recuperação da sessão após fechamento.
- 18.18 · Em desenvolvimento · Continuidade do cronômetro nas condições suportadas pela plataforma.

### 19. Objetivo do módulo · Em revisão

- 19.1 · Em revisão · Clínicas multidisciplinares.
- 19.2 · Em revisão · Centros de acompanhamento nutricional.
- 19.3 · Em revisão · Estúdios de treinamento.
- 19.4 · Em revisão · Academias.
- 19.5 · Em revisão · Empresas que oferecem serviços integrados de treinamento e nutrição.

### 20. Cadastro institucional · Em desenvolvimento

- 20.1 · Em desenvolvimento · Nome da clínica.
- 20.2 · Em desenvolvimento · Identificação comercial.
- 20.3 · Em desenvolvimento · Logotipo.
- 20.4 · Em desenvolvimento · Unidades.
- 20.5 · Em desenvolvimento · Endereços.
- 20.6 · Em desenvolvimento · Informações de contato.
- 20.7 · Em desenvolvimento · Horários.
- 20.8 · Em desenvolvimento · Gestores.
- 20.9 · Em desenvolvimento · Profissionais.
- 20.10 · Em desenvolvimento · Recepcionistas.
- 20.11 · Em desenvolvimento · Serviços disponibilizados.

### 21. Gestão de equipes · Em desenvolvimento

- 21.1 · Em desenvolvimento · Convide profissionais.
- 21.2 · Em desenvolvimento · Organize equipes.
- 21.3 · Em desenvolvimento · Vincule profissionais às unidades.
- 21.4 · Em desenvolvimento · Defina funções administrativas.
- 21.5 · Em desenvolvimento · Distribua pacientes.
- 21.6 · Em desenvolvimento · Configure permissões.
- 21.7 · Em desenvolvimento · Gerencie desligamentos.
- 21.8 · Em desenvolvimento · Controle o status dos vínculos.

### 22. Cadastro único do paciente · Em revisão

- 22.1 · Em revisão · Personal trainer.
- 22.2 · Em revisão · Nutricionista.
- 22.3 · Em revisão · Equipe autorizada.
- 22.4 · Em revisão · Outros profissionais em futuras expansões.

### 23. Painel de acompanhamento integrado · Em desenvolvimento

- 23.1 · Em desenvolvimento · Treinos programados.
- 23.2 · Em desenvolvimento · Treinos realizados.
- 23.3 · Em desenvolvimento · Corridas.
- 23.4 · Em desenvolvimento · Avaliações físicas.
- 23.5 · Em desenvolvimento · Evolução corporal.
- 23.6 · Em desenvolvimento · Alimentação.
- 23.7 · Em desenvolvimento · Hidratação.
- 23.8 · Em desenvolvimento · Consultas.
- 23.9 · Em desenvolvimento · Check-ins.
- 23.10 · Em desenvolvimento · Metas.
- 23.11 · Em desenvolvimento · Orientações compartilhadas.
- 23.12 · Em desenvolvimento · Histórico de acompanhamento.

### 24. Plano de acompanhamento multidisciplinar · Em desenvolvimento

- 24.1 · Em desenvolvimento · Personal responsável pelo programa de musculação.
- 24.2 · Em desenvolvimento · Treinador responsável pela preparação para corrida.
- 24.3 · Em desenvolvimento · Nutricionista responsável pelo plano alimentar.
- 24.4 · Em desenvolvimento · Recepção responsável pelos agendamentos.
- 24.5 · Em desenvolvimento · Definir tarefas.
- 24.6 · Em desenvolvimento · Estabelecer prazos.
- 24.7 · Em desenvolvimento · Registrar orientações.
- 24.8 · Em desenvolvimento · Acompanhar pendências.
- 24.9 · Em desenvolvimento · Identificar o responsável.
- 24.10 · Em desenvolvimento · Atualizar status.
- 24.11 · Em desenvolvimento · Consultar histórico.

### 25. Linha do tempo integrada · Em revisão

- 25.1 · Em revisão · Avaliação física realizada.
- 25.2 · Em revisão · Novo plano de treino publicado.
- 25.3 · Em revisão · Plano alimentar atualizado.
- 25.4 · Em revisão · Consulta realizada.
- 25.5 · Em revisão · Check-in registrado.
- 25.6 · Em revisão · Meta concluída.
- 25.7 · Em revisão · Observação compartilhada.
- 25.8 · Em revisão · Data.
- 25.9 · Em revisão · Horário.
- 25.10 · Em revisão · Categoria.
- 25.11 · Em revisão · Autor.
- 25.12 · Em revisão · Origem.
- 25.13 · Em revisão · Nível de visibilidade.
- 25.14 · Em revisão · Referência ao registro original.

### 26. Agenda compartilhada · Em desenvolvimento

- 26.1 · Em desenvolvimento · Consultas.
- 26.2 · Em desenvolvimento · Avaliações.
- 26.3 · Em desenvolvimento · Sessões presenciais.
- 26.4 · Em desenvolvimento · Retornos.
- 26.5 · Em desenvolvimento · Horários disponíveis.
- 26.6 · Em desenvolvimento · Agendamentos por unidade.
- 26.7 · Em desenvolvimento · Agendamentos por profissional.

### 27. Painel da recepção · Em revisão

- 27.1 · Em revisão · Cadastrar pacientes.
- 27.2 · Em revisão · Gerenciar horários.
- 27.3 · Em revisão · Confirmar consultas.
- 27.4 · Em revisão · Reagendar atendimentos.
- 27.5 · Em revisão · Consultar disponibilidade.
- 27.6 · Em revisão · Registrar comparecimentos.
- 27.7 · Em revisão · Consultar informações administrativas autorizadas.
- 27.8 · Em revisão · Anamneses clínicas.
- 27.9 · Em revisão · Planos alimentares.
- 27.10 · Em revisão · Fotografias corporais.
- 27.11 · Em revisão · Observações privadas.
- 27.12 · Em revisão · Histórico de saúde.
- 27.13 · Em revisão · Dados sensíveis não necessários à atividade administrativa.

### 28. Anotações profissionais · Em desenvolvimento

- 28.1 · Em desenvolvimento · Privada.
- 28.2 · Em desenvolvimento · Compartilhada com profissionais selecionados.
- 28.3 · Em desenvolvimento · Compartilhada com o paciente.
- 28.4 · Em desenvolvimento · Administrativa.

### 29. Compartilhamento entre personal e nutricionista · Em revisão

- 29.1 · Em revisão · Gestão de permissões.
- 29.2 · Em revisão · Registro de autorizações.
- 29.3 · Em revisão · Finalidade do compartilhamento.
- 29.4 · Em revisão · Controle por categoria de informação.
- 29.5 · Em revisão · Revogação.
- 29.6 · Em revisão · Auditoria.

### 30. Dashboard institucional · Em desenvolvimento

- 30.1 · Em desenvolvimento · Profissionais ativos.
- 30.2 · Em desenvolvimento · Pacientes ativos.
- 30.3 · Em desenvolvimento · Consultas programadas.
- 30.4 · Em desenvolvimento · Avaliações pendentes.
- 30.5 · Em desenvolvimento · Comparecimentos.
- 30.6 · Em desenvolvimento · Taxa de ausência.
- 30.7 · Em desenvolvimento · Acompanhamentos pendentes.
- 30.8 · Em desenvolvimento · Distribuição por profissional.
- 30.9 · Em desenvolvimento · Indicadores agregados de utilização.
- 30.10 · Em desenvolvimento · Informações comerciais autorizadas.

### 31. Integração com a monetização · Em desenvolvimento

- 31.1 · Em desenvolvimento · Limites de profissionais.
- 31.2 · Em desenvolvimento · Limites de pacientes.
- 31.3 · Em desenvolvimento · Quantidade de unidades.
- 31.4 · Em desenvolvimento · Módulos disponíveis.
- 31.5 · Em desenvolvimento · Recursos organizacionais.

### 32. Biblioteca de programas de treino prontos · Em revisão

- 32.1 · Em revisão · Iniciantes.
- 32.2 · Em revisão · Intermediários.
- 32.3 · Em revisão · Avançados.
- 32.4 · Em revisão · Hipertrofia.
- 32.5 · Em revisão · Condicionamento físico.
- 32.6 · Em revisão · Controle de peso.
- 32.7 · Em revisão · Fortalecimento.
- 32.8 · Em revisão · Retorno às atividades.
- 32.9 · Em revisão · Treinamento de baixo impacto.
- 32.10 · Em revisão · Musculação feminina.
- 32.11 · Em revisão · Musculação masculina.
- 32.12 · Em revisão · Treinamento funcional.
- 32.13 · Em revisão · Corrida.
- 32.14 · Em revisão · Preparação para 5 km.
- 32.15 · Em revisão · Preparação para outras distâncias.
- 32.16 · Em revisão · Treinamento em casa.
- 32.17 · Em revisão · Treinamento em hotéis.
- 32.18 · Em revisão · Equipamentos limitados.

### 33. Estrutura dos programas · Em revisão

- 33.1 · Em revisão · Nome.
- 33.2 · Em revisão · Descrição.
- 33.3 · Em revisão · Objetivo.
- 33.4 · Em revisão · Nível.
- 33.5 · Em revisão · Modalidade.
- 33.6 · Em revisão · Frequência semanal.
- 33.7 · Em revisão · Duração estimada.
- 33.8 · Em revisão · Período planejado.
- 33.9 · Em revisão · Equipamentos necessários.
- 33.10 · Em revisão · Fichas de treino.
- 33.11 · Em revisão · Exercícios.
- 33.12 · Em revisão · Métodos.
- 33.13 · Em revisão · Séries.
- 33.14 · Em revisão · Repetições.
- 33.15 · Em revisão · Orientações.
- 33.16 · Em revisão · Alternativas.
- 33.17 · Em revisão · Requisitos.
- 33.18 · Em revisão · Restrições pertinentes.
- 33.19 · Em revisão · Autor.
- 33.20 · Em revisão · Status de validação.
- 33.21 · Em revisão · Versão.
- 33.22 · Em revisão · Treino único.
- 33.23 · Em revisão · Full body.
- 33.24 · Em revisão · ABC.
- 33.25 · Em revisão · ABCD.
- 33.26 · Em revisão · Divisões superiores e inferiores.
- 33.27 · Em revisão · Circuitos.
- 33.28 · Em revisão · Programas personalizados.

### 34. Inteligência de seleção dos programas · Em desenvolvimento

- 34.1 · Em desenvolvimento · Objetivo.
- 34.2 · Em desenvolvimento · Experiência.
- 34.3 · Em desenvolvimento · Frequência disponível.
- 34.4 · Em desenvolvimento · Tempo por sessão.
- 34.5 · Em desenvolvimento · Equipamentos.
- 34.6 · Em desenvolvimento · Ambiente de treinamento.
- 34.7 · Em desenvolvimento · Modalidades.
- 34.8 · Em desenvolvimento · Preferências.
- 34.9 · Em desenvolvimento · Restrições.
- 34.10 · Em desenvolvimento · Informações relevantes da avaliação.
- 34.11 · Em desenvolvimento · Motivos da compatibilidade.
- 34.12 · Em desenvolvimento · Equipamentos necessários.
- 34.13 · Em desenvolvimento · Duração.
- 34.14 · Em desenvolvimento · Frequência.
- 34.15 · Em desenvolvimento · Estrutura.
- 34.16 · Em desenvolvimento · Possíveis incompatibilidades.

### 35. Biblioteca oficial e privada · Em revisão

- 35.1 · Em revisão · Favoritar.
- 35.2 · Em revisão · Duplicar.
- 35.3 · Em revisão · Editar.
- 35.4 · Em revisão · Organizar por categorias.
- 35.5 · Em revisão · Compartilhar dentro de uma organização autorizada.
- 35.6 · Em revisão · Pesquisar.
- 35.7 · Em revisão · Arquivar.
- 35.8 · Em revisão · Versionar.

### 36. Produção gradual de programas · Em desenvolvimento

- 36.1 · Em desenvolvimento · Produção gradual de programas

### 37. Periodização de treinos · Em revisão

- 37.1 · Em revisão · Programas semanais.
- 37.2 · Em revisão · Programas mensais.
- 37.3 · Em revisão · Ciclos de treinamento.
- 37.4 · Em revisão · Etapas de adaptação.
- 37.5 · Em revisão · Etapas de desenvolvimento.
- 37.6 · Em revisão · Etapas de recuperação.
- 37.7 · Em revisão · Períodos de avaliação.
- 37.8 · Em revisão · Programações personalizadas.
- 37.9 · Em revisão · Data inicial.
- 37.10 · Em revisão · Data final.
- 37.11 · Em revisão · Frequência.
- 37.12 · Em revisão · Dias da semana.
- 37.13 · Em revisão · Treinos programados.
- 37.14 · Em revisão · Alterações futuras.
- 37.15 · Em revisão · Metas.
- 37.16 · Em revisão · Avaliações.
- 37.17 · Em revisão · Orientações.

### 38. Editor visual da periodização · Em desenvolvimento

- 38.1 · Em desenvolvimento · Arrastar atividades.
- 38.2 · Em desenvolvimento · Reorganizar semanas.
- 38.3 · Em desenvolvimento · Duplicar períodos.
- 38.4 · Em desenvolvimento · Copiar fichas.
- 38.5 · Em desenvolvimento · Alterar datas.
- 38.6 · Em desenvolvimento · Programar novos blocos.
- 38.7 · Em desenvolvimento · Visualizar o planejamento completo.
- 38.8 · Em desenvolvimento · Identificar períodos sem atividades.

### 39. Publicação programada · Em revisão

- 39.1 · Em revisão · Prepare fichas futuras.
- 39.2 · Em revisão · Defina a data de liberação.
- 39.3 · Em revisão · Programe alterações.
- 39.4 · Em revisão · Revise o plano.
- 39.5 · Em revisão · Antecipe ou adie uma liberação.

### 40. Aplicação em múltiplos alunos · Em desenvolvimento

- 40.1 · Em desenvolvimento · Verificar compatibilidade.
- 40.2 · Em desenvolvimento · Identificar restrições.
- 40.3 · Em desenvolvimento · Identificar equipamentos indisponíveis.
- 40.4 · Em desenvolvimento · Apresentar diferenças individuais.
- 40.5 · Em desenvolvimento · Permitir ajustes por aluno.

### 41. Importação de alunos e migração de plataformas · Em desenvolvimento

- 41.1 · Em desenvolvimento · CSV.
- 41.2 · Em desenvolvimento · XLSX.
- 41.3 · Em desenvolvimento · PDFs fornecidos pelo profissional.
- 41.4 · Em desenvolvimento · Alunos.
- 41.5 · Em desenvolvimento · Pacientes.
- 41.6 · Em desenvolvimento · Fichas de treino.
- 41.7 · Em desenvolvimento · Exercícios.
- 41.8 · Em desenvolvimento · Séries.
- 41.9 · Em desenvolvimento · Repetições.
- 41.10 · Em desenvolvimento · Cargas.
- 41.11 · Em desenvolvimento · Avaliações físicas.
- 41.12 · Em desenvolvimento · Planos alimentares.
- 41.13 · Em desenvolvimento · Informações administrativas autorizadas.

### 42. Assistente de mapeamento · Em revisão

- 42.1 · Em revisão · Receber o arquivo.
- 42.2 · Em revisão · Validar seu formato.
- 42.3 · Em revisão · Identificar campos.
- 42.4 · Em revisão · Apresentar correspondências.
- 42.5 · Em revisão · Permitir ajuste manual.
- 42.6 · Em revisão · Identificar possíveis duplicidades.
- 42.7 · Em revisão · Validar regras de negócio.
- 42.8 · Em revisão · Apresentar uma prévia.
- 42.9 · Em revisão · Solicitar confirmação.
- 42.10 · Em revisão · Executar a importação.
- 42.11 · Em revisão · Emitir relatório.

### 43. Segurança das importações · Em desenvolvimento

- 43.1 · Em desenvolvimento · Validação de arquivos.
- 43.2 · Em desenvolvimento · Limites de tamanho.
- 43.3 · Em desenvolvimento · Proteção contra conteúdo malicioso.
- 43.4 · Em desenvolvimento · Tratamento de planilhas.
- 43.5 · Em desenvolvimento · Isolamento de dados.
- 43.6 · Em desenvolvimento · Registro de importações.
- 43.7 · Em desenvolvimento · Prevenção de duplicidades.
- 43.8 · Em desenvolvimento · Identificação de registros inválidos.
- 43.9 · Em desenvolvimento · Revisão prévia.
- 43.10 · Em desenvolvimento · Possibilidade de desfazer importações quando tecnicamente seguro.

### 44. Relatório de migração · Em desenvolvimento

- 44.1 · Em desenvolvimento · Registros encontrados.
- 44.2 · Em desenvolvimento · Registros válidos.
- 44.3 · Em desenvolvimento · Registros importados.
- 44.4 · Em desenvolvimento · Registros duplicados.
- 44.5 · Em desenvolvimento · Registros com erro.
- 44.6 · Em desenvolvimento · Exercícios associados.
- 44.7 · Em desenvolvimento · Exercícios sem correspondência.
- 44.8 · Em desenvolvimento · Pendências de revisão.

### 45. Gestão financeira das consultorias · Em revisão

- 45.1 · Em revisão · Assinatura que o profissional paga à plataforma.
- 45.2 · Em revisão · Pagamento que o aluno realiza pela consultoria.

### 46. Planos de consultoria · Em revisão

- 46.1 · Em revisão · Nome do serviço.
- 46.2 · Em revisão · Descrição.
- 46.3 · Em revisão · Valor.
- 46.4 · Em revisão · Periodicidade.
- 46.5 · Em revisão · Data inicial.
- 46.6 · Em revisão · Data de vencimento.
- 46.7 · Em revisão · Quantidade de sessões, quando aplicável.
- 46.8 · Em revisão · Modalidade.
- 46.9 · Em revisão · Condições de renovação.
- 46.10 · Em revisão · Consultoria online mensal.
- 46.11 · Em revisão · Acompanhamento nutricional.
- 46.12 · Em revisão · Personal presencial.
- 46.13 · Em revisão · Plano trimestral.
- 46.14 · Em revisão · Plano combinado.

### 47. Controle de mensalidades · Em revisão

- 47.1 · Em revisão · A vencer.
- 47.2 · Em revisão · Pendente.
- 47.3 · Em revisão · Pago.
- 47.4 · Em revisão · Vencido.
- 47.5 · Em revisão · Cancelado.
- 47.6 · Em revisão · Parcialmente pago.
- 47.7 · Em revisão · Registro manual de recebimentos.
- 47.8 · Em revisão · Definição de vencimentos.
- 47.9 · Em revisão · Histórico financeiro.
- 47.10 · Em revisão · Observações.
- 47.11 · Em revisão · Cadastro de chave Pix.
- 47.12 · Em revisão · Cadastro de link externo de pagamento.
- 47.13 · Em revisão · Anexo de comprovante, quando necessário.

### 48. Lembretes de consultoria · Em desenvolvimento

- 48.1 · Em desenvolvimento · Dias antes do vencimento.
- 48.2 · Em desenvolvimento · No dia do vencimento.
- 48.3 · Em desenvolvimento · Após vencimento.
- 48.4 · Em desenvolvimento · Próximo da renovação.
- 48.5 · Em desenvolvimento · Confirmação de recebimento.

### 49. Painel financeiro do profissional · Em revisão

- 49.1 · Em revisão · Total a receber.
- 49.2 · Em revisão · Valores recebidos.
- 49.3 · Em revisão · Mensalidades pendentes.
- 49.4 · Em revisão · Mensalidades vencidas.
- 49.5 · Em revisão · Renovações próximas.
- 49.6 · Em revisão · Histórico por período.
- 49.7 · Em revisão · Histórico por aluno.
- 49.8 · Em revisão · Indicadores básicos de receita.

### 50. Botão flutuante do WhatsApp · Em revisão

- 50.1 · Em revisão · Falar com meu personal.
- 50.2 · Em revisão · Falar com meu nutricionista.
- 50.3 · Em revisão · Tirar dúvida sobre um exercício.
- 50.4 · Em revisão · Solicitar substituição.
- 50.5 · Em revisão · Enviar vídeo para avaliação.
- 50.6 · Em revisão · Tirar dúvida sobre uma refeição.

### 51. Mensagens contextuais · Em revisão

- 51.1 · Em revisão · Mensagens contextuais

### 52. Comportamento do botão flutuante · Em revisão

- 52.1 · Em revisão · Seja discreto.
- 52.2 · Em revisão · Não cubra o cronômetro.
- 52.3 · Em revisão · Não atrapalhe o contador de séries.
- 52.4 · Em revisão · Respeite as áreas seguras do dispositivo.
- 52.5 · Em revisão · Possua acesso simples.
- 52.6 · Em revisão · Funcione em diferentes tamanhos de tela.
- 52.7 · Em revisão · Respeite permissões de contato.
- 52.8 · Em revisão · Apresente tratamento quando não houver profissional vinculado.

### 53. Modo viagem e ambientes alternativos · Em revisão

- 53.1 · Em revisão · Hotel.
- 53.2 · Em revisão · Residência.
- 53.3 · Em revisão · Condomínio.
- 53.4 · Em revisão · Academia diferente.
- 53.5 · Em revisão · Ambiente externo.

### 54. Integração entre as três etapas · Em revisão

- 54.1 · Em revisão · A classificação dos exercícios alimente o motor de substituição.
- 54.2 · Em revisão · Os equipamentos das academias sejam utilizados na criação de fichas.
- 54.3 · Em revisão · Os programas prontos utilizem a biblioteca oficial.
- 54.4 · Em revisão · Os métodos avançados funcionem com a periodização.
- 54.5 · Em revisão · A periodização atualize Minha Rotina.
- 54.6 · Em revisão · As clínicas reaproveitem as organizações e agendas.
- 54.7 · Em revisão · Os profissionais compartilhem somente informações autorizadas.
- 54.8 · Em revisão · As importações vinculem exercícios corretamente.
- 54.9 · Em revisão · O financeiro da consultoria utilize o sistema de notificações.
- 54.10 · Em revisão · O WhatsApp utilize o contexto atual sem expor dados desnecessários.

### 55. Design e experiência do usuário · Em desenvolvimento

- 55.1 · Em desenvolvimento · Interface mobile-first.
- 55.2 · Em desenvolvimento · Fluxos curtos.
- 55.3 · Em desenvolvimento · Navegação clara.
- 55.4 · Em desenvolvimento · Componentes reutilizáveis.
- 55.5 · Em desenvolvimento · Carregamento rápido.
- 55.6 · Em desenvolvimento · Estados de carregamento.
- 55.7 · Em desenvolvimento · Tratamento de erros.
- 55.8 · Em desenvolvimento · Estados vazios.
- 55.9 · Em desenvolvimento · Acessibilidade.
- 55.10 · Em desenvolvimento · Consistência visual.

### 56. Segurança e banco de dados · Em desenvolvimento

- 56.1 · Em desenvolvimento · Classificação biomecânica.
- 56.2 · Em desenvolvimento · Equivalências e substituições.
- 56.3 · Em desenvolvimento · Equipamentos.
- 56.4 · Em desenvolvimento · Academias.
- 56.5 · Em desenvolvimento · Exercícios personalizados.
- 56.6 · Em desenvolvimento · Métodos de treino.
- 56.7 · Em desenvolvimento · Blocos e séries avançadas.
- 56.8 · Em desenvolvimento · Organizações multidisciplinares.
- 56.9 · Em desenvolvimento · Equipes.
- 56.10 · Em desenvolvimento · Permissões de compartilhamento.
- 56.11 · Em desenvolvimento · Anotações.
- 56.12 · Em desenvolvimento · Programas de treino.
- 56.13 · Em desenvolvimento · Versionamento.
- 56.14 · Em desenvolvimento · Periodização.
- 56.15 · Em desenvolvimento · Agendamentos de publicação.
- 56.16 · Em desenvolvimento · Importações.
- 56.17 · Em desenvolvimento · Planos de consultoria.
- 56.18 · Em desenvolvimento · Mensalidades.
- 56.19 · Em desenvolvimento · Registros financeiros.
- 56.20 · Em desenvolvimento · Isolamento entre organizações.
- 56.21 · Em desenvolvimento · Validação no backend.
- 56.22 · Em desenvolvimento · Proteção de dados sensíveis.
- 56.23 · Em desenvolvimento · Auditoria.
- 56.24 · Em desenvolvimento · Validação de arquivos.
- 56.25 · Em desenvolvimento · Controle de permissões.
- 56.26 · Em desenvolvimento · Proteção contra acesso indevido.
- 56.27 · Em desenvolvimento · Tratamento seguro de falhas.

### 57. Testes obrigatórios da Etapa A · Em testes

- 57.1 · Em testes · Classificação de exercícios.
- 57.2 · Em testes · Substituições autorizadas.
- 57.3 · Em testes · Rejeição de substituições incompatíveis.
- 57.4 · Em testes · Ausência de autorização.
- 57.5 · Em testes · Compatibilidade de equipamentos.
- 57.6 · Em testes · Preservação da região muscular enfatizada.
- 57.7 · Em testes · Registro de substituições.
- 57.8 · Em testes · Reorganização de exercícios.
- 57.9 · Em testes · Preservação de blocos obrigatórios.
- 57.10 · Em testes · Exercícios personalizados.
- 57.11 · Em testes · Métodos avançados.
- 57.12 · Em testes · Séries e sub-séries.
- 57.13 · Em testes · Cronômetros.
- 57.14 · Em testes · Recuperação da sessão.
- 57.15 · Em testes · Histórico independente de cargas.
- 57.16 · Em testes · Funcionamento offline.

### 58. Testes obrigatórios da Etapa B · Em testes

- 58.1 · Em testes · Cadastro de clínicas.
- 58.2 · Em testes · Cadastro de unidades.
- 58.3 · Em testes · Vinculação de profissionais.
- 58.4 · Em testes · Cadastro único de pacientes.
- 58.5 · Em testes · Diferentes vínculos simultâneos.
- 58.6 · Em testes · Agenda compartilhada.
- 58.7 · Em testes · Permissões da recepção.
- 58.8 · Em testes · Anotações privadas.
- 58.9 · Em testes · Compartilhamento seletivo.
- 58.10 · Em testes · Revogação de acesso.
- 58.11 · Em testes · Isolamento entre organizações.
- 58.12 · Em testes · Dashboard institucional.
- 58.13 · Em testes · Integração comercial.

### 59. Testes obrigatórios da Etapa C · Em testes

- 59.1 · Em testes · Criação de programas.
- 59.2 · Em testes · Pesquisa de modelos compatíveis.
- 59.3 · Em testes · Duplicação de fichas.
- 59.4 · Em testes · Versionamento.
- 59.5 · Em testes · Aplicação individual.
- 59.6 · Em testes · Aplicação em múltiplos alunos.
- 59.7 · Em testes · Periodização.
- 59.8 · Em testes · Publicação programada.
- 59.9 · Em testes · Importação de arquivos.
- 59.10 · Em testes · Mapeamento de exercícios.
- 59.11 · Em testes · Prevenção de duplicidades.
- 59.12 · Em testes · Falhas parciais de importação.
- 59.13 · Em testes · Gestão de mensalidades.
- 59.14 · Em testes · Lembretes.
- 59.15 · Em testes · Registro de pagamentos.
- 59.16 · Em testes · Botão do WhatsApp.
- 59.17 · Em testes · Modo viagem.

### 60. Testes de regressão · Em testes

- 60.1 · Em testes · Cadastro e autenticação.
- 60.2 · Em testes · Perfis profissionais.
- 60.3 · Em testes · Fichas de treino.
- 60.4 · Em testes · Biblioteca de exercícios.
- 60.5 · Em testes · Contador de séries.
- 60.6 · Em testes · Cronômetro.
- 60.7 · Em testes · Corrida.
- 60.8 · Em testes · Avaliação física.
- 60.9 · Em testes · Evolução corporal.
- 60.10 · Em testes · Hidratação.
- 60.11 · Em testes · Rotina.
- 60.12 · Em testes · Notificações.
- 60.13 · Em testes · Retenção.
- 60.14 · Em testes · Gamificação.
- 60.15 · Em testes · Planos alimentares.
- 60.16 · Em testes · Motor de equivalências alimentares.
- 60.17 · Em testes · Consultas.
- 60.18 · Em testes · Lojistas.
- 60.19 · Em testes · Produtos.
- 60.20 · Em testes · Assinaturas.
- 60.21 · Em testes · Financeiro.
- 60.22 · Em testes · Marketplace.
- 60.23 · Em testes · Organizações.
- 60.24 · Em testes · Permissões.
