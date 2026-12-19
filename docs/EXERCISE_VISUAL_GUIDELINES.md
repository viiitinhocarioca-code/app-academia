# Diretrizes Visuais da Biblioteca de Exercícios — ApexFit

Este documento define o padrão visual e biomecânico obrigatório para todas as imagens e animações originais geradas durante o desenvolvimento da biblioteca de exercícios.

> **Regra de produção:** O aplicativo em produção **não** consome IA generativa. Todos os ativos visuais são produzidos offline, revisados, aprovados e armazenados localmente em `public/media/exercises/<exerciseId>/`.

---

## 1. Identidade do Personagem e Cenário

- **Personagem original único:** humano adulto, atlético, ilustração anatômica em 3D realista, proporções corporais consistentes e vestimenta neutra (short/top opaco grafite sem logotipos).
- **Destaque muscular:** músculos principais trabalhados destacados em **vermelho anatômico**; sinergistas discretamente sinalizados apenas quando biomecanicamente correto.
- **Equipamentos:** cores neutras (grafite, aço escovado, estofado preto fosco), sem marcas comerciais, logos ou adereços inventados.
- **Fundo e iluminação:** fundo branco ou cinza-neutro limpo, iluminação uniforme de estúdio sem sombras duras que escondam articulações.
- **Enquadramento:** câmera fixa em ângulo 3/4 ou lateral/posterolateral adequado ao plano de movimento, preservando escala idêntica entre todos os frames.
- **Proibições:** zero textos sobrepostos, zero marcas d'água, zero elementos decorativos, zero cópia de personagens proprietários de outras plataformas.

---

## 2. Processo Obrigatório Antes de Gerar

1. Pesquisar o exercício pelo nome original em inglês (`nameEn`) e em português (`namePt`).
2. Analisar visualmente **pelo menos 1 vídeo confiável** (preferencialmente 2 — YouTube, fabricantes de máquinas, profissionais de educação física).
3. Registrar os links em `docs/EXERCISE_REFERENCES.json`.
4. Documentar antes do prompt:
   - Equipamento real e trajetória mecânica (não inventar alavancas, cabos ou polias).
   - Posição inicial, intermediária e final.
   - Pegada das mãos e apoio dos pés.
   - Segmentos móveis vs. segmentos estáveis.
   - Músculos primários trabalhados.

---

## 3. Continuidade de Frames e Animação

- Gerar frames sequenciais mantendo **exatamente o mesmo personagem, aparelho, câmera, iluminação e escala**:
  - `frame-01-inicio.jpg` (posição inicial)
  - `frame-02-intermediario.jpg` (meio do movimento)
  - `frame-03-final.jpg` (pico de contração / amplitude final)
- Montar animação contínua em loop (`demo.gif` ou WebP/MP4 otimizado), sem áudio, câmera fixa, ida e retorno controlados.
- Priorizar leveza mobile (imagem estática de referência + GIF otimizado).

---

## 4. Checklist de Revisão Biomecânica e Visual

- [ ] O aparelho corresponde fielmente ao equipamento real?
- [ ] Postura da coluna, quadril, joelhos e escápulas está correta?
- [ ] Posição das mãos e dos pés está coerente durante todo o movimento?
- [ ] Amplitude de movimento respeita a execução segura?
- [ ] Os músculos destacados em vermelho correspondem aos motores primários?
- [ ] Há alguma deformação anatômica, membro duplicado ou alteração do aparelho entre frames?
- [ ] O padrão visual (fundo, iluminação, personagem, ausência de texto) foi seguido?
- [ ] Submetido à aprovação final de profissional de educação física antes da liberação aos alunos?
