# Projeto Piloto Visual — Biblioteca de Exercícios (Gemini Nano Banana)

- **Ferramenta de geração utilizada:** Gemini Nano Banana (`image-generator` exclusivamente durante o desenvolvimento — **zero integração com IA no código do aplicativo**, conforme Seção 9).
- **Formato adotado (Seção 6 + política leve aprovada):** Para cada exercício concluído, o projeto armazena exclusivamente **1 imagem estática de capa (`frame-01-inicio.jpg`, `800×800`, 33–51 KB)** + **1 animação em loop contínuo (`demo.gif`, `640×640`, ~407–439 KB)** gerada via `sharp` a partir dos keyframes F1 → F2 → F3 → F2. Os keyframes intermediários não permanecem em `public/media/exercises/` após a montagem do GIF para manter o repositório e o app leves (~440–480 KB por exercício).
- **Otimização mobile (Seção 8):** Ativos salvos em `public/media/exercises/<exerciseId>/`.
- **Status no PostgreSQL (`ExerciseMedia`):** Todos os registros foram inseridos via `scripts/register-pilot-visual-media.ts` com `licenseStatus: "ORIGINAL_AI"`, `reviewStatus: "PENDING"` e `isDistributable: false` até revisão e aprovação final do profissional de Educação Física (Seção 7).

---

## 1. Status Geral do Lote Piloto & Limite de Cota (HTTP 429)

Durante a execução controlada do piloto, foram geradas **11 imagens originais** (1 âncora + 10 frames de exercício). Ao disparar os últimos 5 quadros, o serviço Gemini Nano Banana atingiu o limite temporário de cota (`RESOURCE_EXHAUSTED`, HTTP 429 — reset em ~4h57m). Seguindo a política de não insistir em chamadas bloqueadas por cota e nunca improvisar mídias falsas, os 5 quadros restantes ficaram documentados para execução imediata após o reset da cota junto aos ajustes apontados pelo revisor independente.

| Ativo / Exercício | ID Interno | Frames Gerados | Revisão Independente (Seção 7) | Status no Banco |
| :--- | :--- | :---: | :--- | :--- |
| **Personagem-Âncora 3D Original** | `_anchor` | 1 / 1 | `APROVADO PARA REVISÃO HUMANA` | Referência de estúdio |
| **Elevação Lateral com Halteres** | `cmxo57jdi0012jgohknvwm80r` | **3 / 3** | **3/3 `APROVADO PARA REVISÃO HUMANA`** | `PENDING` (`isDistributable: false`) |
| **Rosca Direta com Barra** | `cmxo5u29a0062igohvwjsgzr6` | **3 / 3** | F1 `APROVADO`; F2 e F3 `REQUER AJUSTE` | `PENDING` (`isDistributable: false`) |
| **Puxada Frontal Aberta na Polia** | `cmxo57jbi000mjgoh2rytxiwu` | 1 / 3 | F1 `APROVADO PARA REVISÃO HUMANA` *(F2/F3 aguardam cota)* | `PENDING` (`isDistributable: false`) |
| **Supino Reto com Barra** | `cmxo57ja7000gjgohcv2sp2wc` | 2 / 3 | F1 e F2 `REQUER AJUSTE` *(F3 aguarda cota)* | `PENDING` (`isDistributable: false`) |
| **Agachamento Livre com Barra** | `cmxo5u2ct006uigoh3tlrmsuv` | 1 / 3 | F1 `REQUER AJUSTE` *(F2/F3 aguardam cota)* | `PENDING` (`isDistributable: false`) |

---

## 2. Detalhamento por Exercício (Vídeos Analisados, Prompts, Arquivos e Revisão)

### 0. Personagem-Âncora Original (`_anchor`)
- **Arquivo:** `public/media/exercises/_anchor/character-anchor.jpg` (`30.473 bytes`, 800×800)
- **Parecer do revisor independente:** `APROVADO PARA REVISÃO HUMANA` — figura masculina atlética 3D anatômica em cinza claro fosco, proporções realistas, short de compressão e tênis cinza-escuro sem marcas, fundo branco `#FFFFFF`, iluminação uniforme, zero texto.

