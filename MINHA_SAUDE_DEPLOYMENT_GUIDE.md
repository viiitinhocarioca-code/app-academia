# Minha Saúde — Guia de publicação

> Nada foi publicado. As migrações foram aplicadas **somente** no banco local. Siga os passos abaixo só com autorização.

## 1. Antes de publicar

1. `npm install` (nova dependência: `@anthropic-ai/sdk`).
2. `npx tsc --noEmit -p .`, `npx eslint .`, `npm test`, `npx next build`.
3. Backup do banco de produção (rotina em `docs/ARQUITETURA_E_INFRA.md`).

## 2. Banco

```bash
npx prisma migrate deploy   # aplica, nesta ordem:
# 20261223120000_workout_day_background_asset
# 20261223130000_minha_saude_fase1
# 20261223150000_minha_saude_fase2
# 20261223170000_minha_saude_fase3
# 20261223190000_minha_saude_fases456   (inclui ALTER TYPE ADD VALUE STRAVA/FITBIT)
# 20261223193000_minha_saude_agenda_profissional
npx prisma generate
```

Todas são aditivas (sem DROP). Não usar `migrate reset` nem `migrate dev`.

## 3. Armazenamento

- Criar `data/private-health-docs/` com permissão só do usuário da aplicação e incluir no backup (fora de `public/`, já no `.gitignore`).
- Em Docker, montar como volume persistente.

## 4. Variáveis de ambiente

| Variável | Obrigatória | Uso |
| --- | --- | --- |
| `SESSION_SECRET` | Sim | Assinatura do state OAuth (e demais usos existentes) |
| `APP_BASE_URL` | Para Strava | URL pública usada no retorno do OAuth |
| `STRAVA_CLIENT_ID`, `STRAVA_CLIENT_SECRET` | Opcional | Integração Strava |
| `STRAVA_WEBHOOK_VERIFY_TOKEN`, `STRAVA_WEBHOOK_SUBSCRIPTION_ID` | Opcional | Webhook Strava |
| `HEALTHKIT_BRIDGE_ENABLED`, `HEALTH_CONNECT_BRIDGE_ENABLED` | Opcional | Liberar a ponte quando os apps nativos existirem |
| `AI_PROVIDER=anthropic`, `ANTHROPIC_API_KEY`, `AI_MODEL`, `AI_DAILY_LIMIT_PER_USER` | Opcional | Assistente e OCR (só após base legal definida) |
| `GARMIN_CONSUMER_KEY/SECRET`, `FITBIT_CLIENT_ID/SECRET` | Futuro | Adaptadores ainda não escritos |
| Chaves VAPID + worker | Recomendado | Avisos com o app fechado |

## 5. Pós-publicação

1. No `/admin/saude`: revisar flags (Strava, IA, OCR, 3D e pontes ficam desligadas até a infraestrutura existir).
2. Aprovar registros profissionais só após conferência no conselho.
3. Se usar Strava: criar a inscrição do webhook apontando para `https://<domínio>/api/integracoes/strava/webhook`.
4. Rodar o roteiro de homologação de `MINHA_SAUDE_IMPLEMENTATION_PROGRESS.md` §10 com contas de teste.
5. Rate limit distribuído (Redis) antes de escalar para mais de uma instância.

## 6. Reversão

As migrações são aditivas: para desativar sem perder dados, desligue as flags e oculte as rotas no menu. Não remova tabelas.
