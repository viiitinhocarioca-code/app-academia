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
9. [x] **Testes de Integração & Regressão** (`tests/carbon_modules.test.mts` + suítes Fases 02–08: 32/32 testes aprovados)

---

## 3. Funcionalidades Reservadas para Etapas Posteriores

> Os itens abaixo **não** são simulados nem implementados especulativamente nesta etapa; apenas contratos de extensão limpos são preservados:

- GPS avançado em segundo plano e filtro de ruído de GPS
- Integração com Strava, Apple HealthKit e Google Health Connect
- Aplicativos nativos de Smartwatches (Apple Watch / Wear OS)
- Motor gráfico 3D avançado em tempo real (substituição futura do `<HydrationGlassOrb />` e visualizadores)
- Módulo completo de Nutrição (plano alimentar e macros) e Controle de Sono completo
- Módulo de Lojistas / Marketplace
- Inteligência artificial integrada em runtime no produto
- Splash Screen cinematográfica
