# Lote 02 Visual — Biblioteca de Exercícios (Gemini Nano Banana + GIF89a)

- **Ferramenta utilizada:** Gemini Nano Banana (`image-generator` exclusivamente durante o desenvolvimento) + montagem local em loop contínuo via `sharp` (`GIF89a`, `scripts/build-lote02-gifs.ts`). **Zero API ou geração de IA em tempo de execução no aplicativo** (Seção 9).
- **Política leve mantida (Seção 8):** Para cada exercício concluído e aprovado pelo revisor independente, o repositório e a aplicação armazenam exclusivamente **1 imagem estática de capa (`frame-01-inicio.jpg`, `800×800`)** + **1 animação em loop (`demo.gif`, `640×640`, cadência `F1 → F2 → F3 → F2`, `loop: 0`, delays `650/360/750/460 ms`)** em `public/media/exercises/<exerciseId>/`.
- **Bloqueio de cota durante o lote:** Durante o refino da *Cadeira Extensora*, o gerador de imagens atingiu limite de cota (`HTTP 429 RESOURCE_EXHAUSTED`, reset previsto em ~4h56m). Por rigor biomecânico, **nenhuma imagem reprovada foi empacotada** e os 2 exercícios completos aprovados foram registrados no PostgreSQL com `reviewStatus: "PENDING"` e `isDistributable: false`.

---

## 1. Status Consolidado do Lote 02 (5 Exercícios Selecionados)

| Exercício | ID Interno | Vídeos Inspecionados (Seção 2) | Capa (`jpg`) | Animação (`demo.gif`) | Parecer QA Independente | Status no Banco |
| :--- | :--- | :--- | :---: | :---: | :--- | :--- |
| **Leg Press 45°** | `cmxo57jck000ujgohvyv53rei` | EN `B6rGDcfyPto` · PT `adPY6cd4h58` | 50.371 B | 924.014 B | **3/3 `APROVADO PARA REVISÃO HUMANA`** | `PENDING` (`isDistributable: false`) |
| **Tríceps Corda na Polia** | `cmxo57jdw0016jgohcxm43on6` | EN `_w-HpW70nSQ` · PT `btj6dDfAQ2w` | 34.806 B | 764.381 B | **3/3 `APROVADO PARA REVISÃO HUMANA`** | `PENDING` (`isDistributable: false`) |
| **Cadeira Extensora** | `cmxo57jcu000wjgohuukdlkyn` | EN `ljO4jkwv8wQ` · PT `el3oHblB5DM` | — | — | `F1` Aprovado · `F2/F3` Reprovados (haste extra no came) | Aguardando regeneração pós-cota |
| **Remada Baixa com Triângulo** | `cmxo57jc1000qjgohwck4zhep` | EN `xQNrFHEMhI4` · PT `EHHKXwVcAoM` | — | — | Pesquisa YouTube 100% concluída | Aguardando cota Nano Banana |
| **Desenvolvimento com Halteres** | `cmxo57jdb0010jgoh2oed8qsm` | EN `guW_ENwLOMI` · PT `rH-ns_GJM3U` | — | — | Pesquisa YouTube 100% concluída | Aguardando cota Nano Banana |

---

## 2. Notas Biomecânicas e Prompts dos Exercícios Concluídos (2/5)

1. **Leg Press 45° (`cmxo57jck000ujgohvyv53rei`)**
   - **Equipamento real verificado:** Máquina inclinada a 45° *plate-loaded* com dois trilhos guia cromados paralelos, carro móvel com plataforma ampla texturizada preta, pinos bilaterais com anilhas foscas sem marca, encosto/assento angulados e alças laterais junto ao quadril.
   - **Execução & revisão QA:** F1 (~10–15° de flexão segura de joelho no topo), F2 (~125–130° intermediário nos trilhos), F3 (~90° de flexão profunda mantendo lombar e glúteos 100% colados ao banco sem retroversão pélvica e calcanhares totalmente plantados). Quadríceps em vermelho carmesim. Revisor independente: **3/3 aprovado**.

