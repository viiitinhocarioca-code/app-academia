# Atividades (entrega 2) — Plano de implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: superpowers:executing-plans (escolhido pelo usuário: execução direta nesta sessão). Passos com caixas (`- [ ]`).

**Objetivo:** Polar AccessLink (conectar, aviso automático, buscar, desconectar), nutricionista vendo atividades do paciente e "Dados do relógio" no relatório da corrida.

**Arquitetura:** Novo `src/modules/activities/polar.ts` (cliente HTTP da Polar + importação via `.FIT` com `parseActivityFile` e reserva pelo resumo JSON), gravando com `saveActivity`. Conexão em `IntegrationConnection` (provider `POLAR`). Visão profissional generalizada em `professional.ts` para personal e nutricionista. Card `LinkedWatchDataCard` passa a aceitar `runningSessionId`.

**Stack:** Next 16, Prisma 7, zod 4, `tsx --test`. Sem dependências novas.

**Design:** `docs/superpowers/specs/2026-12-24-atividades-entrega2-design.md`

## Restrições globais

- Migrações só aditivas (`migrate diff` → remover `RenameIndex` alheios → `migrate deploy` → `generate`); nunca `migrate dev/reset` nem `prisma format`. Reiniciar o servidor de desenvolvimento após `generate`.
- URLs oficiais: autorização `https://flow.polar.com/oauth2/authorization`; token `https://polarremote.com/v2/oauth2/token`; API `https://www.polaraccesslink.com/v3/...`. Escopo `accesslink.read_all`.
- Token da Polar não expira e não tem refresh; guardar criptografado (`encryptSecret`); apagar ao desconectar.
- `member-id` enviado à Polar = id interno do aluno (`studentId`), nunca e-mail ou nome.
- Webhook: cabeçalhos `Polar-Webhook-Event` e `Polar-Webhook-Signature`; HMAC-SHA256 hex do corpo bruto com `POLAR_WEBHOOK_SECRET`; comparação em tempo constante; PING → 200.
- Variáveis: `POLAR_CLIENT_ID`, `POLAR_CLIENT_SECRET`, `POLAR_WEBHOOK_SECRET`, `APP_BASE_URL`. Flag `POLAR` desligada por padrão; efetiva só com `POLAR_CLIENT_ID` e `POLAR_CLIENT_SECRET`.
- Sem estimativa de calorias.
- Nutricionista: nunca recebe `routeJson` nem `notes`.
- Testes sem rede: `globalThis.fetch` simulado; dados sintéticos `teste-atividades2-*@teste.local`.
- Textos em pt-BR. Commits só com autorização do usuário.

## Pontos de atenção na revisão

1. **Aviso da Polar para usuário desconhecido** (conexão apagada ou desconectada): responder 200 sem importar nada (a Polar desativa o webhook após 7 dias de falhas). Teste na Tarefa 2.
2. **Corpo do aviso alterado** (assinatura de outro corpo): 401 e nada importado. Teste na Tarefa 2.
3. **Polar fora do ar ou 401 no download** durante "Buscar do relógio": estado `ERROR` com mensagem, sem derrubar as outras fontes. Teste na Tarefa 2.
4. **Usuário sem consentimentos da Polar (403 no registro)**: conexão não fica `CONNECTED`; mensagem "Aceite os termos de compartilhamento em account.polar.com e tente de novo." Teste na Tarefa 2.
5. **Nutricionista de outro paciente ou vínculo arquivado**: 403. Teste na Tarefa 4.

---

### Tarefa 1: Provedor POLAR (enum, flag, catálogo)

**Arquivos:** modificar `prisma/schema.prisma` (enum `HealthIntegrationProvider` + `POLAR`), criar `prisma/migrations/20261224120000_polar_provider/migration.sql`, modificar `src/modules/saude/flags.ts`, `src/modules/saude/devices.ts` (`PROVIDERS`), `src/modules/body-evolution/contracts.ts` (união de provedores + `"POLAR"`); teste `tests/atividades_entrega2.test.mts` (novo, incluir no script `test` do `package.json`).

**Interfaces — produz:** flag `POLAR: { label: "Polar", defaultOn: false, requires: "POLAR_CLIENT_ID e POLAR_CLIENT_SECRET" }`; `infrastructureReady("POLAR")` = `POLAR_CLIENT_ID && POLAR_CLIENT_SECRET`; `PROVIDERS.POLAR = { label: "Polar", kind: "OAUTH", flag: "POLAR", note: "Treinos dos relógios Polar pelo Polar Flow (API oficial AccessLink)." }`.

- [ ] Teste: sem variáveis, `infrastructureReady("POLAR") === false`; com as duas, `true`; `PROVIDERS.POLAR.flag === "POLAR"`.
- [ ] Rodar e ver falhar.
- [ ] Implementar e gerar a migração (só `ALTER TYPE "HealthIntegrationProvider" ADD VALUE 'POLAR';`).
- [ ] Rodar e ver passar + `npx tsc --noEmit -p .`.

---

### Tarefa 2: Cliente Polar e importação

