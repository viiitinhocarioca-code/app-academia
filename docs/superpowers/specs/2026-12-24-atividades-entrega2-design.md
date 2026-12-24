# Atividades — entrega 2 (Polar, nutricionista, dados do relógio na corrida)

Data: 2026-12-24 · Estado: **Entrega 2 implementada** (aprovado em 2026-12-24; plano `docs/superpowers/plans/2026-12-24-atividades-entrega2.md`). Polar aguarda teste com credenciais reais (passos em `MINHA_SAUDE_EXTERNAL_DEPENDENCIES.md`). Continua `2026-12-23-atividades-design.md`

## 1. Intenção

Completar a entrega 1 com o que não depende de aprovação de terceiros:
1. **Polar**: treinos chegam sozinhos depois que o relógio sincroniza com o Polar Flow.
2. **Nutricionista** vinculado vê as atividades do paciente (calorias e resumo).
3. **Dados do relógio na corrida**: FC, calorias e zonas vindas do relógio aparecem no relatório da corrida feita no app.

Decisões do usuário (2026-12-24): nutricionista vê "calorias e resumo"; **não estimar calorias**; criar a exibição na corrida; Polar pela abordagem A.

## 2. Fora do escopo

- Garmin (documentação só após aprovação da Garmin), Apple Watch e Samsung (app nativo).
- Estimativa de calorias.
- Outros eventos da Polar (sono, atividade diária, FC contínua).

## 3. Fracasso seria

- Aceitar aviso da Polar sem assinatura válida.
- Duplicar um treino que chega pelo aviso e de novo pelo botão "Buscar do relógio".
- Mostrar conexão Polar como ativa sem token válido, ou manter o token depois de desconectar.
- Nutricionista ver rota, observações ou atividade oculta.

## 4. Abordagens (Polar)

| | Abordagem | Prós | Contras |
| --- | --- | --- | --- |
| **A (escolhida)** | Baixar o `.FIT` de cada treino (`GET /v3/exercises/{id}/fit`) e usar o leitor existente (`parseActivityFile`); resumo JSON como reserva | Voltas, rota, zonas e cadência sem leitor novo; mesmo formato do detalhe | Uma requisição a mais por treino |
| B | Só o resumo JSON da Polar | Uma chamada | Sem voltas/rota; zonas em outro formato |

## 5. Design

### 5.1 Polar AccessLink v3 (documentação oficial, lida em 2026-12-24)

- **OAuth2**: `GET https://flow.polar.com/oauth2/authorization?response_type=code&client_id=…&redirect_uri=…&scope=accesslink.read_all&state=…`. Troca em `POST https://polarremote.com/v2/oauth2/token` com `Authorization: Basic base64(client_id:client_secret)`, corpo `grant_type=authorization_code&code=…&redirect_uri=…`. Resposta: `access_token`, `token_type`, `expires_in`, `x_user_id`. Token **não expira** (sem refresh); o código de autorização vale 10 min e uso único.
- **Registro obrigatório**: `POST https://www.polaraccesslink.com/v3/users` (Bearer) com `{"member-id": "<id interno opaco>"}`. 409 = já registrado (tratar como sucesso). 403 = usuário não aceitou os consentimentos da Polar (mensagem orientando a aceitar em account.polar.com).
- **Treinos**: `GET /v3/exercises` (Bearer) lista os últimos 30 dias enviados após o registro; `GET /v3/exercises/{id}` resumo; `GET /v3/exercises/{id}/fit` arquivo FIT.
- **Desconectar**: `DELETE /v3/users/{x_user_id}` (revoga o token) + apagar tokens locais.
- **Aviso automático (webhook)**: um único por aplicativo. Cabeçalhos `Polar-Webhook-Event` (`PING` ou `EXERCISE`) e `Polar-Webhook-Signature` (HMAC-SHA256 em hex do corpo bruto com `signature_secret_key`). Corpo `EXERCISE`: `user_id`, `entity_id`, `url`, `timestamp`. Responder 200 rápido; PING sempre 200.
- Criação do webhook é feita **uma vez pelo administrador** (script `scripts/polar-webhook.ts`), que imprime o `signature_secret_key` para ir ao `.env`.

