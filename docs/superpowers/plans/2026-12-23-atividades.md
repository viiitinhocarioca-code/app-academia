# Atividades (entrega 1) — Plano de implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development (recomendado) ou superpowers:executing-plans para executar tarefa por tarefa. Passos com caixas (`- [ ]`).

**Objetivo:** Criar o registro de atividades de qualquer modalidade: tabela, aba em Treinos, detalhe, registro manual, importação de arquivo .FIT/.GPX/.TCX, painel do personal, e deduplicação e vínculo com musculação/corrida. Os dados do Strava e da ponte nativa passam a alimentar a mesma tabela.

**Arquitetura:** Tabela nova `ActivitySession` (abordagem A do design). Um módulo `src/modules/activities/` concentra regras puras (modalidades, deduplicação), serviço (CRUD, permissões), leitura de arquivos e a ponte a partir do `HealthDataRecord`. Rotas finas em `/api/student/atividades/*` e `/api/trainer/students/[studentId]/atividades`. Telas reaproveitam o padrão visual da Minha Saúde (`src/components/saude/ui.tsx`).

**Stack:** Next 16 (App Router), React 19, Tailwind 4, Prisma 7 + Postgres, zod 4, lucide-react, `tsx --test`. Dependências novas: `@garmin/fitsdk` (leitura e escrita de FIT, SDK oficial da Garmin) e `fast-xml-parser` (GPX/TCX, MIT).

**Design:** `docs/superpowers/specs/2026-12-23-atividades-design.md`

## Restrições globais

- Migrações **só aditivas**: `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script` → remover as linhas `RenameIndex` alheias → `npx prisma migrate deploy` → `npx prisma generate`. **Nunca** `migrate dev`, `migrate reset` ou `prisma format`.
- Depois de `generate`, reinicie o servidor de desenvolvimento se ele estiver rodando (o cliente Prisma fica em cache).
- Textos de tela, erros e comentários em **português do Brasil**.
- Visual: fundo `#101211`, card `#191D1B`, borda `#2C322E`, destaque `#CDEF7F`, texto `#F3F5F1`, apoio `#A7ADA7`. Toques ≥ 44 px. Sem rolagem horizontal de 320 a 430 px.
- Páginas cliente não importam módulos de servidor (nada que importe `db`), exceto `import type`. Constantes para o cliente ficam em `src/modules/activities/contracts.ts`.
- Dados nunca inventados: calorias só `DEVICE` ou `MANUAL` (sem estimativa na v1).
- Dado com origem Strava: `ownerOnly = true` e nunca aparece para o personal.
- Rota GPS oculta para o personal, a menos que `routeSharedWithProfessional = true`.
- O personal só vê atividades com `TrainerStudent.status === "ACTIVE"`.
- Testes com dados sintéticos: usuário temporário `teste-atividades-*@teste.local`, apagado no `after`.
- **Commits só com autorização do usuário.** Os passos "Commit" abaixo valem quando autorizados; sem autorização, deixe as mudanças sem commit e siga.

## Pontos de atenção na revisão

1. **Arquivo .FIT corrompido, vazio ou que não é FIT** (ex.: PDF renomeado): rejeitar com 400 "Arquivo inválido ou não reconhecido", sem 500. Teste na Tarefa 3.
2. **Atividade importada duas vezes** (mesmo arquivo enviado de novo): retornar a existente, sem criar outra. Teste na Tarefa 3.
3. **Fuso:** pedalada às 23:30 em São Paulo tem `localDate` daquele dia, não do seguinte em UTC. Teste na Tarefa 2.
4. **Valores absurdos no registro manual** (duração 0, 30 horas, FC 400, distância negativa): rejeitar pelo zod com mensagem em pt-BR. Teste na Tarefa 2.
5. **Personal tentando ver atividade de aluno arquivado ou de outro personal:** 403 `FORBIDDEN_TENANT_RESOURCE`, com auditoria. Teste na Tarefa 6.

---

### Tarefa 1: Banco e contratos

**Arquivos:**
- Modificar: `prisma/schema.prisma` (modelo novo + back-relation em `StudentProfile`)
- Criar: `prisma/migrations/20261224100000_atividades/migration.sql` (gerado)
- Criar: `src/modules/activities/contracts.ts`
- Teste: `tests/atividades.test.mts` (suíte criada aqui e ampliada nas tarefas seguintes)
- Modificar: `package.json` (incluir `tests/atividades.test.mts` no script `test`; adicionar `@garmin/fitsdk` e `fast-xml-parser`)