**Arquivos:** criar `src/modules/activities/polar.ts`; modificar `src/modules/activities/service.ts` (`fetchFromDevices` chama `polarSync` quando houver conexão POLAR e inclui `POLAR` na consulta de conexões); teste `tests/atividades_entrega2.test.mts`.

**Interfaces — produz (em `polar.ts`):**
- `polarAuthorizeUrl(studentId: string, redirectUri: string): Promise<string>` — 503 `POLAR_UNAVAILABLE` se a flag não estiver efetiva; usa `signOAuthState` de `saude/devices`.
- `polarExchange(studentId: string, code: string, redirectUri: string): Promise<void>` — token (Basic), registro `POST /v3/users` com `{"member-id": studentId}` (200/409 = ok; 403 → `HttpError(409, "POLAR_CONSENT_REQUIRED", "Aceite os termos de compartilhamento em account.polar.com e tente de novo.")`), grava `IntegrationConnection` `CONNECTED` com `externalUserId = String(x_user_id)` e token criptografado.
- `parsePolarSummary(e: PolarExercise): ParsedActivity` — reserva: `start_time` local + `start_time_utc_offset` (minutos) → UTC; `duration` ISO 8601 (`PT1H2M3S`) → segundos; `distance` m; `calories`; `heart_rate.average/maximum`; modalidade por `mapExternalType("POLAR", detailed_sport_info ?? sport)`; `externalId = "polar:<id>"`.
- `polarImportExercise(studentId: string, accessToken: string, exerciseId: string)` — baixa `/v3/exercises/{id}/fit` (Accept `*/*`); se 200 → `parseActivityFile` e força `externalId = "polar:<id>"`; senão `GET /v3/exercises/{id}` → `parsePolarSummary`; grava com `saveActivity(..., { ...parsed, source: "POLAR" })`.
- `polarSync(studentId: string): Promise<{ created: number; updated: number }>` — lista `GET /v3/exercises`, importa cada um; registra `IntegrationSyncLog`; erro → conexão `SYNC_ERROR` e relança.
- `verifyPolarSignature(rawBody: string, signature: string | null): boolean`.
- `handlePolarWebhook(rawBody: string, headers: { event: string | null; signature: string | null }): Promise<{ status: number; imported?: boolean }>` — PING → 200; assinatura inválida → 401; EXERCISE → acha conexão POLAR `CONNECTED` por `externalUserId = String(user_id)`; sem conexão → 200 sem importar; com conexão → `polarImportExercise(studentId, token, entity_id)`.
- `polarDisconnect(studentId: string)` — `DELETE /v3/users/{externalUserId}` (Bearer; ignora 404/204) e depois `disconnectProvider(studentId, "POLAR")`.
- `mapExternalType` ganha entradas Polar: `cycling`/`road_biking` → `BIKE_ROAD`, `indoor_cycling` → `BIKE_INDOOR`, `mountain_biking` → `BIKE_MTB`, `swimming`/`pool_swimming` → `SWIM_POOL`, `open_water_swimming` → `SWIM_OPEN`, `walking` → `WALK`, `hiking` → `HIKE`, `running`/`treadmill_running` → `RUN`, `strength_training` → `STRENGTH`, `crossfit`/`circuit_training` → `FUNCTIONAL`, `yoga` → `YOGA`, `pilates` → `PILATES`, `rowing` → `ROWING`, `soccer` → `SOCCER`.

- [ ] Testes (`describe("Polar")`, fetch simulado por URL):
  - `parsePolarSummary({ id: "AB1", start_time: "2026-12-20T07:00:00", start_time_utc_offset: -180, duration: "PT1H30M", distance: 42000, calories: 900, heart_rate: { average: 150, maximum: 178 }, sport: "CYCLING", detailed_sport_info: "ROAD_BIKING" })` → `startedAt` `2026-12-20T10:00:00.000Z`, `durationSeconds 5400`, `distanceM 42000`, `modality "BIKE_ROAD"`, `externalId "polar:AB1"`, `caloriesSource "DEVICE"`.
  - `polarExchange` com token `{access_token:"tk", x_user_id: 475}` e registro 409 → conexão `CONNECTED`, `externalUserId "475"`, token decifra para `"tk"`; corpo do registro contém o `studentId` e não contém `@`.
  - Registro 403 → rejeita com `POLAR_CONSENT_REQUIRED`; nenhuma conexão `CONNECTED`.
  - Webhook EXERCISE assinado com `POLAR_WEBHOOK_SECRET` (FIT 404, resumo 200) → `{status:200, imported:true}` e atividade `source POLAR`; repetir o mesmo aviso → continua 1 linha.
  - Corpo alterado com assinatura antiga → 401; PING sem assinatura válida → 200; `user_id` sem conexão → 200 sem importar.
  - FIT disponível (gerado com `Encoder` do SDK) → atividade com `durationSeconds` do FIT e `externalId "polar:<id>"`.
  - `fetchFromDevices` com Polar conectada e lista de 1 treino → fonte `POLAR` `SYNCED`, `imported 1`; Polar respondendo 503 → `POLAR` `ERROR` e as demais fontes presentes.
  - `polarDisconnect` → chama `DELETE /v3/users/475` e a conexão fica sem token (`accessTokenEncrypted null`).
