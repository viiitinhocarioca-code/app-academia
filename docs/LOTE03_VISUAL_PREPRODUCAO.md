# Pré-Produção Visual — Lote 03 (Fechamento dos 15 Exercícios Base)

- **Objetivo:** Concluir a cobertura 3D dos **15 exercícios base** do aplicativo com os 5 exercícios restantes, após o cumprimento integral da **Seção 2 (inspeção visual obrigatória de vídeos reais no YouTube)** e **Seção 3 (compreensão biomecânica)** no Chrome.
- **Compatibilidade dupla:** Este lote já está cadastrado e pronto em `scripts/visual-pipeline/batches.ts` (`--batch=lote03`), podendo ser gerado tanto pelo **Caminho 1** (após reset da cota do Nano Banana no ambiente) quanto pelo **Caminho 2** (`generate-batch-gemini.ts --batch=lote03 --confirm-paid` usando `GEMINI_API_KEY`).

---

## 1. Resumo dos 5 Exercícios e Referências Reais Verificadas

| # | Exercício (PT / EN) | ID Interno | Músculos em Carmesim | Vídeos Analisados no YouTube (Timestamps) | Câmera definida |
| :---: | :--- | :--- | :--- | :--- | :--- |
| 1 | **Supino Inclinado com Halteres** (`Incline Dumbbell Bench Press`) | `cmxo57jay000ijgohd9uxhb5i` | Peitoral maior (feixe clavicular) | EN [IP4oeKh1Sd4](https://www.youtube.com/watch?v=IP4oeKh1Sd4) (`0:16`, `1:00`, `1:15`, `1:32`) · PT [Ky_JXqloq0w](https://www.youtube.com/watch?v=Ky_JXqloq0w) (`1:00`, `3:00`, `4:00`, `7:15`) | 3/4 frontal-lateral |
| 2 | **Crucifixo na Polia Cruzada** (`Cable Crossover Fly`) | `cmxo57jb8000kjgoh2wmkx5r8` | Peitoral maior (fibras esternais/inferiores) | EN [8Um35Es-ROE](https://www.youtube.com/watch?v=8Um35Es-ROE) (`1:00`, `1:55`, `2:45`) · PT [pdMWt71MPlw](https://www.youtube.com/watch?v=pdMWt71MPlw) (`0:15`, `0:35`) | 3/4 frontal-lateral |
| 3 | **Remada Curvada com Barra** (`Bent-Over Barbell Row`) | `cmxo57jbt000ojgohhrn0dnem` | Latíssimo do dorso, romboides, trapézio médio/inferior | EN [FWJR5Ve8bnQ](https://www.youtube.com/watch?v=FWJR5Ve8bnQ) (`0:40`, `1:00`, `1:20`) · PT [VJHBEy2duVc](https://www.youtube.com/watch?v=VJHBEy2duVc) (`0:11`, `0:15`) | 3/4 lateral-posterior |
| 4 | **Mesa Flexora** (`Lying Leg Curl`) | `cmxo57jd3000yjgohwc90l3kv` | Isquiotibiais | EN [vl5nUdE9mWM](https://www.youtube.com/watch?v=vl5nUdE9mWM) (`0:40`, `1:20`, `1:55`) · PT [KIoiwCfcTXM](https://www.youtube.com/watch?v=KIoiwCfcTXM) (`1:15`, `4:10`, `6:20`) | 3/4 lateral-posterior |
| 5 | **Prancha Abdominal Isométrica** (`Forearm Plank`) | `cmxo57je50018jgohzrecw8me` | Reto abdominal e oblíquos | EN [A2b2EmIg0dA](https://www.youtube.com/watch?v=A2b2EmIg0dA) (`0:25`, `0:55`, `1:25`) · PT [Wk5paY5G_Qg](https://www.youtube.com/watch?v=Wk5paY5G_Qg) (`2:00`, `5:10`, `6:40`) | Lateral pura (perfil) |

---

## 2. Especificação Biomecânica Detalhada (F1 → F2 → F3)

1. **Supino Inclinado com Halteres (`supino-inclinado-halteres`)**
   - Banco regulado em **30° a 35°**, escápulas aduzidas e deprimidas contra o encosto, pés plantados no chão com joelhos a ~90°.
   - **F1:** halteres na lateral do peitoral superior/clavícula, cotovelos a ~85° posicionados no plano escapular (~45–55° do tronco, sem abrir em "T"), antebraços rigorosamente verticais.
   - **F2:** empurrada em arco levemente convergente (~125–135°).
   - **F3:** extensão quase total (~170°) acima da linha clavicular sem chocar os halteres.

2. **Crucifixo na Polia Cruzada (`crucifixo-polia-cruzada`)**
   - Duas torres de polia reguladas na **posição alta**, pegadores individuais tipo D (*D-handle*), um passo à frente em **base alternada** (*staggered stance*), tronco inclinado à frente ~20°.
   - **F1:** braços abertos alinhados ao plano alto dos cabos com semiflexão fixa de ~20° nos cotovelos.
   - **F2:** arco semicircular convergente para frente/baixo preservando o ângulo fixo de ~20° nos cotovelos e elevação proporcional das duas pilhas de peso.
   - **F3:** encontro dos pegadores à frente do esterno inferior / linha umbilical mantendo cabos tensionados e pilhas elevadas.

3. **Remada Curvada com Barra (`remada-curvada-barra`)**
   - *Hip hinge* com tronco inclinado a **~40°**, coluna neutra rígida, joelhos semiflexionados a ~25°, pegada pronada pouco além da largura dos ombros.
   - **F1:** braços estendidos (~175°) abaixo dos ombros com barra à frente das canelas e leve protração escapular.
   - **F2:** puxada diagonal em direção ao umbigo com cotovelos próximos ao tronco (~110–120°).
   - **F3:** barra próxima ao abdômen inferior, cotovelos recuados atrás do tronco (~85°) e escápulas fortemente aduzidas sem balanço lombar.

4. **Mesa Flexora (`mesa-flexora`)**
   - Banco em "V" invertido mantendo leve flexão de quadril (~15–20°) e **pelve pressionada contra o estofado** em todas as fases; joelhos posicionados logo além da borda do estofado e **rolo cilíndrico na região distal da panturrilha acima do tendão de Aquiles**.
   - **F1:** pernas quase estendidas (~170°, evitando hiperextensão).
   - **F2:** arco circular ascendente em ~110° com elevação inicial da pilha de pesos na torre lateral.
   - **F3:** contração máxima (~50–60° de flexão de joelho) sem elevar o quadril/glúteos do banco e sem compressão cervical.

5. **Prancha Abdominal Isométrica (`prancha-abdominal-isometrica`)**
   - Execução isométrica sobre colchonete plano neutro: cotovelos em **90° diretamente abaixo dos ombros**, antebraços paralelos, leve protração escapular, **linha reta contínua cabeça–ombro–quadril–joelho–tornozelo (~180°)** com sutil retroversão pélvica e apoio sobre o antepé (~90° nos tornozelos).
   - **F1 → F2 → F3:** montagem alinhada, transição sutil de *bracing* circunferencial/respiração diafragmática sem queda lombar e sustentação estática firme (loop `[750, 500, 750, 500]` ms).

> Os prompts individuais de cada frame (`f1`, `f2`, `f3`) estão versionados e prontos para execução em [batches.ts](file:///C:/Users/vitor/app-academia/scripts/visual-pipeline/batches.ts).
