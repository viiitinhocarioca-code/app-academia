# Fase 03 — Biblioteca Global de Exercícios & Camada de Mídias

## 1. Auditoria do Repositório de Referência

Fonte auditada: `https://github.com/hasaneyldrm/exercises-dataset`

| Ativo no Repositório | Licença Identificada | Decisão no Projeto |
|---|---|---|
| `data/exercises.json` (1.324 exercícios, categorias, músculos, equipamentos, instruções) | **MIT License** (Copyright 2026 Hasan Emir Yıldırım) | **Importação autorizada** com preservação de `externalId` (`0001`–`1324`), normalização e tradução PT-BR. |
| `images/` e `videos/` (180×180 JPG/GIF) | **Exceção de Mídia — © Gym visual** (`NOTICE.md`: *"Cloning this repository does not grant you any license to the media"*) | **Não baixadas nem redistribuídas.** Registradas em `ExerciseMedia` com `licenseStatus: UNAUTHORIZED` e `isDistributable: false`. |

## 2. Importador Idempotente (`scripts/import-exercises-dataset.ts`)

Execução:
```bash
npm run db:import-exercises          # Usa cache em data/imports/exercises.json ou baixa do GitHub
npm run db:import-exercises -- --refresh  # Força novo download
```

Comportamento garantido:
- Validação via `zod` de cada registro; falhas individuais são gravadas em `ImportRun.failuresJson` sem abortar o lote.
- Upsert por chave única `(externalSource, externalId)` sem duplicação em re-execuções.
- Traduções já revisadas por administradores (`translationReviewed: true`) são preservadas em novas importações.
- Operação offline em produção: após a importação, toda a busca e visualização dependem exclusivamente do PostgreSQL local.

## 3. Tradução, Apelidos Populares e Revisão

- `src/modules/exercises/translator.ts`: normaliza grupos musculares e equipamentos, traduz os nomes e instruções para português do Brasil mantendo `nameEn` e `instructionsEn`, e inclui `aliases` populares de academias brasileiras (ex.: *"supino reto"*, *"serrote"*, *"pulley frente"*, *"stiff"*, *"peck deck"*).
- `PATCH /api/admin/exercises/[id]/translation`: endpoint exclusivo para `ADMIN` revisar/corrigir traduções e marcá-las como aprovadas.

## 4. Exercícios Personalizados & Camada Independente de Mídias

- `GET/POST /api/exercises` e `GET/PATCH/DELETE /api/exercises/[id]`: exercícios particulares pertencem a um `trainerId` e são isolados entre profissionais (tentativas cruzadas retornam `403` e gravam `CROSS_TENANT_ACCESS_BLOCKED` no `AuditLog`).
- `src/modules/exercises/media.ts` e `/api/exercises/[id]/media`: suporta GIF, WebP, MP4, PNG e JPG até 10 MB com carregamento sob demanda em `ExerciseMediaViewer.tsx`. Somente mídias com `isDistributable: true` e licença `LICENSED` ou `ORIGINAL_AI` são exibidas.
