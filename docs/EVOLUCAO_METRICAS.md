# Métricas de Evolução e Histórico (Fase 07)

Todas as métricas exibidas ao aluno (`/app/evolucao`, `/app/historico`) e ao personal trainer (`/personal/alunos/[studentId]`) são calculadas exclusivamente a partir dos registros reais persistidos em `WorkoutSession`, `ExerciseSession`, `SetLog` e `WorkoutFeedback`.

## 1. Definições Formais

1. **Carga máxima por sessão (`maxLoadKg`)**: maior valor de `SetLog.loadKg` entre séries com `completed = true` em uma sessão (`COMPLETED` ou `PARTIALLY_COMPLETED`) para o exercício analisado, em `kg`.
2. **Repetições por sessão (`totalReps` e `avgReps`)**: soma e média aritmética das repetições concluídas (`SetLog.reps`) no exercício naquela sessão.
3. **Volume de treinamento calculado (`volumeKg`)**: calculado exclusivamente quando carga (`kg`) e repetições estão presentes:
   $$\text{volumeKg} = \sum_{i=1}^{N} (\text{loadKg}_i \times \text{reps}_i)$$
4. **Frequência semanal (`weeklyFrequency`)**: contagem de sessões com status `COMPLETED` ou `PARTIALLY_COMPLETED` agrupadas por semana calendário iniciada na segunda-feira (UTC `YYYY-MM-DD`).
5. **Total de treinos concluídos vs. parciais**: contadores estritamente separados (`completedWorkouts` vs `partialWorkouts`). Sessões encerradas parcialmente jamais são somadas como treinos 100% concluídos, e exercícios com status `SKIPPED` não entram nos cálculos de volume ou carga.

## 2. Regras de Integridade e Não Comparabilidade

- **Separação por exercício e equipamento**: cada série temporal é indexada por `exerciseId::equipmentSnapshot`. Assim, um exercício executado em equipamentos diferentes (ou unidades distintas) nunca é mesclado como equivalente.
- **Ausência de dados fictícios**: `hasEnoughData` só é verdadeiro quando existem **pelo menos 2 sessões distintas** registradas para a combinação exercício + equipamento no período filtrado. Caso contrário, a interface exibe aviso explícito de dados insuficientes em vez de projetar ou simular curvas.
- **Sem prescrição automática**: os indicadores apoiam a avaliação do personal trainer sem alterar fichas automaticamente.