**Interfaces:**
- Produz o modelo `ActivitySession`, com os campos do design §7.1 e mais estes:
  - `ownerOnly Boolean @default(false)` (dado com restrição do provedor; ex.: Strava)
  - `routeSharedWithProfessional Boolean @default(false)`
  - `status String @default("ACTIVE")`, que pode ser `ACTIVE | DUPLICATE | LINKED | DELETED`. `LINKED` = juntou-se a uma musculação ou corrida e não aparece na lista
  - `duplicateOfId String?` (atividade principal, quando `DUPLICATE`)
  - `healthDataRecordId String? @unique` (registro bruto de origem)
  - `@@unique([studentId, source, externalId])` e `@@index([studentId, localDate])`
- Produz, em `contracts.ts`:
  - `ACTIVITY_MODALITIES`: lista `{ key, label, group, hasDistance }`. Chaves: `BIKE_ROAD, BIKE_INDOOR, BIKE_MTB, HYROX, SWIM_POOL, SWIM_OPEN, WALK, HIKE, FUNCTIONAL, HIIT, ROWING, ELLIPTICAL, PILATES, YOGA, MARTIAL_ARTS, DANCE, SOCCER, RACKET, VOLLEYBALL, BASKETBALL, CLIMBING, STRENGTH, RUN, OTHER`. Rótulos em pt-BR como no design §7.2
  - `ACTIVITY_SOURCES = ["MANUAL","FILE_IMPORT","GARMIN","POLAR","APPLE_HEALTH","HEALTH_CONNECT","STRAVA"] as const`
  - `SOURCE_PRIORITY: Record<ActivitySource, number>`, do maior para o menor: GARMIN = POLAR = APPLE_HEALTH = HEALTH_CONNECT 40, FILE_IMPORT 30, STRAVA 20, MANUAL 10
  - `mapExternalType(source: ActivitySource, rawType: string | null): ActivityModality`: tabela de tradução (Strava `Ride`/`VirtualRide`/`MountainBikeRide`, `Swim`, `Walk`, `Hike`, `Run`, `WeightTraining`, `Rowing`, `Elliptical`, `Yoga`, `Crossfit`/`HighIntensityIntervalTraining`; FIT `cycling`/`running`/`swimming`/`walking`/`hiking`/`training`/`rowing`/`fitness_equipment`). Tipo desconhecido → `OTHER`
  - `manualActivityInput` (zod): `modality`, `startedAt` (ISO), `durationSeconds` int 60–86400, `distanceKm` 0–1000 opcional, `calories` int 0–10000 opcional, `avgHr` 30–240 opcional, `maxHr` 30–240 opcional, `rpe` 1–10 opcional, `notes` ≤ 500 opcional. Mensagens em pt-BR

- [ ] **Passo 1: Instalar as dependências e conferir as licenças**

Rode `npm install @garmin/fitsdk fast-xml-parser`. Leia a licença das duas em `node_modules/*/LICENSE*`. Se a do `@garmin/fitsdk` não permitir uso comercial, pare e avise o usuário antes de seguir.

- [ ] **Passo 2: Escrever os testes que falham**

Em `tests/atividades.test.mts`, `describe("Contratos de atividades")`:
- `mapExternalType("STRAVA","Ride") === "BIKE_ROAD"`, `("STRAVA","VirtualRide") === "BIKE_INDOOR"`, `("FILE_IMPORT","cycling") === "BIKE_ROAD"`, `("STRAVA","Kitesurf") === "OTHER"`, `("STRAVA", null) === "OTHER"`
- `manualActivityInput.safeParse({ ...válido, durationSeconds: 0 }).success === false`; o mesmo com `avgHr: 400` e com `distanceKm: -1`
- `ACTIVITY_MODALITIES` tem chaves únicas, e todas as chaves de `mapExternalType` existem na lista

- [ ] **Passo 3: Rodar e ver falhar**

Rode `npx tsx --test tests/atividades.test.mts`. Esperado: falha de importação (o módulo não existe).

- [ ] **Passo 4: Implementar o schema, a migração e os contratos**

