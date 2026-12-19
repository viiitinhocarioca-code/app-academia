# Regras Determinísticas de Nutrição — ApexFit (Fase 3)

> **Princípio fundamental:** Nenhum cálculo alimentar, conversão de medidas ou equivalência nutricional utiliza LLM/IA generativa em runtime. Todas as fórmulas são determinísticas, auditáveis em `src/modules/nutrition/calculator.ts` e testadas em `tests/fase3_nutrition_engine.test.mts`.

---

## 1. Base de Dados de Alimentos

- **Fonte de referência primária:** **TACO 4ª edição (NEPA/UNICAMP)** — tabela pública brasileira de composição de alimentos.
- Cada alimento armazena `source`, `referenceGrams` (padrão 100g/100ml), `preparationState` (`RAW`, `COOKED`, `GRILLED`, `BAKED`, `BOILED`, `ROASTED`, `FRESH`, `PREPARED`), macros e micronutrientes quando disponíveis, tags de alérgenos/intolerâncias (`allergens`, `intolerances`) e `purchaseConversionFactor`.
- **Diferenciação obrigatória:** alimentos crus, cozidos, grelhados e assados possuem registros distintos — nunca misturar valores crus com cozidos.
- **Alimentos personalizados:** cada nutricionista pode cadastrar seus próprios alimentos/preparações, estritamente isolados por `nutritionistId`.

---

## 2. Modalidades de Prescrição

Um mesmo plano alimentar pode combinar livremente as três modalidades:

1. **`FIXED` (Refeição Fixa):** alimentos e quantidades exatas definidas pelo nutricionista.
2. **`MULTIPLE_OPTIONS` (Múltiplas Opções):** opções completas e equivalentes (ex.: Opção A, Opção B, Opção C) escolhidas pelo paciente no momento do registro.
3. **`FLEXIBLE_GROUPS` (Grupos Flexíveis com Equivalência):** permite ao paciente combinar múltiplos alimentos dentro de um grupo (ex.: "Monte seu Almoço — Grupo Carboidratos") usando percentuais.

---

## 3. Matemática de Equivalência Flexível (`calculateFlexibleGroupPortions`)

Cada alimento pertencente a um grupo flexível possui `equivalentPortionGrams`: a quantidade daquele alimento que equivale a **100%** da meta prescrita pelo nutricionista para aquele grupo.

**Fórmula obrigatória:**

```text
grams = roundToStep(equivalentPortionGrams * (proportionPct / 100), roundingStepG)
```

### Exemplo prático validado

- Meta do grupo Carboidratos: `Arroz branco cozido = 120 g` (100%) OU `Batata inglesa cozida = 200 g` (100%).
- Combinação **50% / 50%**:
  - Arroz: `120 × 0,50 = 60 g`
  - Batata: `200 × 0,50 = 100 g`
  - **NUNCA** se divide a média dos pesos (`(120 + 200) / 2`).
- Combinação **70% / 30%**:
  - Arroz: `120 × 0,70 = 84 g`
  - Batata: `200 × 0,30 = 60 g`

### Validações aplicadas

- Soma das proporções (`proportionPct`) deve fechar exatamente `100%` (tolerância `±0,01%`).
- Rejeita alimentos duplicados no mesmo grupo.
- Rejeita alimentos sem `equivalentPortionGrams > 0`.
- Rejeita combinações abaixo de `minPct` ou acima de `maxPct` configurados pelo nutricionista.
- Arredondamento opcional via `roundingStepG` (ex.: múltiplos de `5 g`), preservando transparência do valor bruto vs. arredondado.

---

## 4. Medidas Caseiras

- A função `convertHouseholdMeasureToGrams` só converte uma medida caseira (colher de sopa, xícara, copo, unidade) em gramas se existir uma conversão explicitamente cadastrada com **`validated: true`**.
- Não assumir pesos genéricos para medidas não validadas.

---

## 5. Alertas de Segurança Alimentar

- `checkFoodSafetyWarnings` cruza os alimentos prescritos com as alergias, intolerâncias e restrições registradas na **anamnese nutricional** do paciente.
- O sistema **emite alerta preventivo**, sem substituir o julgamento clínico do nutricionista e sem emitir diagnósticos automatizados.

---

## 6. Lista de Compras Inteligente

- `buildShoppingListFromEntries` agrega os itens do plano alimentar conforme os dias selecionados e aplica `purchaseConversionFactor` (quando disponível) para estimar o peso de compra (ex.: alimento cru vs. cozido), agrupando por categoria de compra (`PRODUCE`, `PROTEINS`, `CEREALS`, `DAIRY`, `GROCERY`, `OTHER`).

---

## 7. Privacidade e Separação Comercial

- Nenhum dado nutricional, anamnese, alergia, restrição, peso ou adesão alimentar pode ser compartilhado com lojistas ou utilizado para segmentar ofertas comerciais.
- Exibição de calorias e macros ao aluno é **opt-in pelo nutricionista** (`showCaloriesToStudent` e `showMacrosToStudent`, padrão `false`).