### 5.2 Dados

- Enum `HealthIntegrationProvider` ganha `POLAR` (migração aditiva `ALTER TYPE … ADD VALUE`).
- Conexão em `IntegrationConnection` (provider `POLAR`, `externalUserId = x_user_id`, `accessTokenEncrypted`, sem refresh).
- Atividade gravada por `saveActivity` com `source: "POLAR"`, `externalId: "polar:<exercise id>"`; deduplicação e vínculo já existentes valem (o mesmo treino pelo aviso e pelo botão atualiza, não duplica).
- Polar **não** tem a restrição do Strava: atividade normal (`ownerOnly: false`).

### 5.3 Fluxos

- **Conectar**: `/api/student/atividades/polar/conectar` → Polar → `/api/student/atividades/polar/retorno` (state HMAC já usado no Strava) → token → registro → conexão `CONNECTED` → importa os últimos 30 dias → volta para Dispositivos com aviso.
- **Aviso EXERCISE**: valida assinatura → acha a conexão por `user_id` → baixa o FIT do `entity_id` → `parseActivityFile` → `saveActivity`. FIT indisponível → usa o resumo JSON (`duration` ISO 8601, `distance` m, `calories`, `heart_rate.average/maximum`, `sport`, `start_time` + `start_time_utc_offset`).
- **Buscar do relógio**: Polar conectada → lista `GET /v3/exercises` e importa os que faltam (estado `SYNCED` com quantidade importada), em vez de `AUTOMATIC`.
- **Desconectar**: botão na central de Dispositivos.
- Variáveis: `POLAR_CLIENT_ID`, `POLAR_CLIENT_SECRET`, `POLAR_WEBHOOK_SECRET`, `APP_BASE_URL`; flag `POLAR` desligada por padrão e só efetiva com as variáveis (padrão das flags existentes).

### 5.4 Nutricionista

- `getNutritionistPatientActivities(viewer, studentId, { days })`: `assertNutritionistOwnsPatient` + vínculo `ACTIVE`; mesmos filtros do personal (sem `ownerOnly`, ocultas, duplicadas, vinculadas, excluídas); **rota e observações sempre removidas**; auditoria `STUDENT_ACTIVITIES_VIEWED`.
- Rota `GET /api/nutritionist/patients/[studentId]/atividades`; seção "Atividades do paciente" em `/nutri/pacientes/[studentId]` (mesmo componente do personal, parametrizado).
- O aluno que oculta uma atividade oculta dos dois profissionais (o texto passa a dizer "ocultar dos profissionais").

### 5.5 Dados do relógio na corrida

- O modal `RunningSessionReportModal` (detalhe da corrida aberto pelo histórico) mostra o card "Dados do relógio" quando houver atividade `LINKED` à corrida (`getLinkedWatchData({ runningSessionId })`, rota `/api/student/atividades/vinculada?runningSessionId=` já existente).

## 6. Testes

- Polar: state assinado; troca de token com `fetch` simulado; registro 409 tratado como sucesso; 403 com mensagem clara; webhook com assinatura válida importa e inválida é recusada (401); PING responde 200; mesmo treino pelo aviso e pelo botão não duplica; FIT indisponível usa o resumo; desconectar apaga token e chama o DELETE.
- Nutricionista: vê com vínculo; não vê sem vínculo ou arquivado; rota e observações nunca aparecem; ocultas não aparecem.
- Corrida: atividade vinculada aparece pela rota `vinculada?runningSessionId=`.
- Telas: central de Dispositivos, seção do nutricionista e modal da corrida sem rolagem horizontal.

## 7. Decisões minhas (para conferir)

1. O webhook é criado por script do administrador, não pelo app (a Polar permite um só por aplicativo e o segredo só é mostrado na criação).
2. Na conexão, importa os últimos 30 dias (o que a Polar disponibiliza).
3. O `member-id` enviado à Polar é um identificador opaco (id interno do aluno), nunca o e-mail.
4. "Ocultar do personal" vira "ocultar dos profissionais".