Gere a migração com o procedimento das restrições globais. A migração deve ter só `CREATE TABLE "ActivitySession"`, índices e chaves estrangeiras (`onDelete: Cascade` para o aluno), e nenhum `DROP`.

- [ ] **Passo 5: Rodar e ver passar**

Rode `npx tsx --test tests/atividades.test.mts` (passa) e depois `npx tsc --noEmit -p .` (0 erros).

- [ ] **Passo 6: Commit (com autorização)**

`git commit -m "feat(atividades): tabela ActivitySession e contratos de modalidades"`

---

### Tarefa 2: Serviço (registro manual, lista, detalhe, edição, deduplicação e vínculo)

**Arquivos:**
- Criar: `src/modules/activities/rules.ts` (funções puras)
- Criar: `src/modules/activities/service.ts`
- Teste: `tests/atividades.test.mts`

**Interfaces:**
- Consome os contratos da Tarefa 1.
- Produz, em `rules.ts`:
  - `type ActivityCandidate = { source; modality; startedAt: Date; durationSeconds: number; distanceM?: number | null }`
  - `isSameActivity(a: ActivityCandidate, b: ActivityCandidate): boolean`: mesma modalidade (ou uma delas `OTHER`), início a ≤ 5 min de diferença, duração a ±10%
  - `pickPrimary(a, b)`: a de maior `SOURCE_PRIORITY`; em empate, a mais antiga no banco
  - `mergeMissingFields(primary, secondary)`: completa só os campos nulos da principal
- Produz, em `service.ts`:
  - `saveActivity(studentId: string, input: NormalizedActivity): Promise<{ activity: ActivitySession; outcome: "CREATED" | "UPDATED" | "DUPLICATE" | "LINKED" }>`. É o ponto único de entrada, usado pelo manual, pela importação e pela ponte. `NormalizedActivity` = campos do modelo menos ids e `status`, mais `source`, `externalId` e `caloriesSource`. Ordem:
    1. mesma `source + externalId` → atualiza
    2. modalidade `STRENGTH`/`RUN` cujo intervalo cruza uma `WorkoutSession`/`RunningSession` do aluno → `LINKED` com `linkedWorkoutSessionId`/`linkedRunningSessionId`
    3. `isSameActivity` contra as ativas do aluno em ±1 dia → a perdedora vira `DUPLICATE` (`duplicateOfId`), e a principal recebe `mergeMissingFields`
    4. senão, cria
  - `createManualActivity(studentId, raw: unknown)`: valida com `manualActivityInput`, gera `source: "MANUAL"`, `externalId: manual:<cuid>` e `caloriesSource: "MANUAL"`
  - `listActivities(studentId, { from?: string; to?: string; cursor?: string; limit?: number })`: só `ACTIVE`, ordenadas por `startedAt` desc, `limit` padrão 20 e máximo 50. Retorna `{ items, nextCursor, weekSummary: { count, durationSeconds, distanceM, calories } }`; a semana usa `getWeekDateRange` no fuso do aluno
  - `getActivity(studentId, id)`: retorna 404 `ACTIVITY_NOT_FOUND` se não for do aluno
  - `updateActivity(studentId, id, patch: { modality?; notes?; rpe?; hiddenFromProfessional?; routeSharedWithProfessional? })`
  - `deleteActivity(studentId, id)`: marca `DELETED`
  - `unlinkActivity(studentId, id)`: `LINKED` ou `DUPLICATE` → `ACTIVE`, limpando `linked*Id`/`duplicateOfId`
  - `getLinkedWatchData(studentId, { workoutSessionId?: string; runningSessionId?: string })`: a atividade `LINKED` daquela sessão (para a Tarefa 7)
- `localDate` sempre calculado com `formatLocalDate(startedAt, timezone do aluno)`.

