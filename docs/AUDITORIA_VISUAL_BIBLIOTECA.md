# Auditoria Visual da Biblioteca de Exercícios (Seção 1 & Pré-Requisito Seção 2)

> Auditoria executada diretamente sobre o banco PostgreSQL (`app_academia`) via `scripts/audit-visual-library.ts`.
> **Nenhuma API de geração de IA foi incorporada ao código do aplicativo**, respeitando integralmente a Seção 9.

## 1. Diagnóstico Quantitativo da Biblioteca Atual

| Indicador | Quantidade | Observação Técnica |
| :--- | :---: | :--- |
| **Total de exercícios cadastrados** | **1.339** | 1.324 importados (`hasaneyldrm/exercises-dataset`) + 15 exercícios base |
| **Exercícios sem nenhuma mídia associada** | **7** | Exercícios base ainda sem registro de ativo aprovado ou pendente (alvo principal do Lote 03) |
| **Exercícios com mídia aprovada e distribuível (`isDistributable = true` e `APPROVED`)** | **5** | 5 exercícios do Projeto Piloto liberados no aplicativo (5 capas + 5 GIFs) |
| **Exercícios que ainda precisam de complementação visual** | **1.334** | Inclui 5 exercícios do Lote 02 concluídos em revisão (`PENDING`) e 1.329 restantes |

### Detalhamento por Status de Licença e Revisão (`ExerciseMedia`)

| Tipo | `licenseStatus` | `reviewStatus` | `isDistributable` | Quantidade | Origem / Situação |
| :--- | :--- | :--- | :---: | :---: | :--- |
| `ANIMATION` | `ORIGINAL_AI` | `APPROVED` | `true` | **5** | Lote Piloto publicado (`demo.gif`) após aprovação do usuário |
| `IMAGE` | `ORIGINAL_AI` | `APPROVED` | `true` | **5** | Lote Piloto publicado (`frame-01-inicio.jpg`) após aprovação do usuário |
| `ANIMATION` | `ORIGINAL_AI` | `PENDING` | `false` | **5** | Lote 02 completo (`demo.gif`, 5/5 aprovados no QA) aguardando aprovação humana |
| `IMAGE` | `ORIGINAL_AI` | `PENDING` | `false` | **5** | Lote 02 completo (`frame-01-inicio.jpg`, 5/5 aprovados no QA) aguardando aprovação humana |
| `ANIMATION` | `UNAUTHORIZED` | `REJECTED` | `false` | **1.324** | Mídias herdadas (`Gym visual`), bloqueadas por ausência de licença de redistribuição |

## 2. Projeto Piloto — 5 Exercícios Selecionados

Critério: exercícios clássicos de alta frequência em prescrições, abrangendo grupos musculares e equipamentos distintos (barra, polia, halteres):

1. **Supino Reto com Barra** (`Barbell Bench Press`)
   - ID interno: `cmxo57ja7000gjgohcv2sp2wc`
   - Grupo muscular principal: Peito · Equipamento: Barra Livre
2. **Agachamento Livre com Barra** (`barbell full squat`)
   - ID interno: `cmxo5u2ct006uigoh3tlrmsuv` (`externalId: 0043`)
   - Grupo muscular principal: Glúteos · Equipamento: Barra Livre
3. **Puxada Frontal Aberta na Polia** (`Wide-Grip Lat Pulldown`)
   - ID interno: `cmxo57jbi000mjgoh2rytxiwu`
   - Grupo muscular principal: Costas · Equipamento: Polia / Cabo
4. **Rosca Direta com Barra** (`barbell curl`)
   - ID interno: `cmxo5u29a0062igohvwjsgzr6` (`externalId: 0031`)
   - Grupo muscular principal: Bíceps · Equipamento: Barra Livre
5. **Elevação Lateral com Halteres** (`Dumbbell Lateral Raise`)
   - ID interno: `cmxo57jdi0012jgohknvwm80r`
   - Grupo muscular principal: Ombros · Equipamento: Halteres

## 3. Padrão Visual Definido (Seção 4)

- Personagem humano adulto, atlético e original (identidade única reutilizada em toda a biblioteca, sem copiar personagens de terceiros).
- Ilustração anatômica 3D realista com proporções consistentes e musculatura definida.
- Destaque anatômico em vermelho apenas nos músculos motores principais trabalhados.
- Equipamentos genéricos em cores neutras (grafite/cinza fosco), sem marcas comerciais.
- Fundo branco ou neutro claro/fosco uniforme, iluminação homogênea e câmera fixa por exercício.
- Ausência total de texto, setas decorativas ou marcas d'água na imagem.
- Armazenamento compatível em `public/media/exercises/<exerciseId>/` otimizado para dispositivos móveis (`webp` animado ou sequência de keyframes estáticos aprovados, sem simular animações incorretas).

