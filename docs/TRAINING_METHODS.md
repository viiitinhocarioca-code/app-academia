# Métodos Avançados de Treinamento — ApexFit (Etapa 4.1-A)

Implementados em [training-methods.ts](file:///C:/Users/vitor/app-academia/src/modules/biomechanics/training-methods.ts) e suportados no schema (`WorkoutExercise`, `ExerciseSession`, `SetLog`) e no motor de execução ([engine.ts](file:///C:/Users/vitor/app-academia/src/modules/execution/engine.ts)).

| Código | Método | Ordem Travada? | Sub-séries? |
| --- | --- | :---: | :---: |
| `TRADITIONAL` | Séries Tradicionais | Não | Não |
| `WARMUP` | Aquecimento | Sim | Não |
| `PREPARATORY` | Preparatória (Feeder) | Sim | Não |
| `DROP_SET` | Drop Set | Não | Sim |
| `BI_SET` | Bi-Set | Sim | Não |
| `TRI_SET` | Tri-Set | Sim | Não |
| `SUPER_SET` | Supersérie | Sim | Não |
| `REST_PAUSE` | Rest-Pause | Não | Sim |
| `PYRAMID_ASC` | Pirâmide Crescente | Não | Não |
| `PYRAMID_DESC` | Pirâmide Decrescente | Não | Não |
| `CIRCUIT` | Circuito | Sim | Não |
| `ISOMETRIC` | Isometria | Não | Não |
| `CADENCE` | Cadência Controlada | Não | Não |
| `TIME_BASED` | Por Duração | Não | Não |
| `RPE_RIR` | RPE / RIR | Não | Não |

## Orientação em Linguagem Simples
A função `buildMethodStepGuidance()` traduz automaticamente cada método em etapas claras para o aluno (ex.: Drop Set → Etapa principal → Drop 1 → Descanso; Bi-Set → Exercício A → Exercício B → Descanso), sem exigir conhecimento prévio de jargão técnico.

## Suporte Estrutural de Séries Avançadas
- `SetLog`: `subSetIndex`, `stageLabel`, `durationSeconds`, `rpe`, `rir`.
- `WorkoutExercise` / `ExerciseSession`: `blockId`, `blockLabel`, `blockOrderLocked`, `allowReorder`, `methodConfigJson`.

## Integração em revisão
O editor exige orientações profissionais nos métodos especiais. Para bi-set, tri-set, supersérie ou circuito, informe o mesmo identificador em exercícios consecutivos com igual número de séries. A execução valida a ordem e inicia a pausa após a volta. Drop set e rest-pause aceitam uma a quatro sub-séries por série. A ficha registra o número de séries principais e a sessão expande as etapas com número sequencial, índice de sub-série e descrição. A pausa completa começa ao terminar a última etapa. O profissional descreve os ajustes de carga e repetições nas orientações. A presença dos campos no banco não atesta a execução desses fluxos.
