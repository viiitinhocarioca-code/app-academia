# Progresso Real do Projeto — ApexFit

> Atualizado durante a auditoria inicial obrigatória da etapa **Continuidade Gemini 4 Carbon**.

## 1. Inventário Real Auditado (Base Anterior)

| Área / Funcionalidade | Status Atual | Evidência Verificada |
| :--- | :---: | :--- |
| **Autenticação, Multitenancy, LGPD & AuditLog** | Concluído | `tests/fase02.test.mts` (9/9 testes) |
| **Biblioteca (1.339 exercícios) + Portal do Personal** | Concluído | `tests/fase03_fase04.test.mts` (9/9 testes) |
| **Animações 3D (12 exercícios ativos no app)** | Concluído | 5 Piloto + 5 Lote 02 + 2 equivalentes base (`unauthorizedDistributable = 0`) |
| **Motor de Execução, Cronômetro & Offline** | Concluído | `tests/fase06_execution_engine.test.mts` (8/8 testes) |
| **Fluxo Ponta a Ponta (Fases 05/07/08) & `/admin`** | Concluído | `tests/fase08_e2e_audit.test.mts` (1/1 fluxo completo 1->13) |
| **PWA (`manifest`, ícones PNG, `sw.js` v2) & Caddy/Backup** | Concluído | `npm run build` (41 rotas) + `backup-db.ps1` validado (`514.341 B`) |

## 2. Estado dos Novos Módulos (Etapa A + Etapa B)

| Ordem | Módulo / Entrega | Status | Observações Técnicas |
| :---: | :--- | :---: | :--- |
| 1 | Auditoria inicial, `ROADMAP.md` e `PROGRESS.md` | Concluído | Base completa inventariada |
| 2 | Fundação aditiva Prisma + `lastAccessAt` + `timezone.ts` | Concluído | Migration aditiva `20261218163500_add_carbon_modules` aplicada |
| 3 | Minha Rotina (`src/modules/routine`, `/app/rotina`) | Concluído | Unificação com sessões reais sem duplicidade + placeholders nutrição/sono |
| 4 | Hidratação (`src/modules/hydration`, `/app/hidratacao`, `HydrationGlassOrb`) | Concluído | Regra desacoplada + sync offline idempotente + histórico por fuso |
| 5 | Corrida (`src/modules/running`, `/app/corrida`, prescrição personal) | Concluído | Cronômetro persistido + registro manual + prescrição trainer (zero GPS/FC simulados) |
| 6 | CRM de Retenção (`/personal/retencao`) | Concluído | Regras objetivas configuráveis + follow-ups + isolamento multitenancy (zero IA preditiva) |
| 7 | Central de Notificações (`/app/notificacoes`) | Concluído | Gatilhos reais, `dedupeKey`, silêncio, preferências, `sw.js` v3 + status honesto Web Push |
| 8 | Central de Permissões (`/app/permissoes`) e Navegação | Concluído | Inspeção real via Browser APIs + nav unificada (`StudentShell` 5 abas, `TrainerShell` + Retenção) |
| 9 | Suíte completa de testes, build e regressão | Concluído | `typecheck` (0 erros), `eslint` (0 erros), `npm.cmd test` (32/32 em 5 suítes), `npm.cmd run build` (55 páginas/rotas) |

## 3. Limitações e Pendências Conhecidas Registradas

- Lotes 03 e 04 de imagens 3D aguardam disponibilidade de cota do gerador de imagens (`Lote 03` já com YouTube e prompts prontos em `scripts/visual-pipeline/batches.ts`).
- Web Push com app totalmente fechado depende de chave VAPID + permissões do navegador (suporte variável no iOS Safari — exige instalação PWA na Tela de Início em iOS >= 16.4), sendo explicitamente validado e comunicado na Central de Permissões/Notificações.
- Histórico de migrations Prisma: a migration histórica `20261215011000_fase05_06_07` possui prefixo cronológico anterior a `20261215032923_init` (ambas já aplicadas em produção), impedindo `prisma migrate dev` com shadow DB; novas migrations aditivas (ex.: `20261218163500_add_carbon_modules`) são geradas via `prisma migrate diff --from-config-datasource --to-schema` e aplicadas com `prisma migrate deploy`, preservando 100% da integridade sem resets.
