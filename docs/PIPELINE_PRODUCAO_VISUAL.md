# Pipeline de Produção Visual — Biblioteca de Exercícios (Caminhos 1 e 2)

> **Restrição permanente (Seção 9):** Toda geração de mídia ocorre **exclusivamente offline durante o desenvolvimento**. Nenhuma API de geração de imagem (`Gemini Image`, `Nano Banana` ou similar) entra em `src/`, nas rotas de API ou no runtime dos treinos. O aplicativo consome apenas os arquivos estáticos revisados e armazenados em `public/media/exercises/<exerciseId>/`.

---

## Política de Arquivos e Revisão

- **Armazenamento leve por exercício:**
  - `public/media/exercises/<exerciseId>/frame-01-inicio.jpg` (`800×800`, JPEG otimizado)
  - `public/media/exercises/<exerciseId>/demo.gif` (`640×640`, GIF89a `F1 → F2 → F3 → F2`, `loop: 0`, delays `650 / 360 / 750 / 460 ms`)
- **Âncora canônica única:** [character-anchor.jpg](file:///C:/Users/vitor/app-academia/public/media/exercises/_anchor/character-anchor.jpg)
- **Quadros brutos de trabalho:** gravados fora de `public/` e fora do Git em `data/visual-batches/<batch>/<slug>/` (ignorado pelo `.gitignore`).
- **Trava obrigatória (Seção 2 e Seção 7):**
  - `scripts/visual-pipeline/batches.ts` bloqueia qualquer lote em que algum exercício tenha menos de **2 URLs reais do YouTube** ou prompt vazio.
  - Todo registro novo entra no PostgreSQL (`ExerciseMedia`) com `licenseStatus: "ORIGINAL_AI"`, `reviewStatus: "PENDING"` e `isDistributable: false` até revisão biomecânica e aprovação humana.

---

## Caminho 1 — Lotes Controlados via Nano Banana do Ambiente (sem custo extra)

1. A pesquisa de vídeos reais no YouTube e os prompts biomecânicos completos já estão prontos para:
   - **`lote02-restante`** (`cadeira-extensora` `F2/F3`, `remada-baixa-triangulo`, `desenvolvimento-halteres`) em [LOTE02_VISUAL_NANO_BANANA.md](file:///C:/Users/vitor/app-academia/docs/LOTE02_VISUAL_NANO_BANANA.md)
   - **`lote03`** (5 exercícios que fecham os 15 base) em [LOTE03_VISUAL_PREPRODUCAO.md](file:///C:/Users/vitor/app-academia/docs/LOTE03_VISUAL_PREPRODUCAO.md)
2. Após o reset da cota do `image-generator` (~5h), gerar os quadros `F1 → F2 → F3`, passar pelo revisor QA independente e empacotar via:

```powershell
npx.cmd tsx scripts/visual-pipeline/package-batch.ts --batch=lote02-restante --source-dir="CAMINHO_DOS_FRAMES" --register-db
```

---

## Caminho 2 — Produção Offline em Escala via Gemini Image API (`GEMINI_API_KEY`)

Permite rodar lotes inteiros sem esperar a janela de 5h do gerador do ambiente, usando a REST API do Google AI Studio (`gemini-2.5-flash-image` ou `gemini-nano-banana-3`) exclusivamente em scripts de desenvolvimento.

### Passo 1: Configurar a chave apenas no `.env` local (nunca commitar)

```env
GEMINI_API_KEY="sua-chave-do-google-ai-studio"
GEMINI_IMAGE_MODEL="gemini-2.5-flash-image"
```

### Passo 2: Validar em modo seco (`--dry-run`, zero chamadas pagas)

```powershell
npx.cmd tsx scripts/visual-pipeline/generate-batch-gemini.ts --batch=lote02-restante --dry-run
npx.cmd tsx scripts/visual-pipeline/generate-batch-gemini.ts --batch=lote03 --dry-run
```

### Passo 3: Gerar os quadros brutos (exige `--confirm-paid`)

- Para gerar apenas os **3 pendentes do Lote 02** (já usando o `F1` aprovado da Cadeira Extensora como referência automática e gerando apenas `f2,f3` dela):

```powershell
npx.cmd tsx scripts/visual-pipeline/generate-batch-gemini.ts --batch=lote02-restante --confirm-paid
```

- Para gerar **apenas um exercício específico** (ex.: só `cadeira-extensora` `f2,f3`):

```powershell
npx.cmd tsx scripts/visual-pipeline/generate-batch-gemini.ts --batch=lote02-restante --exercise=cadeira-extensora --frames=f2,f3 --confirm-paid
```

- Para gerar os **5 exercícios do Lote 03**:

```powershell
npx.cmd tsx scripts/visual-pipeline/generate-batch-gemini.ts --batch=lote03 --confirm-paid
```

### Passo 4: Revisar visualmente os quadros em `data/visual-batches/<batch>/`

Compare `f1.jpg`, `f2.jpg` e `f3.jpg` com os vídeos de referência (aparelho, pegada, postura, amplitude, músculos em carmesim, zero marcas/texto). Se algum quadro precisar de ajuste, regenere só ele com `--exercise=<slug> --frames=f2`.

### Passo 5: Empacotar capa JPG + `demo.gif` e registrar no PostgreSQL (`PENDING`)

```powershell
npx.cmd tsx scripts/visual-pipeline/package-batch.ts --batch=lote02-restante --register-db
npx.cmd tsx scripts/visual-pipeline/package-batch.ts --batch=lote03 --register-db
```

### Passo 6: Revisão e liberação humana no `/admin`

Após aprovação final, libere as mídias pela aba **Revisão de Mídias** do painel `/admin` (ou script administrativo auditado) para definir `reviewStatus = "APPROVED"`, `isDistributable = true` e `isPrimary = true`.