- [ ] **Passo 1: Escrever os testes que falham** (`describe("Serviço de atividades")`, aluno temporário em `America/Sao_Paulo` com personal vinculado)
  - Registro manual válido: cria com `status ACTIVE`, `caloriesSource MANUAL`. Inválido (`durationSeconds: 30`): lança erro zod
  - Fuso: `startedAt "2026-12-21T02:30:00.000Z"` (23:30 em São Paulo do dia 20) → `localDate === "2026-12-20"`
  - Mesma `source + externalId` duas vezes → `outcome UPDATED` e 1 linha
  - FILE_IMPORT bike às 07:00 com 3600 s, depois MANUAL bike às 07:03 com 3500 s → a manual vira `DUPLICATE` apontando para a importada. Na ordem inversa, a importada passa a ser a principal e a manual vira `DUPLICATE`
  - Principal sem calorias + secundária com 800 → principal fica com 800
  - `STRENGTH` cruzando uma `WorkoutSession` criada no teste → `LINKED` com `linkedWorkoutSessionId`; não aparece em `listActivities`; aparece em `getLinkedWatchData`
  - `unlinkActivity` → volta a `ACTIVE` e aparece na lista
  - `listActivities.weekSummary` soma só as `ACTIVE` da semana
  - `getActivity` de outro aluno → 404

- [ ] **Passo 2: Rodar e ver falhar** (`npx tsx --test tests/atividades.test.mts`: as funções não existem)

- [ ] **Passo 3: Implementar `rules.ts` e `service.ts`** com as assinaturas acima. Tudo filtrado por `studentId`.

- [ ] **Passo 4: Rodar e ver passar** (todos os testes da suíte)

- [ ] **Passo 5: Commit (com autorização):** `feat(atividades): serviço com registro manual, deduplicação e vínculo`

---

### Tarefa 3: Importação de arquivo .FIT / .GPX / .TCX

**Arquivos:**
- Criar: `src/modules/activities/file-import.ts`
- Criar: `tests/fixtures/atividades/pedal.gpx` e `tests/fixtures/atividades/esteira.tcx` (sintéticos, escritos à mão: 5 pontos com `time`, `lat/lon`, `ele` e `hr` na extensão Garmin)
- Teste: `tests/atividades.test.mts`

**Interfaces:**
- Consome `saveActivity` (Tarefa 2) e `mapExternalType` (Tarefa 1).
- Produz:
  - `parseActivityFile(fileName: string, bytes: Uint8Array): ParsedActivity`. Detecta pelo conteúdo, não pela extensão: cabeçalho FIT contém `.FIT` nos bytes 8–11; XML com `<gpx` ou `<TrainingCenterDatabase`. Caso contrário, lança `HttpError(400, "INVALID_FILE", "Arquivo inválido ou não reconhecido.")`
  - `ParsedActivity` = `NormalizedActivity` sem `source`. `externalId` = `file:<sha256 dos bytes>`, e assim o mesmo arquivo enviado de novo atualiza em vez de duplicar. Inclui `lapsJson`, `hrZonesJson` (só se houver FC) e `routeJson` (pontos `[lat, lon, ele?, tSec]`, amostrados para no máximo 2.000)
  - `importActivityFile(studentId, fileName, bytes)`: tamanho máximo 20 MB (`413 FILE_TOO_LARGE`), chama `parseActivityFile` e depois `saveActivity` com `source: "FILE_IMPORT"`. O arquivo original **não** é guardado
- Leitura de FIT com `Decoder` do `@garmin/fitsdk`. Leitura de GPX/TCX com `XMLParser` do `fast-xml-parser`. Cálculos (distância por haversine quando o arquivo não traz o total, ganho de elevação, FC média e máxima, velocidade média) ficam em funções puras no mesmo arquivo.

- [ ] **Passo 1: Escrever os testes que falham** (`describe("Importação de arquivo")`)
  - GPX de pedal: modalidade `BIKE_ROAD` (tipo `cycling` no `<type>`), `distanceM` dentro de ±2% do esperado para os 5 pontos (calcule e fixe no teste), `avgHr` e `maxHr` iguais aos da fixture, `routeJson.length === 5`
  - TCX de esteira: `Sport="Running"` → `RUN`; sem GPS → `routeJson` nulo
  - FIT gerado no próprio teste com `Encoder` do `@garmin/fitsdk` (session `sport: cycling`, 1800 s, 15000 m, 400 kcal, FC 140/170) → valores iguais aos gravados e `caloriesSource: "DEVICE"`
  - Mesmo arquivo duas vezes → `outcome UPDATED`, 1 linha
  - Bytes de um PDF (`%PDF-1.4...`) com nome `.fit` → `INVALID_FILE`; arquivo vazio → `INVALID_FILE`; 21 MB → `FILE_TOO_LARGE`

