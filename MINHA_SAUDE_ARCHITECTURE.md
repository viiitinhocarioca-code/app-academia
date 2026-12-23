# Minha Saúde — Arquitetura

Estado real em 2026-12-23. Projeto: Next 16 (App Router) + React 19 + Prisma 7 (Postgres) + zod.

## 1. Princípios

1. **Reuso antes de criar.** Tratamento/aplicação usam `MedicationTreatment`/`MedicationApplication` (módulo Força); permissões de personal/nutricionista usam `HealthDataPermission`; clínicas usam `Organization`, `OrganizationMember`, `OrganizationPatient`, `ClinicAppointment`, `ProfessionalNote`; integrações usam `IntegrationConnection`/`IntegrationSyncLog`; PDF e armazenamento privado reutilizam os utilitários de evolução corporal e de fotos.
2. **Negar por padrão.** Nenhum profissional, clínica, familiar ou administrador acessa dado de saúde sem autorização explícita do paciente.
3. **Registro, não decisão clínica.** Sem dose sugerida, sem conversão mg↔mL, sem compensação, sem diagnóstico, sem causalidade, sem previsão de eficácia.
4. **Nada fictício.** Integrações só aparecem conectadas com conexão real; ausência de dado é mostrada como ausência.
5. **Tudo auditável.** `HealthRecordRevision` (antes/depois), `HealthDocumentAccessLog`, `HealthConsentEvent`, `AuditLog` (`HEALTH_PATIENT_DATA_VIEWED`, prescrições, flags, aprovações).

## 2. Módulos (`src/modules/saude/`)

| Arquivo | Responsabilidade |
| --- | --- |
| `contracts.ts` | Constantes e validações zod seguras para o cliente (todas as fases) |
| `rules.ts` | Regras puras: agenda prescrita, estados agendada/sem confirmação, divergência, estoque |
| `service.ts` | Fase 1: tratamentos, versões de prescrição, aplicações, check-in, sintomas, compromissos, calendário (inclui `ClinicAppointment`), estoque, preferências, equipe (personal/nutri) |
| `notifications.ts` | Agendamento idempotente (`ScheduledNotification`) e avisos por evento com categorias e horário de silêncio |
| `integrated.ts` | Fase 2: evolução, jornada, entre aplicações, nutrição integrada, histórico de locais |
| `management.ts` | Fase 3: cofre, exames, despesas, viagem, perguntas, relatório (PDF nativo) e relatório longitudinal |
| `document-storage.ts` | Arquivos em `data/private-health-docs`, assinatura binária, remoção de metadados, token HMAC 5 min |
| `access.ts` | Fase 4: autorização de profissionais (vínculo + categoria + registro aprovado) |
| `pro.ts` | Fase 4: perfis profissionais, vínculos, painel, visão 360, prescrição validada, mensal, feedback, programas, agenda |
| `flags.ts` | Feature flags (SaaS) + verificação de infraestrutura + visão técnica do admin |
| `ai.ts` | Fase 5: camada de IA (adaptador Anthropic com SDK oficial), consentimento, limite diário, validação, uso |
| `assistant.ts` | Resumo determinístico sempre disponível; IA opcional só reescreve fatos agregados |
| `ocr.ts` | Extração assistida com esquema JSON; sempre rascunho para revisão |
| `devices.ts` | Central de dispositivos, dados normalizados, deduplicação/conflito, ponte nativa, Strava OAuth/sync/webhook |
| `scale.ts` | Balança nutricional: estabilidade, tara, unidades, progresso |
| `life.ts` | Fase 6: saúde feminina, pós-tratamento, hábitos |

## 3. Modelo de autorização profissional

```
viewer (SessionUser) ──► access.resolveViewerAccess(studentId)
   ├─ HealthCareLink ACTIVE (DOCTOR | RUNNING_COACH | HEALTH_PRO | FAMILY)
   │     └─ categorias ∩ ROLE_CATEGORY_LIMITS[papel]; papéis profissionais exigem HealthProfessionalProfile APPROVED
   ├─ TrainerStudent ACTIVE + HealthDataPermission(TRAINER)
   └─ NutritionistPatient ACTIVE + HealthDataPermission(NUTRITIONIST)
→ { categories, roles, canPrescribe }   canPrescribe = médico aprovado + vínculo de médico + MEDICATION
```

