# Minha Saúde — Dependências externas

Estados: **Implementado e testado** · **Implementado, aguardando teste externo** · **Infraestrutura implementada** · **Bloqueado por dependência externa** · **Aguardando validação clínica ou jurídica**

| Recurso | Estado | O que falta |
| --- | --- | --- |
| Strava | Implementado, aguardando teste externo | Criar app em strava.com/settings/api; definir `STRAVA_CLIENT_ID`, `STRAVA_CLIENT_SECRET`, `APP_BASE_URL`; criar inscrição de webhook (URL pública HTTPS `/api/integracoes/strava/webhook`) e definir `STRAVA_WEBHOOK_VERIFY_TOKEN` e `STRAVA_WEBHOOK_SUBSCRIPTION_ID`; ligar a flag `STRAVA` no admin; revisar os termos de API do Strava (exibição a terceiros e uso em IA estão bloqueados no código) |
| Apple Saúde / Apple Watch | Infraestrutura implementada · Bloqueado por dependência externa | App iOS nativo (ex.: Capacitor + plugin HealthKit) com conta Apple Developer, entitlement HealthKit, textos de permissão no Info.plist, assinatura e teste em iPhone/Watch reais. O app gera dados e envia para `POST /api/integracoes/ponte/ingest` com o código do aluno; definir `HEALTHKIT_BRIDGE_ENABLED=true` e ligar a flag |
| Google Health Connect / Samsung / Galaxy Watch | Infraestrutura implementada · Bloqueado por dependência externa | App Android nativo com permissões granulares do Health Connect, declaração na Play Console (formulário de dados de saúde), leitura incremental por `changes token`; definir `HEALTH_CONNECT_BRIDGE_ENABLED=true` |
| Garmin | Infraestrutura implementada (flag, adaptador de dados) · Bloqueado | Aprovação no Garmin Connect Developer Program; `GARMIN_CONSUMER_KEY/SECRET`; adaptador de API ainda não escrito (depende da documentação liberada após aprovação) |
| Fitbit | Infraestrutura implementada · Bloqueado | Credenciais `FITBIT_CLIENT_ID/SECRET`; adaptador OAuth ainda não escrito |
| Balança corporal Bluetooth / Withings | Implementado e testado (módulo existente de evolução corporal) | — |
| Balança nutricional Bluetooth | Implementado, aguardando teste externo | Balança física no padrão Bluetooth Weight Scale (0x181D) e navegador com Web Bluetooth (Chrome/Edge Android ou desktop). iPhone/Safari não suportam; balanças proprietárias exigem adaptador próprio com documentação do fabricante |
| IA (assistente) | Implementado, aguardando teste externo | `AI_PROVIDER=anthropic`, `ANTHROPIC_API_KEY`, opcional `AI_MODEL` e `AI_DAILY_LIMIT_PER_USER`; ligar a flag `AI_ASSISTANT`; **base legal e aviso de privacidade** para envio de dados de saúde ao provedor (DPA, retenção). OpenAI/Gemini/local: adaptadores não implementados |
| OCR de exames e receitas | Implementado, aguardando teste externo | Mesmo provedor de IA + flag `AI_OCR`; validação com laudos reais anonimizados |
| Modelos 3D | Bloqueado por dependência externa | Arquivos oficiais `public/models/mascote-masculino.glb` e `mascote-feminino.glb` aprovados (frente e costas); depois, adicionar o renderizador (ex.: three.js/model-viewer) e testar desempenho em celulares. Também falta arte oficial 2D de costas |
| Push com app fechado | Infraestrutura existente | `npm run push:keys`, chaves VAPID no servidor, `npm run worker:notify` (ver `docs/MODULO_FORCA.md`) |
| Receita eletrônica válida | Bloqueado | Assinatura digital ICP-Brasil/integração com plataforma de prescrição; o app registra prescrições, não emite receitas |
| Verificação de registro profissional | Implementado (manual) | Conferência manual do CRM/CREF/CRN pelo admin; integração automática com conselhos não existe |
| Textos clínicos (alertas de sintomas, OCR, assistente) | Aguardando validação clínica | Revisão por médico e nutricionista |
| LGPD / regulatório | Aguardando validação jurídica | Relatório de impacto (RIPD), política de retenção formal, termos de consentimento revisados, avaliação regulatória de software em saúde. **O código não declara conformidade** |
| Cobrança por plano (SaaS) | Infraestrutura existente | Feature flags por organização prontas; preços e cobrança real dependem de aprovação comercial (Asaas continua em sandbox) |
| MFA | Não implementado | Preparação: sessões e auditoria existentes; MFA exige decisão de fator (TOTP/WebAuthn) |
