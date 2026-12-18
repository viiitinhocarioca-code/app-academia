# Matriz de Licenciamento e Conformidade de Ativos — ApexFit

> Complementa `docs/AUDITORIA_VISUAL_BIBLIOTECA.md` e `docs/EXERCISE_MEDIA_QUEUE.json`.

## 1. Catálogo de Exercícios (`exercises-dataset`)
- **Fonte:** `https://github.com/hasaneyldrm/exercises-dataset` (1.324 registros importados de forma idempotente via `scripts/import-exercises-dataset.ts`).
- **Licença do Código e Metadados JSON:** MIT License (uso, tradução e indexação permitidos com preservação do identificador original `externalId`).
- **Animações GIF externas de origem terceiro:** **NÃO redistribuídas.** Todos os 1.324 registros `ExerciseMedia` externos foram importados permanentemente com `licenseStatus = "UNAUTHORIZED"`, `reviewStatus = "REJECTED"` e `isDistributable = false`, bloqueados em queries e telas do aplicativo.

## 2. Demonstrações Originais 3D (`ORIGINAL_AI`)
- **Produção:** Exclusivamente em tempo de desenvolvimento via Gemini Nano Banana (`image-generator`) + empacotamento local GIF89a (`sharp`), seguindo referências biomecânicas analisadas no YouTube.
- **Status Atual Validado:** **12 exercícios** com 12 imagens `frame-01-inicio.jpg` + 12 animações `demo.gif` (`licenseStatus = "ORIGINAL_AI"`, `reviewStatus = "APPROVED"`, `isDistributable = true`).
- **Condição de Uso:** Propriedade original e exclusiva do aplicativo ApexFit, sem marcas comerciais de terceiros e sem geração de imagens em runtime no produto.

## 3. Mapas, Bibliotecas e Dependências
- **Dependências do aplicativo:** Next.js (MIT), React (MIT), Prisma (Apache-2.0), Zod (MIT), Lucide Icons (ISC), Tailwind CSS (MIT). Nenhuma dependência proprietária paga sem autorização foi adicionada.
- **Mapas (Bloco 2):** Ao integrar exibição de percursos GPS no Bloco 2, priorizar renderização SVG de percurso privado próprio e/ou `MapLibre GL JS` (BSD-3-Clause) com provedor sem assinatura paga não autorizada.

## 4. Fotografias Privadas de Alunos
- Armazenadas sob controle do titular (`StudentProfile`), protegidas por autenticação, `shareWithTrainer` configurável pelo aluno e exclusão definitiva sob demanda (conformidade LGPD). Proibida qualquer utilização para publicidade, treino de modelos ou demonstrações.