2. **Tríceps Corda na Polia (`cmxo57jdw0016jgohcxm43on6`)**
   - **Equipamento real verificado:** Torre vertical de polia única com roldana alta frontal, cabo contínuo com limitador esférico, mosquetão, corda dupla preta trançada com batentes de borracha e pilha retangular guiada por hastes cromadas.
   - **Execução & revisão QA:** Tronco com leve inclinação anterior (~12–15°), úmeros travados junto às costelas durante todo o percurso, F1 (~95° pegada neutra à frente do peito inferior), F2 (~135° descida intermediária), F3 (~175° com abertura lateral das pontas da corda ao lado das coxas e elevação proporcional da pilha de pesos na torre). Tríceps braquial em vermelho carmesim. Revisor independente: **3/3 aprovado**.

---

## 3. Pendências Prontas para Retomada Pós-Cota (3/5 — Seções 2 e 3 já cumpridas)

> Não é necessário reabrir o YouTube para estes 3 exercícios: todos os vídeos já foram inspecionados visualmente quadro a quadro.

3. **Cadeira Extensora (`cmxo57jcu000wjgohuukdlkyn`)**
   - **Âncora F1 já aprovada em artifacts:** `lote02_legext_f1_inicio_1797545632438.jpg` (torre de pesos à esquerda, pilha em repouso na base, came alinhado ao joelho, rolo estofado na tíbia distal acima dos tornozelos, quadríceps em carmesim).
   - **O que corrigir em F2 e F3 pós-cota:** na primeira geração (`lote02_legext_f2_intermediario_1797545707686.jpg` e `lote02_legext_f3_final_1797545712951.jpg`), surgiu uma haste cinza extra às ~2h saindo do cubo do came em direção à coxa (e dobra em "V" em F3). Ao regenerar F2 (~45° / 135° internos) e F3 (~175–180° horizontais) a partir do `F1` aprovado, explicitar que **apenas o braço único abaixo do cubo central oscila com o rolo na tíbia distal**, mantendo a ascensão da pilha de pesos já observada.

4. **Remada Baixa com Triângulo (`cmxo57jc1000qjgohwck4zhep`)**
   - **Vídeos inspecionados:** EN `https://www.youtube.com/watch?v=xQNrFHEMhI4` (0:20, 0:35, 0:53, 0:55) · PT `https://www.youtube.com/watch?v=EHHKXwVcAoM` (4:10, 6:45, 7:05).
   - **Especificação para geração pós-cota:** Vista 3/4 posterolateral em banco plano conectado à torre baixa com plataformas de pés inclinadas ~45–50°, joelhos semiflexionados (~150–160°), coluna neutra ereta, cabo horizontal com mosquetão ligado ao triângulo (*V-bar*) cromado com pegada neutra; F1 braços estendidos com leve protração escapular e pilha quase no batente, F2 puxada horizontal à altura do umbigo, F3 triângulo próximo ao abdome superior/esterno com cotovelos atrás do tronco e escápulas retraídas + pilha elevada; latíssimo do dorso, romboides e trapézio médio em vermelho carmesim.

5. **Desenvolvimento com Halteres (`cmxo57jdb0010jgoh2oed8qsm`)**
   - **Vídeos inspecionados:** EN `https://www.youtube.com/watch?v=guW_ENwLOMI` (3:30, 4:10, 4:13; comp. `0JfYxMRsUCQ`, `GFblCmuEE18`) · PT `https://www.youtube.com/watch?v=rH-ns_GJM3U` (2:30, 3:15, 3:18, 3:20, 4:10).
   - **Especificação para geração pós-cota:** Vista 3/4 frontal em banco regulável com encosto a ~75–85° e pés firmes no chão; dois halteres hexagonais pretos sem marca; F1 halteres na altura das orelhas/ombros em pegada pronada no plano escapular (~20–30° à frente do plano coronal, antebraços verticais), F2 metade da subida bilateral convergente (~125–135°), F3 extensão quase total (~165–175°) acima dos ombros/orelhas sem bater os halteres e sem hiperestender a lombar; deltoide anterior e lateral em vermelho carmesim.
