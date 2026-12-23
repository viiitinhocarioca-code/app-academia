# Raio-X do Aluno

Cartão no topo da ficha do aluno, para o personal e para o nutricionista. Cruza treino, dieta,
corrida, sono e peso das últimas 4 semanas e aponta **possíveis causas** quando a força cai.
Não usa IA, não faz diagnóstico e não altera treino nem dieta.

## Regras (`src/modules/raio-x/engine.ts`, constante `RAIO_X_LIMITS`)

| Regra | Alerta quando | Dados mínimos |
| --- | --- | --- |
| Força | 2+ exercícios caíram 5% ou mais (carga ajustada pelas repetições, fórmula de Epley) | 2 exercícios com 2 treinos em cada período |
| Proteína | Mais de 10% abaixo da meta em metade dos dias ou mais | 7 dias com 75% das refeições registradas |
| Corrida | Volume subiu 30% ou mais | 2 corridas e 5 km no período anterior |
| Sono | Média abaixo de 6 h | 7 check-ins com sono |
| Peso | Tendência de perda acima do limite do nutricionista | 3 pesagens em 14 dias |

**Pendente:** os limites são ponto de partida e precisam da validação de um personal e de um
nutricionista antes do lançamento.

## Permissões

Categorias em `HealthDataPermission.allowedCategories`: `WEIGHT`, `COMPOSITION`, `NUTRITION`,
`SLEEP`, `TRAINING`. Sem registro, o acesso é negado. Cada profissional sempre vê o próprio
trabalho (personal: treino e corrida; nutricionista: a dieta que prescreveu). O sono também exige
que o aluno tenha compartilhado o check-in.

## Onde fica gravado

Não há tabela nova. Ações do personal vão para `RetentionFollowUp` (`category = RAIO_X`), do
nutricionista para `NutritionistFollowUp` (`category = RAIO_X:<regra>`), e as metas para
`MealPlan.targetsJson` (`proteinGrams`, `maxWeeklyLossPct`). Uma ação silencia o alerta por
14 dias para quem agiu; o colega continua vendo, com a indicação do que foi feito.

## Resultado do ajuste

Quando alguém marca "Já ajustei", o Raio-X acompanha a força a partir daquela data. O primeiro
resultado sai em 14 dias e compara os treinos recentes com as 4 semanas antes do ajuste. Só aparece
para quem pode ver os treinos, e mostra coincidência no tempo, não prova de causa.

## Demonstração

`npm run demo` recria os dados fictícios e abre o app em `http://localhost:3000/demo`, com quatro
passos: Aluna, Personal, Nutri e Resultado. Uma barra no topo troca de papel sem login, e o último
botão recomeça do zero. Os menus mostram só o que faz parte da história; nada é apagado.

O modo só existe em desenvolvimento e com banco local (`NEXT_PUBLIC_DEMO_MODE=1`). Em produção, a
página e a rota respondem 404. Para criar só os dados, use `npm run db:seed-raio-x`.