- [ ] **Passo 2: Rodar e ver falhar**

- [ ] **Passo 3: Implementar `file-import.ts`**

- [ ] **Passo 4: Rodar e ver passar**

- [ ] **Passo 5: Commit (com autorização):** `feat(atividades): importação de .FIT, .GPX e .TCX`

---

### Tarefa 4: Ponte a partir do `HealthDataRecord` (Strava e app nativo)

**Arquivos:**
- Criar: `src/modules/activities/from-health-record.ts`
- Modificar: `src/modules/saude/devices.ts` (em `ingestRecords`, depois de criar ou atualizar um registro com `dataType === "ACTIVITY"`, chamar `syncActivityFromRecord`)
- Teste: `tests/atividades.test.mts`

**Interfaces:**
- Consome `saveActivity` e `mapExternalType`.
- Produz `syncActivityFromRecord(record: HealthDataRecord): Promise<void>`. Converte `metadataJson` (formato de `mapStravaActivity`: `sport`, `distanceKm`, `movingSeconds`, `elapsedSeconds`, FC, cadência, calorias) e o formato equivalente da ponte em `NormalizedActivity`. Mapa de origem: provedor `STRAVA` → `source STRAVA`, `ownerOnly: true`; `APPLE_HEALTHKIT` → `APPLE_HEALTH`; `ANDROID_HEALTH_CONNECT` → `HEALTH_CONNECT`; `GARMIN` → `GARMIN`. Usa `healthDataRecordId` para não duplicar. Registro com `validationStatus` `REJECTED` não gera atividade.
- A regra antiga de `ingestRecords` (corrida do app ±5% → `DUPLICATE` no registro bruto) continua igual. A atividade correspondente sai `LINKED` pela regra da Tarefa 2.

- [ ] **Passo 1: Escrever os testes que falham** (`describe("Ponte de dados")`)
  - `ingestRecords(aluno, "STRAVA", [mapStravaActivity({ type:"Ride", distance: 42300, elapsed_time: 5280, moving_time: 5100, start_date: ..., average_heartrate: 148, calories: 812, id: 1 })], STRAVA_PERMISSIONS)` → 1 `ActivitySession` `BIKE_ROAD`, `source STRAVA`, `ownerOnly true`, `calories 812`
  - Ingerir de novo o mesmo → continua 1 linha
  - Registro `APPLE_HEALTHKIT` de natação (formato da ponte) → `SWIM_POOL`, `ownerOnly false`

- [ ] **Passo 2: Rodar e ver falhar**

- [ ] **Passo 3: Implementar e ligar em `ingestRecords`**

- [ ] **Passo 4: Rodar e ver passar**, junto com `npx tsx --test tests/saude_fase56.test.mts` (regressão do Strava)

- [ ] **Passo 5: Commit (com autorização):** `feat(atividades): Strava e ponte nativa alimentam atividades`

---

### Tarefa 5: Rotas do aluno e "Buscar do relógio"

**Arquivos:**
- Criar: `src/app/api/student/atividades/route.ts` (GET lista, POST manual)
- Criar: `src/app/api/student/atividades/[id]/route.ts` (GET detalhe, PATCH edição, DELETE)
- Criar: `src/app/api/student/atividades/[id]/desvincular/route.ts` (POST)
- Criar: `src/app/api/student/atividades/importar/route.ts` (POST `multipart/form-data`, campo `arquivo`)
- Criar: `src/app/api/student/atividades/buscar/route.ts` (POST)
- Teste: `tests/atividades.test.mts`

**Interfaces:**
- Consome as funções das Tarefas 2–4. Padrão de rota: `requireAuth()` → `getStudentScopeId(user)` → serviço → `NextResponse.json`. Erros via `handleApiError`. Limite de taxa com `checkRateLimit`: importar 20 por 10 min por aluno; buscar 6 por minuto.
- Produz, em `service.ts`, `fetchFromDevices(studentId): Promise<{ sources: Array<{ provider: string; state: "SYNCED" | "AUTOMATIC" | "NOT_CONNECTED" | "ERROR"; imported: number }> }>`:
  - Strava conectado → chama `stravaSync`
  - ponte nativa com token ativo → `AUTOMATIC` (os dados chegam sozinhos)
  - demais → `NOT_CONNECTED`
  - nunca afirma conexão que não existe