- [ ] Rodar e ver falhar.
- [ ] Implementar.
- [ ] Rodar e ver passar + regressão `tests/atividades.test.mts tests/saude_fase56.test.mts`.

---

### Tarefa 3: Rotas Polar, script do webhook e central de Dispositivos

**Arquivos:** criar `src/app/api/student/atividades/polar/conectar/route.ts`, `.../polar/retorno/route.ts`, `.../polar/desconectar/route.ts` (POST), `src/app/api/integracoes/polar/webhook/route.ts` (POST), `scripts/polar-webhook.ts`; modificar `src/app/app/saude/dispositivos/page.tsx` (botão "Conectar com Polar" quando `POLAR` `NOT_CONNECTED`; "Desconectar" chama a rota nova; avisos `?polar=ok|negado|invalido|consentimento|erro`), `src/modules/saude/devices.ts` (`disconnectProvider` aceita `POLAR`; a central já lista pelo `PROVIDERS`).

**Interfaces — consome:** Tarefa 2. Retorno redireciona para `/app/saude/dispositivos?polar=<estado>`; após conectar roda `polarSync` sem derrubar o retorno. Webhook lê o corpo bruto (`await request.text()`) antes de qualquer parse; limite 120/min por IP (`checkRateLimit`); responde com o `status` de `handlePolarWebhook`. Script: `npx tsx scripts/polar-webhook.ts https://<domínio>/api/integracoes/polar/webhook` → `POST /v3/webhooks` (Basic) com `{"events":["EXERCISE"],"url":...}` e imprime `signature_secret_key` com a instrução de colocar em `POLAR_WEBHOOK_SECRET`.

- [ ] Implementar rotas, script e tela.
- [ ] `npx next typegen && npx tsc --noEmit -p .` e eslint nos arquivos novos: 0 erros.
- [ ] Navegador (aluno1): central de Dispositivos mostra o card Polar com o estado real (sem variáveis = "Integração indisponível"), 320/390/430 px sem rolagem horizontal.

---

### Tarefa 4: Nutricionista vê atividades

**Arquivos:** modificar `src/modules/activities/professional.ts`; criar `src/app/api/nutritionist/patients/[studentId]/atividades/route.ts`; modificar `src/components/trainer/StudentActivitiesSection.tsx` (prop `endpoint` e `title`), `src/app/nutri/pacientes/[studentId]/page.tsx` (seção "Atividades do paciente"), `src/app/app/atividades/[id]/page.tsx` (texto "Ocultar dos profissionais"); teste `tests/atividades_entrega2.test.mts`.

**Interfaces — produz:** `getNutritionistPatientActivities(viewer: { nutritionistId: string; userId: string; ipAddress?: string | null }, studentId: string, opts: { days?: number })` com o mesmo retorno de `getTrainerStudentActivities`, mas `routeJson` e `notes` sempre `null`; usa `assertNutritionistOwnsPatient` + vínculo `ACTIVE`; auditoria `STUDENT_ACTIVITIES_VIEWED`. A lógica de consulta/agrupamento comum fica numa função interna compartilhada.

- [ ] Testes: nutricionista vinculado vê a atividade (com `calories`), `routeJson null` mesmo com `routeSharedWithProfessional true`, `notes null`; oculta não aparece; outro nutricionista → 403; vínculo arquivado → 403.
- [ ] Rodar e ver falhar.
- [ ] Implementar serviço, rota, componente e páginas.
- [ ] Rodar e ver passar + regressão `tests/atividades.test.mts`.

---

### Tarefa 5: Dados do relógio no relatório da corrida

**Arquivos:** modificar `src/components/student/atividades/LinkedWatchDataCard.tsx` (props `{ workoutSessionId?: string; runningSessionId?: string }`), `src/components/running/RunningSessionReportModal.tsx` (card após o bloco de métricas, com `runningSessionId={session.id}`); teste `tests/atividades_entrega2.test.mts`.

- [ ] Teste: corrida do app + atividade `RUN` do relógio no mesmo horário → `getLinkedWatchData(studentId, { runningSessionId })` devolve a atividade com a FC.
- [ ] Rodar (o vínculo já existe; se passar de primeira, registrar no ledger que o teste fixa comportamento existente) e implementar o card.
- [ ] `tsc` + eslint; navegador: abrir o relatório de uma corrida do aluno1 sem vínculo (card não aparece, sem erro).

---

### Tarefa 6: Verificação final e documentação

- [ ] Atualizar o design (estado "Entrega 2 implementada") e `MINHA_SAUDE_EXTERNAL_DEPENDENCIES.md` (linha Polar: "Implementado, aguardando teste externo" + passos: criar cliente em admin.polaraccesslink.com, redirect `https://<domínio>/api/student/atividades/polar/retorno`, variáveis, rodar o script do webhook).
- [ ] `npx tsc --noEmit -p .` 0 · `npx eslint .` 0 · `npx tsx --test tests/atividades_entrega2.test.mts tests/atividades.test.mts tests/saude_fase56.test.mts tests/historico_timeline.test.mts` todos passam · `npx next build` (servidor desligado) OK.
