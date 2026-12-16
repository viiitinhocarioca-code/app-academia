# Auditoria Visual da Biblioteca de Exercícios (Seção 1 & Pré-Requisito Seção 2)

> Auditoria executada diretamente sobre o banco PostgreSQL (`app_academia`) via `scripts/audit-visual-library.ts`.
> **Nenhuma API de geração de IA foi incorporada ao código do aplicativo**, respeitando integralmente a Seção 9.

## 1. Diagnóstico Quantitativo da Biblioteca Atual

| Indicador | Quantidade | Observação Técnica |
| :--- | :---: | :--- |
| **Total de exercícios cadastrados** | **1.339** | 1.324 importados (`hasaneyldrm/exercises-dataset`) + 15 exercícios base |
| **Exercícios sem nenhuma mídia associada** | **0** | Todos possuem registro em `ExerciseMedia`, porém não liberado |
| **Mídias aprovadas e distribuíveis (`isDistributable = true` e `APPROVED`)** | **0** | Nenhuma animação/imagem pronta e autorizada para exibição ao aluno |
| **Exercícios que precisam de complementação visual** | **1.339** | **100%** da biblioteca aguarda mídia original produzida/licenciada |

### Detalhamento por Status de Licença e Revisão (`ExerciseMedia`)

| Tipo | `licenseStatus` | `reviewStatus` | `isDistributable` | Quantidade | Origem / Situação |
| :--- | :--- | :--- | :---: | :---: | :--- |
| `ANIMATION` | `UNAUTHORIZED` | `REJECTED` | `false` | **1.324** | Mídias herdadas (`Gym visual`), bloqueadas por ausência de licença de redistribuição |
| `IMAGE` | `PENDING` | `PENDING` | `false` | **7** | Cadastros iniciais sem imagem final validada |
| `ANIMATION` | `ORIGINAL_AI` | `APPROVED` | `false` | **8** | Registros seed com distribuição desabilitada (`isDistributable: false`) até validação final de ativo |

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

## 4. Progresso da Seção 2 e Lote Piloto (Atualizado)

- **Seção 2 (Inspeção visual real no YouTube) — CONCLUÍDA PARA OS 5 PILOTOS**: 10 vídeos reais (1 em inglês e 1 em português para cada exercício) foram abertos e analisados visualmente quadro a quadro via Google Chrome antes de qualquer geração.
- **Lote Piloto no Gemini Nano Banana — PARCIALMENTE CONCLUÍDO (10/15 frames + 1 âncora)**:
  - **Concluídos (3/3 frames completos)**: Rosca Direta com Barra e Elevação Lateral com Halteres.
  - **Parciais por limite temporário de cota (`RESOURCE_EXHAUSTED` 429 — reset em ~4h57m)**: Supino Reto com Barra (2/3 frames), Agachamento Livre com Barra (1/3 frames) e Puxada Frontal Aberta na Polia (1/3 frames).
- **Status de publicação e política leve aprovada**: por decisão do projeto para economizar armazenamento e manter o aplicativo leve, cada exercício concluído armazena exclusivamente **1 imagem estática de capa** (`frame-01-inicio.jpg`, ~33–51 KB) + **1 animação em loop (`demo.gif`, ~407–439 KB)** em `public/media/exercises/<exerciseId>/`, mantendo quadros intermediários fora do repositório após a geração do GIF. Todos os registros permanecem em `ExerciseMedia` com `reviewStatus: "PENDING"` e `isDistributable: false` até revisão e aprovação final (consulte `docs/PILOTO_VISUAL_NANO_BANANA.md`).
