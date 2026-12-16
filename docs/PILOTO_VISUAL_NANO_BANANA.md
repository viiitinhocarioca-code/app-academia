# Projeto Piloto Visual — Biblioteca de Exercícios (Gemini Nano Banana + GIF89a)

- **Ferramenta utilizada:** Gemini Nano Banana (`image-generator` exclusivamente durante o desenvolvimento) + montagem local em loop contínuo via `sharp` (`GIF89a`, `scripts/build-pilot-gifs.ts`). **Zero API ou geração de IA em tempo de execução no aplicativo** (Seção 9).
- **Política leve aprovada (Seção 8):** Para cada exercício concluído, o repositório e o aplicativo armazenam exclusivamente **1 imagem estática de capa (`frame-01-inicio.jpg`, `800×800`, 23–39 KB)** + **1 animação em loop (`demo.gif`, `640×640`, 691–873 KB, cadência `F1 → F2 → F3 → F2`, `loop: 0`, delays `650/360/750/460 ms`)** em `public/media/exercises/<exerciseId>/`. Os quadros intermediários F2/F3 permanecem apenas fora da pasta pública de distribuição.
- **Status no PostgreSQL (`ExerciseMedia`):** Todos os **10 ativos** (5 capas + 5 GIFs) foram registrados via `scripts/register-pilot-visual-media.ts` com `licenseStatus: "ORIGINAL_AI"`, `reviewStatus: "PENDING"` e `isDistributable: false` até revisão e aprovação formal de profissional de Educação Física (Seção 7).

---

## 1. Resumo Consolidado — 5/5 Concluídos e Aprovados na Revisão Independente

| Exercício | ID Interno | Vídeos Inspecionados (Seção 2) | Capa (`jpg`) | Animação (`demo.gif`) | Parecer Independente v2 | Status no Banco |
| :--- | :--- | :--- | :---: | :---: | :--- | :--- |
| **Personagem-Âncora 3D Original** | `_anchor` | Padrão interno ApexFit | 30.473 B | — | `APROVADO PARA REVISÃO HUMANA` | Referência de estúdio |
| **Supino Reto com Barra (v2)** | `cmxo57ja7000gjgohcv2sp2wc` | EN `4Y2ZdHCOXok` · PT `fG_03xSzT2s` | 36.292 B | 742.744 B | **3/3 `APROVADO PARA REVISÃO HUMANA`** | `PENDING` (`isDistributable: false`) |
| **Agachamento Livre com Barra (v4)** | `cmxo5u2ct006uigoh3tlrmsuv` | EN `bEv6CCg2BC8` · PT `4L5nBs8Eq7g` | 30.347 B | 736.629 B | **3/3 `APROVADO PARA REVISÃO HUMANA`** | `PENDING` (`isDistributable: false`) |
| **Puxada Frontal Aberta na Polia** | `cmxo57jbi000mjgoh2rytxiwu` | EN `CAwf7n6Luuc` · PT `Hu3TbPgEGDo` | 39.203 B | 872.723 B | **3/3 `APROVADO PARA REVISÃO HUMANA`** | `PENDING` (`isDistributable: false`) |
| **Rosca Direta com Barra (v2)** | `cmxo5u29a0062igohvwjsgzr6` | EN `LY1V6UbRHFM` · PT `Q8TqfD8E7BU` | 28.944 B | 727.220 B | **3/3 `APROVADO PARA REVISÃO HUMANA`** | `PENDING` (`isDistributable: false`) |
| **Elevação Lateral com Halteres** | `cmxo57jdi0012jgohknvwm80r` | EN `3VcKaXpzqRo` · PT `ORparUDksUk` | 23.664 B | 691.307 B | **3/3 `APROVADO PARA REVISÃO HUMANA`** | `PENDING` (`isDistributable: false`) |

---

## 2. Histórico de Ajustes e Verificação Biomecânica (Seções 3–7)

1. **Supino Reto com Barra (v2)**:
   - Correções aplicadas após Rodada v1: pegada pronada alargada para ~1,35× largura dos ombros, postes e suportes J-hooks simétricos nos dois lados do rack, antebraços verticais em F2/F3.
   - Revisor v2: `APROVADO PARA REVISÃO HUMANA` nos 3 quadros.
2. **Agachamento Livre com Barra (v4)**:
   - Correções aplicadas após Rodada v1 e v2: short cinza-carvão 100% opaco (zero transparência), canelas/panturrilhas em cinza sólido liso padrão, base simétrica com calcanhares planos e quadro F2 v4 gerado partindo do paralelo (`F3`) a meio caminho (~45°, cabeça a ~20% da borda superior).
   - Revisor v2 (após inspeção de F2 v4): `APROVADO PARA REVISÃO HUMANA` nos 3 quadros.
3. **Puxada Frontal Aberta na Polia**:
   - Vista posterolateral mostrando latíssimo do dorso em vermelho e deslocamento real da pilha de pesos nas hastes entre F1 → F2 → F3, cabo contínuo pelas duas roldanas e coxas travadas sob o rolo.
   - Revisor v2: `APROVADO PARA REVISÃO HUMANA` nos 3 quadros.
4. **Rosca Direta com Barra (v2)**:
   - Correções aplicadas após Rodada v1: polegares fechados envolvendo a barra em pegada supinada em F2, punhos alinhados e nível simétrico da barra no topo em F3 mantendo continuidade com F1.
   - Revisor v2: `APROVADO PARA REVISÃO HUMANA` nos 3 quadros.
5. **Elevação Lateral com Halteres**:
   - Abdução bilateral no plano escapular até 90° mantendo ~15° de flexão nos cotovelos, trapézio relaxado e deltoide lateral destacado em vermelho.
   - Revisor v1: `APROVADO PARA REVISÃO HUMANA` nos 3 quadros.

---

## 3. Condições de Utilização

- Todos os ativos pertencem exclusivamente ao projeto ApexFit (`Original - Uso Exclusivo ApexFit`).
- Nenhuma mídia gerada é exibida aos alunos enquanto `isDistributable = false`. Após aprovação final de profissional de Educação Física, a liberação ocorre atualizando `reviewStatus = "APPROVED"`, `isDistributable = true` e `isPrimary = true` no registro `ANIMATION` (`demo.gif`) correspondente.
