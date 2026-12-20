# Regras do Motor Determinístico de Substituição — ApexFit (Etapa 4.1-A)

## 1. Princípio
O motor ([substitution.ts](file:///C:/Users/vitor/app-academia/src/modules/biomechanics/substitution.ts)) opera **100% por regras determinísticas** — zero inteligência artificial generativa durante o treino.

## 2. Três Níveis de Classificação
1. **`AUTHORIZED_DIRECT`**: alternativa explicitamente autorizada pelo personal na ficha (`alternativeExerciseIds` / `alternativeConfigsJson`) ou regra validada em `ExerciseSubstitutionRule` que preserva região, padrão motor e equipamentos disponíveis (sem bloqueio em `blockedAlternativeIds`).
2. **`REQUIRES_PROFESSIONAL_APPROVAL`**: alternativa biomecanicamente compatível (mesmo grupo muscular, mesma região enfatizada e mesmo padrão de movimento) ainda não autorizada explicitamente pelo personal. Não entra para execução direta.
3. **`INCOMPATIBLE`**: bloqueada pelo personal, exercício `UNCLASSIFIED`, grupo muscular diferente, região enfatizada diferente, padrão motor diferente ou equipamento indisponível no ambiente ativo.

A liberação na sessão exige que ambos estejam validados, com ângulo coincidente, modalidade e lateralidade compatíveis. Exige prescrição específica de séries, repetições, intervalo e carga ou orientação. Um inventário cadastrado vazio impede trocas. A consulta ocorre ao iniciar a sessão. Para sessões antigas sem associação inequívoca entre item e autorização, peça orientação. Trocas em métodos especiais continuam bloqueadas.

## 3. Prova Biomecânica Obrigatória (Exemplos)
- **Supino Inclinado (`PECTORAL_CLAVICULAR_UPPER` / `PUSH_INCLINED`)** → **Supino Reto (`PECTORAL_STERNOCOSTAL_MID` / `PUSH_HORIZONTAL`)**: **`INCOMPATIBLE`**.
- **Supino Inclinado (`PECTORAL_CLAVICULAR_UPPER` / `PUSH_INCLINED`)** → **Supino Declinado (`PECTORAL_ABDOMINAL_LOWER` / `PUSH_DECLINED`)**: **`INCOMPATIBLE`**.
- **Supino Inclinado Halteres** → **Supino Inclinado Máquina** (com regra validada e equipamento disponível): **`AUTHORIZED_DIRECT`**.
- **Qualquer exercício `UNCLASSIFIED`**: **`INCOMPATIBLE`** para substituição automática.

## 4. Regras de Carga e Histórico
- A substituição **NUNCA transfere automaticamente a carga** do exercício original para o substituto.
- Cada exercício mantém seu próprio histórico de cargas (`lastLoadKg` consultado por `exerciseId`).
- A ficha original (`WorkoutPlan`) **não é alterada** por uma substituição pontual; o evento é gravado em `ExerciseSubstitutionLog` na mesma transação da sessão, visível ao personal.

## 5. Proteção de Blocos Obrigatórios
O comando `DEFER_BUSY_EXERCISE` em [engine.ts](file:///C:/Users/vitor/app-academia/src/modules/execution/engine.ts) rejeita o adiamento (`REORDER_BLOCKED_PROTECTED_BLOCK`) quando `allowReorder === false`, `blockOrderLocked === true` ou `trainingMethod` ∈ `{ WARMUP, PREPARATORY, BI_SET, TRI_SET, SUPER_SET, CIRCUIT }`.

## Revisão de restrições

Não se interpreta texto de saúde como autorização automática. Quando há limitações, histórico de lesões, cirurgias ou condições relatadas, a alternativa requer conferência explícita pelo responsável pela anamnese. Uma atualização posterior à ficha exige nova análise. Conjuntos reutilizáveis não transportam a confirmação individual no editor. A profissão e a avaliação individual continuam determinantes. A tela de execução trabalha com a prescrição capturada no início da sessão. Para alterações durante uma sessão offline, aguarde sincronização e avaliação profissional.

A execução direta exige ficha com autorização, carga ou orientação específica, séries, repetições e descanso. Em blocos avançados a troca fica desativada. Há testes para regiões diferentes mesmo quando o personal indicou o candidato, e para a reavaliação após alteração das limitações.
