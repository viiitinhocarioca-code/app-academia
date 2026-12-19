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
