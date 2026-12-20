# Roadmap Oficial — ApexFit (Continuidade Gemini 4 Carbon)

Este roadmap consolida o histórico entregue nas Fases 01–08 + Biblioteca Visual 3D e estabelece a sequência oficial de evolução da plataforma.

---

## 1. Fundação Entregue (Concluída e Validada)

- [x] **Fase 01 — Design System & Interface Mobile-First:** paleta dark (`#090909` / `#171717` / `#242424`), acento verde-limão (`#CDFA48`), tipografia Inter, alvos de toque >= 44px.
- [x] **Fase 02 — Fundação, Autenticação e Multitenancy:** PostgreSQL 16 + Prisma 7, sessões `scrypt` + token opaco `HttpOnly`, convites LGPD, recuperação single-use, isolamento estrito entre personais (`AuditLog`).
- [x] **Fase 03 — Biblioteca de Exercícios & Mídias:** 1.339 exercícios (1.324 importados + 15 base), camada de licenciamento (1.324 mídias externas `UNAUTHORIZED` bloqueadas), busca PT-BR/EN/apelidos, ordenação 3D-first e filtro `mediaOnly`.
- [x] **Biblioteca Visual 3D (Piloto + Lote 02):** 12 exercícios publicados com animações `demo.gif` + capas `frame-01-inicio.jpg` após inspeção visual no YouTube e revisão QA independente; pipeline offline (`scripts/visual-pipeline/`) pronto para Lote 03 e lotes futuros.
- [x] **Fase 04 — Portal do Personal Trainer:** Dashboard real, gestão de alunos, construtor de fichas (rascunho, publicação versionada, drag-and-drop, modelos reutilizáveis).
- [x] **Fases 05 e 06 — Aplicativo do Aluno & Motor de Execução:** execução guiada, snapshot imutável da prescrição, registro idempotente de séries, descanso circular por timestamps, fila offline e preparação de contrato para smartwatch.
- [x] **Fases 07 e 08 — Histórico, Evolução, Feedback & Produção:** gráficos estritos por equipamento, feedback pós-treino, painel `/admin`, Resend (`src/lib/mailer.ts`), Caddy HTTPS, Docker Compose produção e scripts de backup/restauração.

---

## 2. Etapa Atual — Módulos de Continuidade (Sequencial — Concluída)

1. [x] **Auditoria & Atualização de Documentação (`ROADMAP.md`, `PROGRESS.md`)**
2. [x] **Fundação Aditiva no Banco & Fuso Horário (`prisma/schema.prisma`, `src/lib/timezone.ts`, `lastAccessAt`)**
3. [x] **Módulo Hidratação** (metas diárias, recipientes personalizáveis, fuso horário do aluno, histórico diário/semanal/mensal, correção/exclusão, fila offline, indicador visual Glassmorphism 3D azul desacoplado)
4. [x] **Módulo Corrida** (prescrição diária/semanal pelo personal, dias de corrida/descanso, rua/esteira/ambos, cronômetro real + registro manual, soma de múltiplas sessões diárias, contrato preparado para telemetria futura sem dados simulados)
5. [x] **Módulo Minha Rotina** (calendário diário e semanal integrado aos registros reais de musculação, corrida, hidratação, avaliações físicas, reavaliações e consultas; pontos de extensão para nutrição e sono)
6. [x] **CRM de Retenção de Alunos** (detecção por inatividade de acesso, inatividade de treino, baixa frequência, fichas vencidas/a vencer, avaliações atrasadas/reavaliações; intervalos configuráveis e histórico de follow-up sem IA especulativa)
7. [x] **Central de Notificações** (eventos de treino, corrida, hidratação, avaliação e retenção; prevenção de duplicidade `dedupeKey`; preferências, horários de silêncio e infraestrutura push `sw.js` v3)
8. [x] **Central de Permissões** (notificações, localização, câmera, galeria sob demanda e recursos PWA do dispositivo com estado real e orientação nativa)
9. [x] **Testes de Integração & Regressão Carbon** (`tests/carbon_modules.test.mts` + suítes Fases 02–08)

---

## 3. Fase 1 Completa — Blocos 1, 2 e 3 + Auditoria (Concluída e Validada)

