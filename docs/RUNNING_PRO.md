# Running Pro — Documentação Técnica e Regras de Negócio

## 1. Arquitetura
O módulo **Running Pro** expande de forma **aditiva e não destrutiva** a infraestrutura existente de corrida (`RunningPrescription`, `RunningSession`, `RunningWorkoutTemplate`), adicionando:

- `RunningGroup` & `RunningGroupMember`: grupos de treinamento da assessoria.
- `RunningScheduledWorkout`: calendário semanal/mensal com trava de liberação (`releaseAt` / `lockedUntilDate`), reagendamento controlado (`rescheduleAllowed`), blocos estruturados (`stagesJson`) e estratégia por km (`kmTargetsJson`).
- `RunningRaceGoal`: gestão de provas e objetivos (5 km, 10 km, Meia, Maratona, Personalizada) com contagem regressiva e aprovação do treinador.
- `RunningSessionFeedback`: termômetro pós-corrida obrigatório de 5 níveis (`VERY_EASY` → `VERY_HARD`), RPE separado (`0–10`), 5 perguntas complementares, comentário livre e resposta do treinador (`trainerReply`).
- `RunningAlert`: alertas determinísticos para o treinador (treino muito difícil, dificuldade elevada recorrente, parcial, desvio de distância/pace, desconforto relatado, pedido de contato) **sem diagnóstico médico e sem alteração automática da prescrição**.
- `RunningExternalSyncAudit`: trilha de auditoria e deduplicação para futuras importações da **Fase 5** (Strava, Apple Watch, HealthKit, Garmin, Galaxy Watch, Wear OS, Health Connect).

## 2. Motor Determinístico de Prescrição (`src/modules/running/pro-engine.ts`)
- **Pace médio ponderado:** sempre calculado por `tempo_total_comparável / distância_total_comparável` (nunca média aritmética simples dos paces das etapas).
- **Etapas somente por tempo:** quando não há pace nem velocidade definidos, nenhuma distância é inventada.
- **Conversão para esteira:** `velocidade_kmh = 3600 / pace_seg_por_km` (ex.: `6:00/km` → `10,0 km/h`).
- **Alertas pré-publicação:** sinaliza blocos sem duração nem distância, `paceMin > paceMax`, repetições inválidas e divergência entre estratégia por km/meta e blocos.
- **Planejado × Realizado:** classifica `FASTER_THAN_TARGET` separadamente de `ON_TARGET` — correr mais rápido que a faixa prescrita **não** é tratado automaticamente como melhor.

## 3. Integridade, Origem e Deduplicação
- Atividades inconsistentes (ex.: pace `< 2'10"/km`, distância sem duração, divergência grave de esteira) são marcadas com `dataReliabilityFlag = "ANOMALY_REVIEW"`, **sem apagar histórico**, e ficam excluídas de recordes pessoais e médias até revisão autorizada (`PATCH /api/student/running/sessions/[sessionId]/correct`).
- Métricas fisiológicas e biomecânicas ausentes (FC, calorias, cadência, VO₂máx, elevação) permanecem `null` e são exibidas como **"Não coletado"**, nunca `0`.
- Deduplicação externa (`detectDuplicateExternalActivity`) evita contabilização dupla/tripla por `(provider, externalActivityId)` ou janela temporal (`≤ 10 min`) + distância relativa (`≤ 12%`), permitindo `RECONCILE` para complementar FC/cadência preservando dados originais.

## 4. Segurança e Privacidade (RBAC)
- **Lojistas (`MERCHANT`):** acesso bloqueado em todas as rotas de corrida, GPS, FC e relatórios.
- **Treinadores (`TRAINER`):** acesso restrito aos próprios alunos via `assertTrainerOwnsStudent`; rotas marcadas como `routePrivate` nunca expõem coordenadas completas.
- **Nutricionistas (`NUTRITIONIST`):** acesso somente leitura via `/api/nutritionist/patients/[studentId]/running` respeitando vínculo ativo e a flag `shareWithNutritionist`, sem coordenadas GPS.
- **Alunos (`STUDENT`):** não podem iniciar sessões bloqueadas pelo treinador (`WORKOUT_LOCKED`) nem reagendar quando `rescheduleAllowed = false`.

## 5. Limitações Reais de PWA (Android / iOS)
- No **iOS (Safari/PWA)**, o áudio por voz (`Web Speech API`) e o GPS em segundo plano podem ser pausados/reduzidos após bloqueio de tela ou troca de app.
- A API **`navigator.vibrate`** funciona em dispositivos Android compatíveis; o iOS não expõe vibração para PWAs.
- O cronômetro utiliza **timestamps persistidos** (`startedAt`, `pausedAt`, `accumulatedPauseSec`), recuperando o tempo real ao retornar ao primeiro plano sem depender de `setInterval`.
- **Integrações externas (Fase 5):** Strava, Garmin, Apple Watch, HealthKit, Galaxy Watch, Wear OS e Health Connect **não** estão conectadas nesta fase; dependem de hospedagem pública, OAuth, documentação oficial e revisão de permissões.
