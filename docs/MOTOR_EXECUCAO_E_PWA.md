# Motor de Execução de Treinos e PWA (Fases 05 e 06)

## 1. Máquina de Estados Explícita

Definida em `src/modules/execution/contracts.ts` e `src/modules/execution/engine.ts` de forma 100% desacoplada da UI:

| Estado (`ExecutionMachineState`) | Descrição | Transições principais |
| :--- | :--- | :--- |
| `NOT_STARTED` | Sessão instanciada a partir da versão da ficha, aguardando início. | `START_SESSION` -> `SET_IN_PROGRESS` |
| `SET_IN_PROGRESS` | Série em andamento no exercício selecionado. | `COMPLETE_SET` -> `RESTING` ou `EXERCISE_COMPLETED`; `PAUSE_WORKOUT` -> `PAUSED`; `SKIP_EXERCISE`; `FINISH_WORKOUT` |
| `RESTING` | Descanso ativo com timestamps persistidos. | `PAUSE_REST`, `RESUME_REST`, `ADJUST_REST` (`+15s` / `-15s`), `SKIP_REST`, `FINISH_REST_ELAPSED`, `UNDO_LAST_SET` |
| `EXERCISE_COMPLETED` | Todas as séries prescritas do exercício atual concluídas. | `NEXT_EXERCISE`, `SELECT_EXERCISE`, `UNDO_LAST_SET`, `FINISH_WORKOUT` |
| `PAUSED` | Treino pausado pelo aluno, preservando tempo restante de descanso. | `RESUME_WORKOUT` -> restaura estado anterior e recalcula `endsAtMs` |
| `COMPLETED` | Todos os exercícios com séries prescritas concluídas. | Estado terminal (preserva histórico) |
| `PARTIALLY_COMPLETED` | Treino encerrado parcialmente (há exercícios `PENDING` ou `SKIPPED`). | Estado terminal (nunca marca exercícios pulados como concluídos) |

## 2. Cronômetro Baseado em Timestamps (`RestTimer`)

- **Fonte da verdade**: `startedAtMs`, `endsAtMs`, `durationSeconds` e `pausedRemainingSeconds` (`RestTimerState`).
- **Cálculo**: `computeRemainingRestSeconds(rest, nowMs)` calcula `Math.ceil((rest.endsAtMs - nowMs) / 1000)` quando ativo ou devolve `pausedRemainingSeconds` quando pausado. Nunca usa decremento de `setInterval` como verdade.
- **Retorno ao primeiro plano**: `src/components/workout/RestTimer.tsx` e `/app/treinos/[id]/executar` escutam `visibilitychange` e `focus`, executando `reconcileExecutionClock()` para refletir imediatamente o tempo real decorrido mesmo após bloqueio de tela ou suspensão da aba.

## 3. Persistência Offline e Sincronização Idempotente

- `src/modules/execution/offline-store.ts` persiste o estado completo da sessão ativa e uma fila de mutações (`PendingMutation[]`) em `localStorage`.
- Cada ação recebe um `clientMutationId` único (`generateMutationId`), bloqueando envios duplicados por cliques repetidos (`clickLockRef` na UI + validação no motor + `SetLog.clientMutationId @unique` no PostgreSQL).
- Ao restabelecer a conexão (`window.online` ou retomada de tela), `flushPendingMutations()` envia o lote para `POST /api/student/sessions/[sessionId]/execution` e remove apenas os comandos confirmados.

## 4. Contratos Preparados para Smartwatch

Sem implementar aplicativos nativos de relógio nesta fase, `src/modules/execution/contracts.ts` e `src/modules/execution/engine.ts` exportam `SmartwatchCurrentExerciseDTO`, `SmartwatchActionEnvelope` e `toSmartwatchSnapshot(state)`, além do endpoint `GET/POST /api/student/sessions/[sessionId]/execution` que já retorna `smartwatchSnapshot` em toda resposta.

## 5. Limitações Reais de PWA em Android e iOS

| Recurso | Android (Chrome / Edge PWA) | iOS / iPadOS (Safari PWA) | Tratamento adotado no ApexFit |
| :--- | :--- | :--- | :--- |
| **Precisão do cronômetro após bloqueio de tela** | Alta ao reabrir (baseado em timestamp). `setInterval` em segundo plano é throttled pelo SO. | Tabs em segundo plano/tela bloqueada são suspensas rapidamente pelo WebKit. | O tempo restante é recalculado por `endsAtMs - Date.now()` ao voltar ao primeiro plano; nunca promete contagem ativa com app fechado. |
| **Áudio de alerta do descanso** | Funciona quando a aba está ativa e houve interação prévia do usuário. | WebKit bloqueia Web Audio API sem gesto do usuário ou com tela bloqueada. | Tentativa segura em `try/catch` quando em primeiro plano; aviso explícito exibido abaixo do cronômetro. |
| **Vibração (`navigator.vibrate`)** | Suportada na maioria dos aparelhos Android após interação. | **Não suportada** no Safari iOS Web API. | Guardada por verificação `typeof navigator.vibrate === "function"`. |
| **Armazenamento offline** | Service Worker (`/sw.js`) + `localStorage` persistem o app instalado. | Safari pode limpar dados de sites pouco acessados após ~7 dias sem uso se não adicionados à Tela de Início. | Cache estático apenas de shell e sincronização automática para PostgreSQL sempre que houver rede. |
