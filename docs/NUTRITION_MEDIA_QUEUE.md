# Fila de Mídias de Alimentos e Categorias Nutricionais — ApexFit

> **Regra comercial inviolável:** Imagens geradas por IA **nunca** podem ser usadas para representar produtos comerciais reais vendidos por lojistas. Os lojistas enviam exclusivamente fotografias reais dos próprios produtos via `/api/merchant/products/upload` (validadas por magic bytes e limpas de EXIF/GPS).

---

## Escopo de Recursos Ilustrativos de Alimentos

As imagens ilustrativas abaixo são opcionais para enriquecer a biblioteca TACO e categorias de cardápios durante o desenvolvimento. Enquanto a cota do Nano Banana estiver limitada, a biblioteca de alimentos e o editor de planos funcionam integralmente com ícones e badges limpos.

| Categoria (`FoodCategory`) | Exemplos | Status Atual | Prioridade | Observação |
| --- | --- | --- | --- | --- |
| `CARB` | Arroz branco cozido, batata inglesa cozida, batata-doce, mandioca | PENDENTE (ícone ativo) | Alta | Diferenciar visualmente cozido vs. grelhado/assado |
| `PROTEIN` | Peito de frango grelhado, ovos, patinho moído, tilápia | PENDENTE (ícone ativo) | Alta | Sem marcas comerciais |
| `CEREAL` | Aveia em flocos, pão integral, cuscuz | PENDENTE (ícone ativo) | Média | — |
| `LEGUME` | Feijão carioca cozido, feijão preto, lentilha | PENDENTE (ícone ativo) | Média | — |
| `FRUIT` | Banana prata, maçã, mamão, morango | PENDENTE (ícone ativo) | Média | — |
| `VEGETABLE` | Brócolis cozido, alface, tomate, cenoura | PENDENTE (ícone ativo) | Baixa | — |
| `DAIRY` | Iogurte natural, leite desnatado, queijo minas | PENDENTE (ícone ativo) | Baixa | — |
| `FAT` | Azeite de oliva, abacate, castanha-do-pará | PENDENTE (ícone ativo) | Baixa | — |
| `BEVERAGE` | Água, café sem açúcar, água de coco | PENDENTE (ícone ativo) | Baixa | — |
| `PREPARATION` | Omelete simples, tapioca | PENDENTE (ícone ativo) | Baixa | — |

## Critério de Retomada

1. Priorizar a biblioteca de exercícios (`docs/EXERCISE_MEDIA_PROGRESS.md`) antes das ilustrações de alimentos.
2. Quando houver cota disponível, gerar ilustrações neutras em fundo escuro/transparente compatíveis com `#171717` / `#242424`.
3. Registrar prompt, arquivo e status de revisão neste documento.
