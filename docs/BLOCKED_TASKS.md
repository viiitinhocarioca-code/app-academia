# BLOCKED TASKS — Fila de Tarefas Bloqueadas e Retomada (ApexFit)

> Atualizado ao concluir a **Fase 2 Integral** (`44/44` testes em 9 suítes, `next build` 64/64).

Nenhuma funcionalidade obrigatória de código da Fase 2 está bloqueada. Os itens abaixo dependem exclusivamente de recursos externos, cota de geração de imagem por IA ou testes em dispositivos físicos reais:

| ID | Módulo / Tarefa | Motivo do Bloqueio | Agente / Dependência | Como Retomar |
| :--- | :--- | :--- | :--- | :--- |
| `BLK-01` | Complementação visual 3D dos exercícios (`Lote 03+`, `1.327` pendentes) | Cota temporariamente limitada no Gemini Nano Banana (`12/1.339` exercícios aprovados e `1.324` externos não autorizados bloqueados) | Gemini Nano Banana | Retomar fila a partir de `lote03` em `docs/EXERCISE_MEDIA_QUEUE.json` e `scripts/visual-pipeline/batches.ts` quando a cota for renovada. |
| `BLK-02` | Arte 3D definitiva do mascote animado da corrida (`RunningMascotCanvas`) | Depende de cota do Gemini Nano Banana; versão vetorial/canvas com 5 estados já opera normalmente no app | Gemini Nano Banana | Substituir camada visual após aprovação de sprites/frames 3D sem alterar `src/modules/running/*`. |
| `BLK-03` | Web Push real com aplicativo fechado (Android/iOS) | Requer configuração de `NEXT_PUBLIC_VAPID_PUBLIC_KEY` no ambiente de servidor e, no iOS (>= 16.4), PWA instalada na Tela de Início | Infra / Dispositivo físico | Configurar par de chaves VAPID no `.env` de produção e validar inscrição/entrega em Android Chrome e iOS Safari. |
| `BLK-04` | GPS contínuo e Audio Cues Bluetooth com tela bloqueada | Limitação nativa de browsers/PWA no iOS e Doze Mode no Android (documentada em `docs/GPS_POC_REPORT.md`) | Capacitor / Dispositivo físico | Encapsular frontend com `@capacitor-community/background-geolocation` alimentando `ingestGpsSample()` e validar em campo. |
| `BLK-05` | Validação final de produção e push/deploy remoto | Requer autorização explícita do proprietário (`SESSION_SECRET`, `AUTH_SECRET`, `RESEND_API_KEY`, domínio HTTPS) | Proprietário / DevOps | Autorizar commit/push e configurar `.env` de produção seguindo `docs/DEPLOY_PRODUCAO.md`. |


---

## Itens Bloqueados / Diferidos — Atualização Fase 3 (2026-12-19)

| Item | Motivo | Impacto | Desbloqueio |
| --- | --- | --- | --- |
| Geração em lote de imagens/GIFs 3D de exercícios (`1328` pendentes) | Cota do Gemini Nano Banana | Nenhum bloqueio no app (estados alternativos e pipeline contínuo operacionais) | Executar `scripts/visual-pipeline/daily-queue.ts --batch-size=10` quando a cota renovar |
| Ilustrações opcionais de alimentos (`docs/NUTRITION_MEDIA_QUEUE.md`) | Prioridade atrás da biblioteca de exercícios + cota | Nenhum (biblioteca TACO usa ícones/badges limpos) | Após avanço da biblioteca de exercícios |
| Múltiplas anamneses nutricionais simultâneas (`@@unique([nutritionistId, studentId])`) | Melhoria estrutural futura (hoje app-layer isola por `nutritionistId` com `403`) | Apenas se um paciente tiver 2+ nutricionistas simultâneos | Migration aditiva em próxima fase |


### Atualização de Cota Nano Banana — 2026-12-19
- **Status atual:** `HTTP 429 RESOURCE_EXHAUSTED` — reset informado pelo provedor em **~44h45m** após ~6 gerações nessa janela.
- **Itens retidos:** `Crucifixo na Polia Cruzada` e `Mesa Flexora` (ambos com tentativa 1 rejeitada por defeitos mecânicos; não publicados).
- **Recomendação:** Retomar em lotes de **4–5 imagens de referência** por janela (ou avaliar uso do script pago `scripts/visual-pipeline/generate-batch-gemini.ts --confirm-paid` somente mediante autorização explícita).


## Atualização Fase 4 (Bloqueios e Dependências Externas)
- **Cobrança real (Produção):** **BLOQUEADO POR AUTORIZAÇÃO/CONFIGURAÇÃO** — exige conta Asaas produção, `ASAAS_API_KEY`, `ASAAS_WEBHOOK_TOKEN`, URL HTTPS pública e autorização explícita do usuário para `BILLING_LIVE_ENABLED=true`.
- **Emissão de NF-e:** **FORA DO ESCOPO / INTEGRAÇÃO FUTURA** — comprovantes exibem aviso explícito; nenhuma NF-e fictícia é gerada.
- **Biblioteca Visual 3D (Lote 03+):** 15 imagens aprovadas / 13 animações / 1.328 exercícios pendentes; cota interna Nano Banana atingiu `HTTP 429 RESOURCE_EXHAUSTED` (~6 chamadas por janela).
- **Verificação DNS de domínio próprio (M-02) & Redis Rate Limit (L-07):** **PENDENTE PRÉ-PRODUÇÃO** (documentado em `docs/SECURITY_AUDIT.md`).


## Fase 4.1 · Dependências e revisão

| Item | Estado | Retomada |
| --- | --- | --- |
| Classificação e substituições | Bloqueado | Revisão biomecânica, referências e identificação do revisor habilitado antes de marcar VALIDATED. Sem isso os exercícios continuam visíveis, sem autorização automática. |
| Biblioteca oficial | Bloqueado | Aguardar conteúdo, fontes e revisão habilitada. Ordem sugerida para a fila editorial em PROGRAM_QUEUE.md. |
| Uso clínico em produção | Bloqueado | Avaliação jurídica de finalidade, base de tratamento, revogação, retenção e acesso por clínica. |
| Fila visual | Bloqueado | Primeiro item em EXERCISE_MEDIA_PROGRESS.md, Windmill com Kettlebell. A referência de vídeo ainda requer análise visual e registro técnico. Preservar os quatro exemplos em inbox-chatgpt/_referencias. |
| Mídia legada | Em revisão | Inventariar URLs públicas anteriores e estudar migração sem romper referências. Verificar persistência de data/private-exercises. |
| Dispositivos | Em testes | Homologar toque, áudio, retomada, cronômetros e uso offline em Android e iOS. Conferir mídia em diferentes redes. |
| Importações | Em desenvolvimento | Homologar planilhas e documentos de fornecedores. PDF é restrito a texto literal tabular. Validar prazos de retenção e remoção de conteúdo sensível. |
| Integração operacional | Em revisão | Conferir execução contínua dos agendamentos, notificações com aplicativo fechado e compatibilidade dos novos limites com assinaturas legadas. |

A tarefa de gravar rascunhos de fichas, avaliações e refeições passou a ter implementação e testes. A mensagem antiga de erro 501 desses destinos foi removida.