- Depois de rodar `npx next typegen` (rotas com `[id]`), conferir com `tsc`.

- [ ] **Passo 1: Escrever os testes que falham** (`describe("Buscar do relógio")`): aluno sem conexão → todas as fontes `NOT_CONNECTED`, `imported 0`; aluno com Strava (fetch simulado, como em `saude_fase56`) → Strava `SYNCED`, `imported 1`, e a atividade existe

- [ ] **Passo 2: Rodar e ver falhar**

- [ ] **Passo 3: Implementar `fetchFromDevices` e as rotas**

- [ ] **Passo 4: Rodar e ver passar**, depois `npx next typegen && npx tsc --noEmit -p .`

- [ ] **Passo 5: Commit (com autorização):** `feat(atividades): rotas do aluno e buscar do relógio`

---

### Tarefa 6: Personal (serviço, rota e seção no painel do aluno)

**Arquivos:**
- Criar: `src/modules/activities/professional.ts`
- Criar: `src/app/api/trainer/students/[studentId]/atividades/route.ts` (GET)
- Criar: `src/components/trainer/StudentActivitiesSection.tsx`
- Modificar: `src/app/personal/alunos/[studentId]/page.tsx` (incluir a seção depois do bloco de treinos)
- Teste: `tests/atividades.test.mts`

**Interfaces:**
- Produz `getTrainerStudentActivities(viewer: { trainerId: string; userId: string; ipAddress?: string | null }, studentId: string, { days = 28 })`:
  - chama `assertTrainerOwnsStudent` e, além disso, exige `status === "ACTIVE"`; senão, 403 `FORBIDDEN_TENANT_RESOURCE`
  - registra `recordAuditLog` com `action "STUDENT_ACTIVITIES_VIEWED"`
  - retorna `{ items, weekly: Array<{ weekStart: string; count; durationSeconds; distanceM; calories; byModality: Record<string, number> }> }`
  - exclui `ownerOnly`, `hiddenFromProfessional`, `DUPLICATE`, `LINKED` e `DELETED`
  - `routeJson` só se `routeSharedWithProfessional`
- Seção na tela: título "Atividades do aluno", 4 indicadores da semana (atividades, tempo, distância, calorias), lista das 10 mais recentes com modalidade, data, fonte e métricas, e estado vazio: "Nenhuma atividade registrada nos últimos 28 dias."

- [ ] **Passo 1: Escrever os testes que falham** (`describe("Personal vê atividades")`)
  - O personal vinculado vê a atividade manual e a importada
  - Não vê a do Strava (`ownerOnly`) nem a oculta
  - Rota GPS ausente; aparece depois de `routeSharedWithProfessional: true`
  - Outro personal → 403. Vínculo arquivado → 403. Um `AuditLog` `STUDENT_ACTIVITIES_VIEWED` criado

- [ ] **Passo 2: Rodar e ver falhar**

- [ ] **Passo 3: Implementar o serviço, a rota e a seção**

- [ ] **Passo 4: Rodar e ver passar**

- [ ] **Passo 5: Commit (com autorização):** `feat(atividades): personal vê atividades do aluno vinculado`

---

### Tarefa 7: Telas do aluno

**Arquivos:**
- Modificar: `src/app/app/treinos/page.tsx`. Terceira aba "Atividades" no `tablist` existente (`activeTab` ganha `"activities"`, com `?aba=atividades` na URL, como as outras abas)
- Criar: `src/components/student/atividades/ActivitiesPanel.tsx` (resumo da semana, botões "Buscar do relógio", "Registrar manualmente" e "Importar arquivo", lista paginada)
- Criar: `src/components/student/atividades/ActivityCard.tsx` e `src/components/student/atividades/modalities.tsx` (ícone lucide por modalidade)
- Criar: `src/app/app/atividades/[id]/page.tsx` (detalhe: métricas, zonas de FC em barras, voltas em tabela, rota em SVG simples a partir de `routeJson`, campos da modalidade, observação e esforço, e ações: ocultar do personal, mostrar rota ao personal, corrigir modalidade, desvincular, excluir)
- Criar: `src/app/app/atividades/nova/page.tsx` (grade de categorias → formulário do `manualActivityInput`)
- Criar: `src/components/student/atividades/LinkedWatchDataCard.tsx` e incluir em `src/app/app/historico/[sessionId]/page.tsx` ("Dados do relógio": FC média e máxima, calorias, zonas; só renderiza se houver atividade `LINKED`). Rota de leitura: `GET /api/student/atividades/vinculada?workoutSessionId=`, criada nesta tarefa e chamando `getLinkedWatchData`
- Modificar: `src/app/app/saude/dispositivos/page.tsx` (card "Importar arquivo de relógio" com link para a aba Atividades)