- [x] **Governança & Fila Permanente:** `docs/MASTER_TASKS.md`, `docs/HANDOFF.md`, `docs/EXERCISE_MEDIA_QUEUE.json`, `docs/DECISIONS.md` e `docs/LICENSES.md`.
- [x] **Bloco 1 — Avaliação Física, Anamnese, Fotos Privadas & LGPD/Admin:** medidas bilaterais, composição corporal verificada, armazenamento privado fora de `public/` com remoção de metadados EXIF/XMP em JPEG/PNG/WebP, comparador lado a lado, exportação LGPD e desativação Admin (`tests/fase1_assessments_lgpd.test.mts`).
- [x] **Bloco 2 — Running Avançado & PoC GPS:** motor puro de ruído GPS (`<= 35m`, anti-salto, `PARTIAL_GPS_GAP`), Auto-Pause, Pace Control em m/s, Audio Cues PT-BR, templates de treino estruturado, esteira sem GPS, privacidade de rota, Running Mode em 3 visões (`Indicadores`, `Mapa`, `Personagem`) e `docs/GPS_POC_REPORT.md` (`tests/fase1_running_advanced.test.mts`).
- [x] **Bloco 3 — Aparelho Ocupado, Treino Híbrido & Hardening:** adiar máquina ocupada (`DEFER_BUSY_EXERCISE`), substituição restrita a `alternativeExerciseIds` prescritos (`SUBSTITUTE_WITH_ALTERNATIVE`), treinamento híbrido (`cardioConfigJson`) sem duplicidade em Minha Rotina, KPIs estendidos no Dashboard Personal, `Wake Lock` na Central de Permissões e remediação integral dos achados da auditoria independente (`tests/fase1_hybrid_busy_dashboard.test.mts`).
- [x] **Verificação Final Fase 1:** `npm.cmd run typecheck` (0 erros), `npm.cmd run lint` (0 erros), `npm.cmd test` (**40/40 testes em 8 suítes**), `npm.cmd run build` (**60/60** páginas Next.js `16.5.0`).

---

## 4. Fase 2 Integral — Acompanhamento Diário, Engajamento e Retenção (Concluída e Validada)

- [x] **Migration Aditiva (`20261219180000_fase2_complete_schema`):** `DailyCheckIn`, `ScheduledNotification`, `RetentionAlertResolution`, `GamificationConfig`, `StudentAchievement`, `XpTransaction`, `StudentChallenge` + campos de lembrete/regras.
- [x] **Módulo 1 — Minha Rotina & Check-in Diário:** calendário Diário/Semanal/Mensal, 6 status + reagendamento, hábitos pessoais, bloqueio de edição de compromissos do personal pelo aluno, check-in privado/compartilhável e fila offline com limpeza no logout.
- [x] **Módulo 2 — Hidratação Inteligente & Esfera Glassmorphism 3D:** presets `200..1000 ml`, matriz semanal, comparativos semanal/mensal, esfera SVG 3D animada com ondas/cáusticas/bolhas (`prefers-reduced-motion`), meta ajustável pelo personal e suspensão de lembretes apenas do próprio dia.
- [x] **Módulo 3 — Notificações Inteligentes:** agendamento idempotente, filtro por categorias, lembretes agendados visíveis, `EVENT_TYPES` completos e validação HTTPS de inscrição push.
- [x] **Módulo 4 — Inteligência de Retenção:** regras configuráveis com toggles individuais, classificação Verde/Amarelo/Vermelho transparente, `STUDENT_RETURNED`, `GOAL_NOT_MET`, resolução sem duplicação, tendência 30d e preview de fotos compartilhadas (`ACTIVE`).
- [x] **Módulo 5 — Gamificação:** 16 medalhas metálicas 3D, níveis/XP configuráveis, anti-farm (teto diário treino/corrida e 1 XP água/dia sem premiar excessos), streaks preservando descanso prescrito e desafios semanais/mensais.
- [x] **Módulo 6 — Home, Perfil & Portal do Personal:** resumos integrados em `/app`, atalho Conquistas em `/app/perfil` e check-ins/meta de água em `/personal/alunos/[studentId]`.
- [x] **Auditoria & Verificação Final Fase 2:** `2 HIGH`, `6 MEDIUM`, `9 LOW` remediados; `typecheck` (0 erros), `lint` (0 erros/warnings), **`44/44` testes em 9 suítes**, `next build` (**64/64** páginas).

---

## 5. Funcionalidades Reservadas para Etapas Posteriores

> Os itens abaixo **não** são simulados nem implementados especulativamente nesta etapa; apenas contratos de extensão limpos são preservados:

- GPS contínuo nativo em segundo plano via wrapper Capacitor (validação física Android/iOS conforme `docs/GPS_POC_REPORT.md`)
- Retomada do pipeline offline de Mídias 3D (Lote 03+ para `1.327` exercícios pendentes ao liberar cota Gemini Nano Banana)
- Integração com Strava, Apple HealthKit e Google Health Connect
- Aplicativos nativos de Smartwatches (Apple Watch / Wear OS)
- Motor gráfico 3D avançado em tempo real (substituição futura do `<HydrationGlassOrb />` e visualizadores)
- Módulo completo de Nutrição (plano alimentar e macros) e Controle de Sono completo
- Módulo de Lojistas / Marketplace e Gestão Financeira
- Inteligência artificial integrada em runtime no produto
- Splash Screen cinematográfica e fundos especiais em todas as telas


