# Decisões Arquiteturais — ApexFit

Este registro complementa `docs/ARQUITETURA_E_INFRA.md` com as decisões tomadas durante a Fase 1 Completa.

1. **Stack Monolítica Modular (Next.js 16 + Prisma 7 + PostgreSQL 16 + PWA):**
   - Mantém todo o domínio em `src/modules/<domínio>/` desacoplado das rotas App Router e APIs Route Handlers. Evita microsserviços desnecessários mantendo fronteiras limpas por contrato para futuras apps nativas e smartwatch.

2. **Estratégia de Migrations Seguras (`prisma migrate diff` + `deploy`):**
   - Por causa do prefixo histórico `20261215011000_fase05_06_07` anterior a `20261215032923_init`, novas evoluções de schema utilizam exclusivamente diff aditivo inspecionado e `prisma migrate deploy`, garantindo preservação integral dos dados sem `migrate reset`.

3. **Armazenamento Privado de Fotografias de Evolução Corporal:**
   - Fotografias enviadas pelo aluno **nunca** são gravadas em `public/`. São armazenadas em `data/private-photos/<studentId>/<uuid>.<ext>` (diretório ignorado pelo Git) com validação real de *magic bytes* (`JPEG`, `PNG`, `WEBP`) e servidas somente via `GET /api/assessments/photos/[photoId]` após autenticação da sessão, checagem multitenancy/proprietário (`shareWithTrainer` obrigatório para personal) e assinatura HMAC temporária (15 minutos) com `Cache-Control: private, no-store`.

4. **Imutabilidade e Rastreabilidade de Prescrições e Avaliações:**
   - Fichas publicadas, prescrições de corrida e avaliações físicas mantêm versionamento explícito; alterações em avaliações já publicadas gravam o estado anterior em `revisionHistoryJson` e incrementam `version`.

5. **Independência de IA em Runtime e Ausência de Métricas Simuladas:**
   - Zero chamadas de IA generativa na aplicação em produção.
   - CRM de Retenção utiliza regras determinísticas configuráveis pelo personal.
   - Avaliações físicas e composição corporal diferenciam explicitamente valores medidos (`MEASURED`), estimados (`ESTIMATED`) e informados manualmente (`SELF_REPORTED`), sem diagnósticos clínicos automáticos.
   - Corridas registram `dataSource` real (`MANUAL_LOG`, `APP_TIMER`, `APP_GPS`, `EXTERNAL_DEVICE`) sem inventar coordenadas ou batimentos cardíacos.
