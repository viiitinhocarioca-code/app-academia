# Auditoria Visual da Biblioteca de Exercícios (Seção 1 & Pré-Requisito Seção 2)

> Auditoria executada diretamente sobre o banco PostgreSQL (`app_academia`) via `scripts/audit-visual-library.ts`.
> **Nenhuma API de geração de IA foi incorporada ao código do aplicativo**, respeitando integralmente a Seção 9.

## 1. Diagnóstico Quantitativo da Biblioteca Atual

| Indicador | Quantidade | Observação Técnica |
| :--- | :---: | :--- |
| **Total de exercícios cadastrados** | **1.339** | 1.324 importados (`hasaneyldrm/exercises-dataset`) + 15 exercícios base |
| **Exercícios sem nenhuma mídia associada** | **10** | Exercícios base ainda sem registro de ativo aprovado ou pendente |
| **Exercícios com mídia aprovada e distribuível (`isDistributable = true` e `APPROVED`)** | **5** | 5 exercícios do Projeto Piloto liberados no aplicativo (5 capas + 5 GIFs) |
| **Exercícios que ainda precisam de complementação visual** | **1.334** | Inclui 2 exercícios do Lote 02 aguardando revisão (`PENDING`) e 3 pendentes de geração pós-cota |

### Detalhamento por Status de Licença e Revisão (`ExerciseMedia`)

| Tipo | `licenseStatus` | `reviewStatus` | `isDistributable` | Quantidade | Origem / Situação |
| :--- | :--- | :--- | :---: | :---: | :--- |
| `ANIMATION` | `ORIGINAL_AI` | `APPROVED` | `true` | **5** | Lote Piloto publicado (`demo.gif`) após aprovação do usuário |
| `IMAGE` | `ORIGINAL_AI` | `APPROVED` | `true` | **5** | Lote Piloto publicado (`frame-01-inicio.jpg`) após aprovação do usuário |
| `ANIMATION` | `ORIGINAL_AI` | `PENDING` | `false` | **2** | Lote 02 parcial (*Leg Press 45°* e *Tríceps Corda na Polia*) aguardando aprovação final |
| `IMAGE` | `ORIGINAL_AI` | `PENDING` | `false` | **2** | Lote 02 parcial (*Leg Press 45°* e *Tríceps Corda na Polia*) aguardando aprovação final |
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

## 5. Progresso do Lote 02 (2/5 Concluídos · 3/5 Aguardando Cota do Nano Banana)

- **Seção 2 (Inspeção visual real no YouTube) — CONCLUÍDA 5/5**: 10 vídeos reais (5 EN + 5 PT) assistidos quadro a quadro no Chrome.
- **Concluídos e registrados como `PENDING` (`isDistributable: false`)**:
  - **Leg Press 45°** (`cmxo57jck000ujgohvyv53rei`): 3/3 `APROVADO PARA REVISÃO HUMANA` + `frame-01-inicio.jpg` (50.371 B) + `demo.gif` (924.014 B).
  - **Tríceps Corda na Polia** (`cmxo57jdw0016jgohcxm43on6`): 3/3 `APROVADO PARA REVISÃO HUMANA` + `frame-01-inicio.jpg` (34.806 B) + `demo.gif` (764.381 B).
- **Aguardando reset da cota do Nano Banana (`HTTP 429 RESOURCE_EXHAUSTED`, pesquisa visual já salva em `docs/LOTE02_VISUAL_NANO_BANANA.md`)**:
  - **Cadeira Extensora** (`cmxo57jcu000wjgohuukdlkyn`): `F1` aprovado; `F2/F3` reprovados no QA por haste extra no came (fora de `public/`).
  - **Remada Baixa com Triângulo** (`cmxo57jc1000qjgohwck4zhep`): pronto para gerar `F1/F2/F3`.
  - **Desenvolvimento com Halteres** (`cmxo57jdb0010jgoh2oed8qsm`): pronto para gerar `F1/F2/F3`.