### 1. Supino Reto com Barra (`Barbell Bench Press`) — `cmxo57ja7000gjgohcv2sp2wc`
- **Vídeos inspecionados visualmente no YouTube:**
  - EN: `https://www.youtube.com/watch?v=4Y2ZdHCOXok` (Jeremy Ethier)
  - PT-BR: `https://www.youtube.com/watch?v=fG_03xSzT2s` (Laércio Refundini)
- **Ativos finais armazenados (política leve):**
  - `public/media/exercises/cmxo57ja7000gjgohcv2sp2wc/frame-01-inicio.jpg` (`50.174 bytes`) — capa estática inicial; F2 (`pilot_bench_f2_intermediario_1797383662385.jpg`) preservado apenas como fonte externa até gerar F3 e o `demo.gif` pós-reset de cota.
- **Prompt utilizado (F1 / F2):**
  - *F1:* `3/4 side-front anatomical 3D render matching canonical matte gray figure; flat horizontal bench + integrated barbell rack + straight matte barbell with blank plates; supine posture with retracted scapulae, natural lumbar arch, flat feet on floor; closed pronated grip slightly wider than shoulders, neutral wrists stacked over vertical forearms above shoulder line; only pectoralis major highlighted in crimson red; seamless #FFFFFF background, zero text/logos.`
  - *F2:* `Continuity edit from bench frame 1: exact same camera, bench, rack, barbell and character; barbell lowered halfway toward mid/lower sternum along slight J-curve; elbows tucked ~45-60 deg to torso (never 90 deg flared), forearms vertical directly under neutral wrists; pectoralis major highlighted in crimson red.`
- **Parecer do Revisor Independente:** `REQUER AJUSTE NO PRÓXIMO LOTE` (F1 e F2)
  - F1: Pegada mais estreita que o ideal (na largura exata dos ombros) e assimetria nos ganchos (J-hooks) entre as torres do suporte.
  - F2: Perda do J-hook inferior na torre esquerda e inclinação medial dos antebraços devido à pegada estreita.
  - **Ação planejada pós-reset de cota:** Regerar F1/F2/F3 com pegada explicitamente ~1,35x largura dos ombros, ambos os suportes J-hooks idênticos nas duas colunas do rack e antebraços estritamente verticais.

### 2. Agachamento Livre com Barra (`barbell full squat`) — `cmxo5u2ct006uigoh3tlrmsuv`
- **Vídeos inspecionados visualmente no YouTube:**
  - EN: `https://www.youtube.com/watch?v=bEv6CCg2BC8` (Jeff Nippard)
  - PT-BR: `https://www.youtube.com/watch?v=4L5nBs8Eq7g` (Laércio Refundini)
- **Arquivo gerado:**
  - `public/media/exercises/cmxo5u2ct006uigoh3tlrmsuv/frame-01-inicio.jpg` (`41.557 bytes`)
  - *(F2 Intermediário e F3 Final pendentes reset da cota Nano Banana)*
- **Prompt utilizado (F1):**
  - `3/4 front-side full-body studio render matching canonical matte gray figure; standing upright feet shoulder-width apart toes ~20 deg out, heels flat; high-bar Olympic barbell with blank matte dark-gray plates across upper trapezius, closed pronated grip just outside shoulders, elbows down/slightly back; quadriceps & glutes highlighted in crimson red; seamless #FFFFFF background, zero text/logos.`
- **Parecer do Revisor Independente:** `REQUER AJUSTE NO PRÓXIMO LOTE` (F1)
  - O short ficou semitransparente no quadril, as canelas/tendões exibiram textura anatômica escura quebrando o padrão cinza fosco, e os pés permaneceram na base assimétrica de repouso em vez de base simétrica paralela na largura dos ombros.
  - **Ação planejada pós-reset de cota:** Regerar F1/F2/F3 exigindo short opaco sólido em cinza carvão, pernas inferiores/panturrilhas em cinza fosco neutro sólido sem tendões expostos, e base simétrica na largura dos ombros com pontas dos pés abertas a ~20°.

