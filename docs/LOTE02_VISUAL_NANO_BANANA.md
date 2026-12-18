# Lote 02 Visual — Biblioteca de Exercícios (Gemini Nano Banana + GIF89a)

- **Ferramenta utilizada:** Gemini Nano Banana (`image-generator` exclusivamente durante o desenvolvimento) + montagem local em loop contínuo via `sharp` (`GIF89a` via `scripts/build-lote02-gifs.ts` e `scripts/visual-pipeline/package-batch.ts`). **Zero API ou geração de IA em tempo de execução no aplicativo** (Seção 9).
- **Política leve mantida (Seção 8):** Para cada um dos **5 exercícios concluídos**, o repositório e a aplicação armazenam exclusivamente **1 imagem estática de capa (`frame-01-inicio.jpg`, `800×800`, 25–50 KB)** + **1 animação em loop (`demo.gif`, `640×640`, 468–924 KB, cadência `F1 → F2 → F3 → F2`, `loop: 0`, delays `650/360/750/460 ms`)** em `public/media/exercises/<exerciseId>/`. Os quadros brutos permanecem em `data/visual-batches/` (ignorado pelo Git) e nos artifacts de desenvolvimento.
- **Status no PostgreSQL (`ExerciseMedia`):** Todos os **10 ativos** (5 capas + 5 GIFs) foram aprovados e liberados para distribuição no aplicativo via `scripts/approve-lote02-media.ts` com `licenseStatus: "ORIGINAL_AI"`, `reviewStatus: "APPROVED"`, `isDistributable: true` e `isPrimary: true` no `demo.gif` (junto com os 2 equivalentes base vinculados do Piloto).

---

## 1. Resumo Consolidado — 5/5 Aprovados e Publicados no Aplicativo

| Exercício | ID Interno | Vídeos Inspecionados (Seção 2) | Capa (`jpg`) | Animação (`demo.gif`) | Parecer QA Independente | Status no Banco |
| :--- | :--- | :--- | :---: | :---: | :--- | :--- |
| **Leg Press 45°** | `cmxo57jck000ujgohvyv53rei` | EN `B6rGDcfyPto` · PT `adPY6cd4h58` | 50.371 B | 924.014 B | **3/3 `APROVADO PARA REVISÃO HUMANA`** | `APPROVED` (`isDistributable: true`) |
| **Cadeira Extensora** | `cmxo57jcu000wjgohuukdlkyn` | EN `ljO4jkwv8wQ` · PT `el3oHblB5DM` | 47.729 B | 922.318 B | **3/3 `APROVADO PARA REVISÃO HUMANA`** | `APPROVED` (`isDistributable: true`) |
| **Tríceps Corda na Polia** | `cmxo57jdw0016jgohcxm43on6` | EN `_w-HpW70nSQ` · PT `btj6dDfAQ2w` | 34.806 B | 764.381 B | **3/3 `APROVADO PARA REVISÃO HUMANA`** | `APPROVED` (`isDistributable: true`) |
| **Remada Baixa com Triângulo** | `cmxo57jc1000qjgohwck4zhep` | EN `xQNrFHEMhI4` · PT `EHHKXwVcAoM` | 41.947 B | 798.587 B | **3/3 `APROVADO PARA REVISÃO HUMANA`** | `APPROVED` (`isDistributable: true`) |
| **Desenvolvimento com Halteres** | `cmxo57jdb0010jgoh2oed8qsm` | EN `guW_ENwLOMI` · PT `rH-ns_GJM3U` | 25.651 B | 467.862 B | **3/3 `APROVADO PARA REVISÃO HUMANA`** | `APPROVED` (`isDistributable: true`) |

---

## 2. Histórico de Ajustes e Verificação Biomecânica (Seções 3–7)

1. **Leg Press 45° (`cmxo57jck000ujgohvyv53rei`)**
   - Máquina inclinada a 45° *plate-loaded* com trilhos cromados, alças laterais, lombar/glúteos 100% colados no banco em F3 (~90°) sem *butt wink*, calcanhares firmes na plataforma e quadríceps em carmesim. Revisor: 3/3 aprovado.
2. **Cadeira Extensora (`cmxo57jcu000wjgohuukdlkyn`)**
   - Após reprovar as versões v1/v2 por haste extra saindo do cubo do came em F2/F3, a geração `F2 v3` e `F3 v3` consolidou a geometria limpa da alavanca até o rolo na tíbia distal (acima dos tornozelos) com elevação progressiva da pilha de pesos na torre esquerda. Revisor: 3/3 aprovado.
3. **Tríceps Corda na Polia (`cmxo57jdw0016jgohcxm43on6`)**
   - Torre alta, úmeros fixos ao tronco, abertura lateral natural da corda em "V" ao lado das coxas em F3 e elevação proporcional da pilha de pesos em F1 → F2 → F3. Revisor: 3/3 aprovado.
4. **Remada Baixa com Triângulo (`cmxo57jc1000qjgohwck4zhep`)**
   - Após reprovar a primeira `F2` por amplitude avançada (~85%), a regeneração `F2 v2` posicionou o puxador V-bar exatamente no ponto médio (~50%) sobre o terço médio das coxas com cotovelos em ~120°, preservando coluna neutra ereta, cabo horizontal e progressão da pilha de pesos em F1 → F2 v2 → F3. Revisor: 3/3 aprovado.
5. **Desenvolvimento com Halteres (`cmxo57jdb0010jgoh2oed8qsm`)**
   - Banco regulável a ~80°, margem superior ampliada no quadro âncora `F1` garantindo extensão completa dos halteres acima da cabeça sem cortes em F2/F3, movimento no plano escapular (~25–30°), pés firmes no chão e deltoides anterior/lateral em carmesim. Revisor: 3/3 aprovado.

---

## 3. Condições de Utilização

- Todos os ativos pertencem exclusivamente ao projeto ApexFit (`Original - Uso Exclusivo ApexFit`).
- Nenhuma mídia `UNAUTHORIZED` é exibida aos alunos (`isDistributable = false`). Os 5 exercícios do Lote 02 já foram promovidos para `reviewStatus = "APPROVED"`, `isDistributable = true` e `isPrimary = true` no registro `ANIMATION` (`demo.gif`) via `scripts/approve-lote02-media.ts`.