- Sem vínculo → `404 PATIENT_NOT_FOUND` (não revela existência). Com vínculo sem a categoria → `403 CATEGORY_NOT_AUTHORIZED`.
- Pertencer à mesma organização **não** concede acesso. Gestão de modelos da clínica exige `OWNER`/`MANAGER`.
- Anotações `PRIVATE` só para o autor; `PATIENT` visíveis ao paciente/vinculados; nunca compartilhadas automaticamente.
- Revogação (paciente ou suspensão do registro pelo admin) corta o acesso na próxima requisição.
- Saúde feminina é categoria própria (`FEMALE_HEALTH`), nunca incluída por padrão.

## 4. Rotas

- Aluno: `/app/saude/*` (28 telas) e `GET|POST|PATCH|DELETE /api/student/saude/[resource]`, `GET /api/student/saude/documentos/[id]` (arquivo com token), `GET /api/student/saude/strava/{conectar,retorno}`.
- Profissional: `/saude-pro`, `/saude-pro/paciente/[id]`, `/saude-pro/feedback`, `/saude-pro/programas`, `/saude-pro/perfil`; API `/api/pro/saude/[resource]` (limite 240 req/min por usuário).
- Admin: `/admin/saude`; API `/api/admin/saude/[resource]` (sem dados clínicos).
- Integrações: `POST /api/integracoes/ponte/ingest` (Bearer de dispositivo), `GET|POST /api/integracoes/strava/webhook`.

## 5. Banco (migrações aditivas, zero DROP)

| Migração | Conteúdo |
| --- | --- |
| `20261223130000_minha_saude_fase1` | Colunas em Medication*; HealthProfile, HealthPrescriptionVersion, HealthInventoryLot/Movement, HealthDailyCheckIn, HealthSymptomRecord, HealthAppointment, HealthNotificationPreference, HealthRecordRevision, HealthConsentEvent |
| `20261223150000_minha_saude_fase2` | HealthMealDifficulty |
| `20261223170000_minha_saude_fase3` | HealthDocument, HealthDocumentAccessLog, HealthExam, HealthExamResult, HealthExpense, HealthTravelPlan, HealthTravelChecklistItem, HealthReportQuestion, HealthReport |
| `20261223190000_minha_saude_fases456` | HealthProfessionalProfile, HealthCareLink, HealthProFeedbackReview, HealthCareProgram, HealthDataRecord, HealthDeviceToken, HealthAiUsage, PlatformFeatureFlag, HealthCycleEntry, HealthFemaleLog, HealthHabit, HealthHabitLog; colunas em HealthProfile (IA, saúde feminina), MedicationTreatment (motivo/responsável do encerramento); enum `HealthIntegrationProvider` + STRAVA, FITBIT |
| `20261223193000_minha_saude_agenda_profissional` | HealthAppointment.createdByUserId, confirmedAt |

## 6. Decisões

- Dados do Strava marcados `OWNER_ONLY/NO_AI/NO_SHARING` e excluídos de IA e da visão profissional (limites contratuais do provedor).
- IA: SDK oficial `@anthropic-ai/sdk`, modelo padrão `claude-opus-5-5` (configurável por `AI_MODEL`), `effort: low`, fallback por recusa no servidor; OpenAI/Gemini/local declarados na interface, **não implementados**.
- 3D: sem modelos GLB oficiais não há renderização 3D; a representação 2D oficial continua (flag `MODEL_3D` só fica efetiva com os arquivos).
- HealthKit/Health Connect não existem no navegador: o servidor recebe dados por ponte com token de dispositivo; o app nativo é dependência externa.
- Mockups 08 e 13–18 validados pelo usuário em 2026-12-23.