### 3. Puxada Frontal Aberta na Polia (`Wide-Grip Lat Pulldown`) — `cmxo57jbi000mjgoh2rytxiwu`
- **Vídeos inspecionados visualmente no YouTube:**
  - EN: `https://www.youtube.com/watch?v=CAwf7n6Luuc` (ScottHermanFitness)
  - PT-BR: `https://www.youtube.com/watch?v=Hu3TbPgEGDo` (Laércio Refundini - Aulas)
- **Arquivo gerado:**
  - `public/media/exercises/cmxo57jbi000mjgoh2rytxiwu/frame-01-inicio.jpg` (`51.727 bytes`)
  - *(F2 Intermediário e F3 Final pendentes reset da cota Nano Banana)*
- **Prompt utilizado (F1):**
  - `3/4 rear-side studio render matching canonical matte gray figure seated at commercial neutral dark-gray lat pulldown machine (vertical cable tower, weight stack, thigh restraint roller pads, wide angled lat bar); thighs locked under pads, feet flat, ~15 deg backward lean, arms fully extended overhead in wide pronated grip (~1.5x shoulder width); bilateral latissimus dorsi highlighted in crimson red; seamless #FFFFFF background.`
- **Parecer do Revisor Independente:** `APROVADO PARA REVISÃO HUMANA` (F1)
  - Máquina extremamente fiel (bateria de pesos, pino, cabo contínuo pelas duas roldanas superiores até o mosquetão, barra angulada, apoio de coxas funcional, zero marcas), pegada pronada aberta correta, postura estável e destaque exclusivo e preciso no latíssimo do dorso.

### 4. Rosca Direta com Barra (`barbell curl`) — `cmxo5u29a0062igohvwjsgzr6`
- **Vídeos inspecionados visualmente no YouTube:**
  - EN: `https://www.youtube.com/watch?v=LY1V6UbRHFM` (ScottHermanFitness)
  - PT-BR: `https://www.youtube.com/watch?v=Q8TqfD8E7BU` (Leandro Twin)
- **Ativos finais armazenados em `public/media/exercises/` (política leve: 1 imagem + 1 GIF):**
  - `public/media/exercises/cmxo5u29a0062igohvwjsgzr6/frame-01-inicio.jpg` (`39.365 bytes`) — capa estática
  - `public/media/exercises/cmxo5u29a0062igohvwjsgzr6/demo.gif` (`439.241 bytes`) — prévia animada (quadros fonte F2/F3 removidos de `public/` e mantidos apenas no diretório de origem)
- **Prompts utilizados:**
  - *F1:* `3/4 front-side full-body studio render matching canonical matte gray figure; standing upright feet shoulder-width apart; arms straight down holding straight barbell in front of thighs with shoulder-width supinated grip, neutral wrists, upper arms pinned at sides; only biceps brachii highlighted in crimson red; seamless #FFFFFF background.`
  - *F2:* `Continuity edit from curl frame 1: identical framing, character, shorts, sneakers and barbell; elbows flexed to 90 deg with forearms horizontal holding barbell in front of abdomen; humeri locked vertically against torso sides, upright spine, biceps brachii highlighted in crimson red.`
  - *F3:* `Continuity edit from curl frame 1: identical framing, character and barbell; elbows fully flexed bringing barbell cleanly up to upper-chest / front deltoid height in supinated neutral-wrist grip; upright torso unchanged, biceps brachii contracted in crimson red.`
- **Parecer do Revisor Independente:**
  - F1: `APROVADO PARA REVISÃO HUMANA` — anatomia, pegada supinada e perspectiva 3/4 impecáveis.
  - F2: `REQUER AJUSTE NO PRÓXIMO LOTE` — polegar direito estendido fora da barra e perda da leve inclinação 3/4 de perspectiva da barra presente no F1.
  - F3: `REQUER AJUSTE NO PRÓXIMO LOTE` — barra inclinou levemente para cima no lado direito invertendo a linha de perspectiva dos ombros do F1.