## 4. Progresso da Seção 2 e Lote Piloto (Concluído 5/5)

- **Seção 2 (Inspeção visual real no YouTube) — CONCLUÍDA PARA OS 5 PILOTOS**: 10 vídeos reais (1 em inglês e 1 em português para cada exercício) foram abertos e analisados visualmente quadro a quadro via Google Chrome antes de qualquer geração.
- **Lote Piloto no Gemini Nano Banana — 5/5 CONCLUÍDOS E APROVADOS NA REVISÃO INDEPENDENTE (15/15 quadros + 1 âncora)**:
  - **Supino Reto com Barra (v2)**: 3/3 `APROVADO PARA REVISÃO HUMANA` + `demo.gif`
  - **Agachamento Livre com Barra (v4)**: 3/3 `APROVADO PARA REVISÃO HUMANA` + `demo.gif`
  - **Puxada Frontal Aberta na Polia**: 3/3 `APROVADO PARA REVISÃO HUMANA` + `demo.gif`
  - **Rosca Direta com Barra (v2)**: 3/3 `APROVADO PARA REVISÃO HUMANA` + `demo.gif`
  - **Elevação Lateral com Halteres**: 3/3 `APROVADO PARA REVISÃO HUMANA` + `demo.gif`
- **Política leve e status de publicação**: cada exercício armazena exclusivamente **1 capa estática** (`frame-01-inicio.jpg`, `800×800`, 24–39 KB) + **1 animação GIF89a em loop contínuo** (`demo.gif`, `640×640`, 691–873 KB) em `public/media/exercises/<exerciseId>/`. Os 5 exercícios do Piloto (10 ativos) já foram promovidos para `reviewStatus: "APPROVED"` e `isDistributable: true` via `scripts/approve-pilot-media.ts` (consulte `docs/PILOTO_VISUAL_NANO_BANANA.md`).

## 5. Progresso do Lote 02 (Concluído 5/5) e Pré-Produção do Lote 03

- **Seção 2 (Inspeção visual real no YouTube) — CONCLUÍDA 5/5 NO LOTE 02 E 5/5 NO LOTE 03**: 20 vídeos reais (10 EN + 10 PT) assistidos quadro a quadro no Chrome.
- **Lote 02 — 5/5 Concluídos, Aprovados no QA Independente e Registrados como `PENDING` (`isDistributable: false`)** ([LOTE02_VISUAL_NANO_BANANA.md](file:///C:/Users/vitor/app-academia/docs/LOTE02_VISUAL_NANO_BANANA.md)):
  - **Leg Press 45°** (`cmxo57jck000ujgohvyv53rei`): 3/3 `APROVADO PARA REVISÃO HUMANA` + `frame-01-inicio.jpg` (50.371 B) + `demo.gif` (924.014 B).
  - **Cadeira Extensora** (`cmxo57jcu000wjgohuukdlkyn`): 3/3 `APROVADO PARA REVISÃO HUMANA` + `frame-01-inicio.jpg` (47.729 B) + `demo.gif` (922.318 B).
  - **Tríceps Corda na Polia** (`cmxo57jdw0016jgohcxm43on6`): 3/3 `APROVADO PARA REVISÃO HUMANA` + `frame-01-inicio.jpg` (34.806 B) + `demo.gif` (764.381 B).
  - **Remada Baixa com Triângulo** (`cmxo57jc1000qjgohwck4zhep`): 3/3 `APROVADO PARA REVISÃO HUMANA` + `frame-01-inicio.jpg` (41.947 B) + `demo.gif` (798.587 B).
  - **Desenvolvimento com Halteres** (`cmxo57jdb0010jgoh2oed8qsm`): 3/3 `APROVADO PARA REVISÃO HUMANA` + `frame-01-inicio.jpg` (25.651 B) + `demo.gif` (467.862 B).
- **Lote 03 — Pré-produção concluída (5/5)**: vídeos assistidos, mecânica validada e prompts prontos em [LOTE03_VISUAL_PREPRODUCAO.md](file:///C:/Users/vitor/app-academia/docs/LOTE03_VISUAL_PREPRODUCAO.md) e [batches.ts](file:///C:/Users/vitor/app-academia/scripts/visual-pipeline/batches.ts).