**Interfaces:**
- Consome as rotas da Tarefa 5 e os contratos da Tarefa 1 (só `contracts.ts` e tipos).
- Textos: botão "Buscar do relógio"; resultado "Nenhum relógio conectado. Conecte em Dispositivos ou importe um arquivo." quando todas as fontes vierem `NOT_CONNECTED`; calorias digitadas com a etiqueta "informado por você".

- [ ] **Passo 1: Implementar as telas**

- [ ] **Passo 2: Verificar no navegador** (servidor de desenvolvimento, `aluno1@academia.dev` / `Aluno@123456`)
  - Registrar uma bike manual, importar `tests/fixtures/atividades/pedal.gpx`, abrir o detalhe, ocultar do personal, excluir
  - Larguras de 320, 390 e 430 px sem rolagem horizontal (`document.documentElement.scrollWidth <= innerWidth`)
  - Apagar os dados criados no fim (só os criados no teste)

- [ ] **Passo 3: Rodar `npx eslint` nos arquivos novos e `npx tsc --noEmit -p .`** (0 erros)

- [ ] **Passo 4: Commit (com autorização):** `feat(atividades): aba, detalhe, registro manual e importação`

---

### Tarefa 8: Home, exportação LGPD e encerramento

**Arquivos:**
- Modificar: `src/modules/student/service.ts` (`getStudentHomeData.recentCompleted` passa a mesclar as 4 atividades `ACTIVE` mais recentes com os treinos concluídos, ordenados por data e limitados a 4; o item ganha `kind: "WORKOUT" | "ACTIVITY"` e `href`)
- Modificar: `src/components/student/home/types.ts` e `src/components/student/home/RecentActivity.tsx` (ícone e link conforme `kind`)
- Modificar: `src/app/api/student/privacy/export/route.ts` (bloco `atividades` com todas as atividades do aluno, inclusive ocultas)
- Modificar: `docs/superpowers/specs/2026-12-23-atividades-design.md` (estado "Entrega 1 implementada", com o que ficou pendente: Polar, Garmin, Apple/Samsung)
- Teste: `tests/atividades.test.mts` e `tests/historico_timeline.test.mts` (regressão da home)

- [ ] **Passo 1: Escrever os testes que falham:** home com 1 treino concluído ontem e 1 atividade hoje → `recentCompleted[0].kind === "ACTIVITY"`, `recentCompleted[1].kind === "WORKOUT"`. A exportação contém `atividades.length === n`

- [ ] **Passo 2: Rodar e ver falhar**

- [ ] **Passo 3: Implementar**

- [ ] **Passo 4: Verificação final**
  - `npx tsc --noEmit -p .`: 0 erros
  - `npx eslint .`: 0
  - `npx tsx --test tests/atividades.test.mts tests/saude_fase56.test.mts tests/historico_timeline.test.mts tests/execucao_modelo02_historico.test.mts tests/treino_encerramento_automatico.test.mts`: todos passam
  - `npx next build` com o servidor de desenvolvimento desligado: build OK

- [ ] **Passo 5: Commit (com autorização):** `feat(atividades): atividades na home e na exportação LGPD`

---

## Fica para a entrega 2 (fora deste plano)

- Polar AccessLink (OAuth2 + aviso automático): precisa de cadastro de desenvolvedor Polar.
- Garmin Activity API: precisa da aprovação da Garmin.
- Apple Watch / Samsung: precisam do app nativo. A ponte já alimenta a tabela pela Tarefa 4.
- Calorias estimadas (sempre marcadas como "estimado").
- Nutricionista vendo atividades: o usuário não decidiu.
- Exibir "Dados do relógio" numa corrida do app: o vínculo (`linkedRunningSessionId`) já é gravado na Tarefa 2, mas a corrida não tem página de detalhe por sessão. A exibição fica para quando essa página existir.