### 5. Elevação Lateral com Halteres (`Dumbbell Lateral Raise`) — `cmxo57jdi0012jgohknvwm80r`
- **Vídeos inspecionados visualmente no YouTube:**
  - EN: `https://www.youtube.com/watch?v=3VcKaXpzqRo` (ScottHermanFitness)
  - PT-BR: `https://www.youtube.com/watch?v=ORparUDksUk` (Guilherme Stellbrink / FisioPrev)
- **Ativos finais armazenados em `public/media/exercises/` (política leve: 1 imagem + 1 GIF):**
  - `public/media/exercises/cmxo57jdi0012jgohknvwm80r/frame-01-inicio.jpg` (`33.464 bytes`) — capa estática
  - `public/media/exercises/cmxo57jdi0012jgohknvwm80r/demo.gif` (`407.520 bytes`) — animação final em loop (total de apenas **441 KB** para o exercício completo; quadros fonte F2/F3 mantidos fora de `public/`)
- **Prompts utilizados:**
  - *F1:* `Front-3/4 full-body studio render matching canonical matte gray figure; standing upright feet shoulder-width apart, shoulders depressed; arms hanging at outer thighs with slight ~15 deg elbow bend holding unbranded matte hex dumbbells in neutral grip; only lateral deltoid caps highlighted in crimson red; seamless #FFFFFF background.`
  - *F2:* `Continuity edit from lateral raise frame 1: identical character, framing, shorts, sneakers and dumbbells; arms abducted ~45 deg in slight scapular plane (~20 deg forward), maintaining fixed ~15 deg elbow bend, neutral wrists, depressed shoulders (no trap shrugging); crimson lateral deltoids.`
  - *F3:* `Continuity edit from lateral raise frame 1: identical character, zoom, lighting and hex dumbbells; both arms raised symmetrically to horizontal shoulder height (90 deg abduction T-silhouette in slight scapular plane) inside frame margins, ~15 deg elbow bend, palms downward, shoulders depressed (no shrugging); crimson lateral deltoids.`
- **Parecer do Revisor Independente:** **3/3 `APROVADO PARA REVISÃO HUMANA`**
  - Continuidade exemplar entre os 3 quadros, abdução no plano escapular correta até a horizontal de 90° sem elevação de trapézio, mãos e halteres neutros idênticos sem deformações. **Pronto para validação final do profissional de Educação Física.**

---

## 3. Animações em GIF em Loop Contínuo (`scripts/build-pilot-gifs.ts`)

Geradas localmente via `sharp` (`cgif` + `imagequant`, sem geração de vídeo com IA / sem interpolação por pixel ou distorção de membros) encadeando os keyframes na sequência natural de execução (`F1 -> F2 -> F3 -> F2`, `loop: 0`, delays `650ms / 360ms / 750ms / 460ms`):

1. **Elevação Lateral com Halteres (`cmxo57jdi0012jgohknvwm80r`)**:
   - Arquivo: `public/media/exercises/cmxo57jdi0012jgohknvwm80r/demo.gif` (`407.520 bytes`, `640×640`, 4 quadros em loop contínuo)
   - Baseado integralmente nos 3 keyframes `APROVADO PARA REVISÃO HUMANA`.
2. **Rosca Direta com Barra (`cmxo5u29a0062igohvwjsgzr6`)**:
   - Arquivo: `public/media/exercises/cmxo5u29a0062igohvwjsgzr6/demo.gif` (`439.241 bytes`, `640×640`, 4 quadros em loop contínuo)
   - Prévia técnica; será regenerada após o ajuste de F2 e F3 quando a cota do Nano Banana restabelecer.

> **Observação técnica:** Caso deseje transição mais fluida que 3 posições-chave no futuro, é possível gerar quadros intermediários adicionais (ex.: 25% e 75% do arco) ou renderizar vídeo dedicado (ex.: Veo) usando F1/F2/F3 como referência visual sem perda do padrão anatômico. Ambos os GIFs permanecem registrados como `PENDING` e `isDistributable: false`.