---

## Fase 3 — Ecossistema Multiprofissional (CONCLUÍDO em 2026-12-19)

- [x] Plataforma multiprofissional (Personal, Nutricionista, Lojista — 7 combinações com aprovação admin e `WorkspaceSwitcher`).
- [x] Painel do Nutricionista (Dashboard, Pacientes, Anamnese, Biblioteca TACO + customizados, Construtor de Planos 3 modalidades, Agenda, Retenção).
- [x] Área de Alimentação e Lista de Compras do Aluno (integrada a Minha Rotina).
- [x] Painel do Lojista e Vitrine de Produtos Parceiros (fotos reais, cupons, campanhas opt-in, moderação, métricas honestas).
- [x] Painel Admin expandido (Multiprofissional, Moderação, Pipeline Visual).
- [x] Pipeline visual contínuo documentado e automatizado (`scripts/visual-pipeline/daily-queue.ts`).
- [x] Auditoria independente de segurança/RBAC/nutrição remediada e validada (`57/57` testes, `107/107` rotas).

### Próximos Passos / Pós-Fase 3
- [ ] Gerar lotes de exercícios 3D conforme renovação de cota do Nano Banana.
- [ ] Evoluir `NutritionAnamnesis` para `@@unique([nutritionistId, studentId])` quando suportar múltiplos nutricionistas simultâneos.
- [ ] Conectar provedor real de e-mail/Web Push VAPID e HTTPS em produção.
- [ ] Fora de escopo atual (próximas fases): checkout/gateway de pagamento próprio, logística, marketplace completo, Apple HealthKit / Google Health Connect / Strava / smartwatches.


## Fase 4 — Ecossistema Comercial SaaS (`CONCLUÍDA EM HOMOLOGAÇÃO`)
- **Billing & Assinaturas:** planos administráveis (Personal, Nutri, Lojista, Academia/Estúdio, Multi), limites ativos verificados no backend (`402` sem exclusão de dados), máquina de estados, upgrade proporcional pago e cancelamento/reativação integrados ao gateway.
- **Gateway de Pagamentos:** adaptador desacoplado com **Asaas API v3 Sandbox** e `SANDBOX_LOCAL` (trava dupla de produção, webhooks autenticados fail-closed e idempotentes).
- **Crescimento & Aquisição:** Landing comercial, `/planos`, `/checkout/[planSlug]`, Marketplace de profissionais com verificação admin e CRM de leads, Programa de Indicações anti-abuso, Funil e Onboarding.
- **Retenção & Ecossistema:** Clube de Benefícios com Passaporte Digital (zero dados de saúde), Organizações/White Label multi-unidade, Chat vinculado (bloqueio de DM não solicitada de lojistas), Eventos esportivos integrados à Minha Rotina e Desafios coletivos seguros.
- **Auditoria:** revisão independente concluída com remediação integral dos achados `H-01`..`H-09` (`docs/SECURITY_AUDIT.md`).
- **Próximo passo estratégico (pós-Fase 4):** homologação com usuários piloto, ativação controlada de cobrança real (mediante autorização), continuidade da biblioteca 3D em micro-lotes e integrações reservadas (GPS avançado/Strava/HealthKit/wearables/NF-e).


## Fase 4.1 — Diferenciais Competitivos e Produtividade (`CONCLUÍDA EM HOMOLOGAÇÃO`)
- **4.1-A (Inteligência da Biblioteca & Motor de Treino):** classificação biomecânica, substituições determinísticas, 15 métodos avançados, proteção de blocos, academias/equipamentos e modo viagem.
- **4.1-B (Clínicas Multidisciplinares):** gestão institucional, RBAC `RECEPTIONIST`, prontuário integrado, plano multidisciplinar, linha do tempo sem duplicação, agenda compartilhada e compartilhamento seletivo.
- **4.1-C (Produtividade Profissional):** programas prontos + assistente, periodização integrada à Minha Rotina, publicação programada, importação segura CSV/XLSX/PDF, financeiro da consultoria separado e atalho WhatsApp contextual.
- **Próxima etapa planejada (fora do escopo atual):** `4.1-D` (PDFs premium, dashboards avançados, mapa muscular 3D, cursos), além de revisão CREF/LGPD e ativação controlada de cobranças reais.
