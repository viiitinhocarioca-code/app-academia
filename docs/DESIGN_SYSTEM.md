# Fase 01 — Design System e Interface (ApexFit)

## 1. Identidade Visual e Tokens (`src/styles/tokens.css`)

| Token CSS | Valor | Papel |
|---|---|---|
| `--bg` | `#090909` | Fundo base da aplicação |
| `--surface` | `#171717` | Containers, navegação inferior e painéis |
| `--card` | `#242424` | Cards elevados e chips interativos |
| `--primary` | `#CDFA48` | Ações principais, seleção e progresso |
| `--text-primary` | `#F5F5F5` | Títulos, métricas e textos principais |
| `--text-secondary` | `#A1A1AA` | Metadados, legendas e rótulos |
| `--border-subtle` | `rgba(255, 255, 255, 0.08)` | Bordas discretas de separação |
| `--radius-sm` a `--radius-xl` | `12px` – `24px` | Botões, inputs, cards e heróis |

- **Tipografia**: `Inter` carregada via `next/font/google`, com `tabular-nums` aplicado em cargas, repetições, volume e cronômetro.
- **Ícones**: `lucide-react` com espessura uniforme.

## 2. Princípios Mobile-First / PWA

- Manifesto em `src/app/manifest.ts` (`display: "standalone"`, `#090909`).
- Alvos de toque mínimos de **44px–48px+** em todos os botões, seletores de série e abas.
- Navegação inferior fixa do aluno em 4 áreas: **Início**, **Treinos**, **Evolução** e **Perfil**.
- `safe-area-inset-top` e `safe-area-inset-bottom` respeitados (`safe-top`, `safe-bottom`).
- Zero rolagem horizontal em telas a partir de `360px`.
- App do aluno focado em ação (iniciar/registrar treino em poucos toques), sem aparência de dashboard administrativo.

## 3. Mapa das 15 Telas Prototipadas

1. **Login** — `/login`
2. **Recuperação de senha** — `/recuperar-senha` *(+ ativação por convite em `/ativar-conta`)*
3. **Tela inicial do aluno** — `/app`
4. **Lista de fichas de treino** — `/app/treinos`
5. **Detalhes da ficha** — `/app/treinos/[id]`
6. **Execução de exercício** — `/app/treinos/[id]/executar`
7. **Cronômetro de descanso** — `/app/treinos/[id]/descanso`
8. **Resumo do treino concluído** — `/app/treinos/[id]/resumo`
9. **Histórico de treinos** — `/app/historico`
10. **Evolução** — `/app/evolucao`
11. **Perfil** — `/app/perfil`
12. **Dashboard do personal trainer** — `/personal`
13. **Gerenciamento de alunos** — `/personal/alunos`
14. **Biblioteca de exercícios** — `/personal/exercicios`
15. **Construtor de fichas de treino** — `/personal/fichas/nova`

## 4. Breakpoints Alvo

- `360px` (Android compacto)
- `390px` (iPhone padrão)
- `430px` (iPhone Pro Max / telas grandes)
- `768px` (Tablet)
- `1280px+` (Desktop: app do aluno focado em coluna máxima de `520px`; painel do personal em grid completo com sidebar)
