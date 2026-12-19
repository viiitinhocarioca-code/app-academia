# Auditoria Independente de Segurança, RBAC e Regras Comerciais — Fase 4

> **Escopo:** Módulos comerciais SaaS da Fase 4 (`billing`, `marketplace`, `club`, `referrals`, `organizations`, `chat`, `events`, rotas `/api/*` e telas críticas).
> **Auditor independente:** subagente `research` (`Fase 4 Security & RBAC Auditor`).
> **Status final:** **TODOS os 9 achados HIGH (`H-01`..`H-09`), principais achados MEDIUM e LOW foram remediados e validados por testes automatizados.**

## 1. Resumo Executivo
- **0 vulnerabilidades críticas incondicionais** de PCI/cartão, SQL Injection, SSRF, XSS, RBAC administrativo ou vazamento clínico/LGPD.
- **9 achados HIGH** identificados na revisão inicial foram **integralmente corrigidos** antes da entrega final.
- **12 controles positivos** verificados desde o primeiro passe (trava dupla de produção, zero PAN/CVV, RBAC Admin, `canAccessClinicalNotes: false`, bloqueio `MERCHANT_DM_FORBIDDEN`, passaporte sem dados de saúde, URLs `https:`/hex `#RRGGBB`, autoindicação bloqueada).

## 2. Matriz de Remediação — HIGH (`H-01`..`H-09`)

| ID | Achado | Severidade | Remediação Aplicada | Arquivo(s) |
| --- | --- | --- | --- | --- |
| H-01 | Fallback hardcoded `"sandbox-webhook-dev-token"` e fallback silencioso `ASAAS -> SANDBOX_LOCAL` | HIGH | Removido segredo hardcoded (fail-closed `401`); bloqueado em `NODE_ENV=production` sem `ALLOW_SANDBOX_WEBHOOKS=true`; erro `503 GATEWAY_NOT_CONFIGURED` se `ASAAS_API_KEY` faltar; rota usa `gateway.provider`. | `src/modules/billing/gateway.ts`, `src/app/api/billing/webhooks/asaas/route.ts` |
| H-02 | `contractedModules` enviado pelo cliente manipulava desconto multi-módulo | HIGH | Removido do schema do checkout e derivado exclusivamente de `plan.modulesJson` deduplicado no servidor. | `src/app/api/billing/checkout/route.ts`, `src/modules/billing/service.ts` |
| H-03 | `changeSubscriptionPlan` concedia upgrade sem cobrar diferença e sem validar status | HIGH | Exige status `ACTIVE`/`RENEWAL_UPCOMING` e compatibilidade de modalidade. Upgrade com `proratedDeltaCents > 0` cria fatura `PENDING` e mantém plano atual até confirmação por webhook. | `src/modules/billing/service.ts` |
| H-04 | Race condition TOCTOU no crédito de indicação e créditos presos em checkouts cancelados | HIGH | `getAvailableReferralCreditCents()` executa dentro de transação `Serializable` e desconsidera assinaturas `CANCELLED`/`EXPIRED` sem fatura paga. | `src/modules/billing/service.ts` |
| H-05 | Webhook fora de ordem alterava `Subscription.status` e omitia bloqueio de `CANCELLED` | HIGH | Bloqueado `CANCELLED` após `PAID`/`REFUNDED`; transição da assinatura só ocorre quando `!isOutOfOrder` e houve transição real da fatura via `updateMany` condicional. | `src/modules/billing/service.ts` |
| H-06 | Guards de limite comercial (`assertCanAddActive*`, `assertCanPublishProduct`) sem chamadores | HIGH | Wired em criação/reativação de aluno (`trainer/service.ts`), aceitação de convites (`multiprofessional/service.ts`) e criação de produto (`merchant/service.ts`). | `src/modules/trainer/service.ts`, `src/modules/multiprofessional/service.ts`, `src/modules/merchant/service.ts` |
| H-07 | IDOR cross-tenant em `organizationId` e `studentIds` | HIGH | Validado `assertOrgMemberAccess(..., true)` em checkout, eventos e desafios; validado vínculo `TrainerStudent` ativo para todos os `studentIds` em `POST /api/challenges/collective`. | `src/modules/billing/service.ts`, `src/modules/events/service.ts`, `src/app/api/challenges/collective/route.ts` |
| H-08 | `cancelSubscription` não cancelava no gateway e `reactivateSubscription` não gerava fatura | HIGH | `cancelSubscription` chama `gateway.cancelSubscription()`; `reactivateSubscription` recria cobrança e gera fatura `PENDING` para planos pagos. | `src/modules/billing/service.ts` |
| H-09 | Race condition e empilhamento de trials entre modalidades | HIGH | Elegibilidade de trial verificada em transação `Serializable` considerando todos os trials anteriores e assinaturas ativas/trialing do usuário. | `src/modules/billing/service.ts` |

## 3. Matriz de Remediação — MEDIUM & LOW Aplicadas

| ID | Achado | Remediação |
| --- | --- | --- |
| M-01 | `MANAGER` podia conceder/alterar papel `OWNER` | Restrito exclusivamente a `OWNER` (`403 OWNER_REQUIRED`). |
| M-02 | `customDomain` sem validação | Validação FQDN estrita e bloqueio de `apexfit.`/`localhost`. |
| M-03 | Corrida em `PlatformCampaign.redeemedCount` e reuso por usuário | Uso único por usuário + `updateMany` condicional em transação `Serializable`. |
| M-04 | Recompensa/estorno de indicação (fatura tardia, estorno errado, corrida de limite) | Bloqueio pós-pagamento, `triggerInvoiceId === invoice.id`, `netAmountCents > 0` e transação `Serializable`. |
| M-05 | Clube de Benefícios: `maxRedemptions` no resgate e rate limit | Transação `Serializable` validando `maxRedemptions` + `expiresAt > now` + entropia 64-bit + rate limit `20/5min`. |
| M-06 | Perfil `VERIFIED` mantinha selo após editar credenciais | Edição de registro/doc/nome/formação reseta para `PENDING_REVIEW` (`verifiedAt: null`). |
| M-07 | Timeout de `fetch()` e chamada ao gateway antes do DB | `AbortSignal.timeout(10_000)` + persistência local antes do gateway com compensação em falha. |
| M-08 | Corrida `P2002` no webhook, ID aleatório e erro engolido de indicação | Captura `P2002`, rejeita evento sem ID determinístico (`400`), registra erro de indicação em `errorMessage`. |
| M-09 | Chat não revalidava vínculo no envio e `BLOCK` era sobrescritível | Revalida `assertAllowedChatPair` no envio (exceto `SUPPORT`) e impede sobrescrever `blockedById` de outra parte. |
| M-10 | `GET /api/club/benefits` expunha `couponCode` sem login | Sanitiza `couponCode: null` para visitantes não autenticados. |
| L-01 | Desafios coletivos sem limites numéricos / data | Valida `endDate >= startDate` e tetos seguros por `metricType`. |
| L-02 | Corrida em `SportEvent.maxParticipants` | Transação `Serializable`. |
| L-04 | Lookup e log em texto puro no Clube QR | Lookup por `tokenHash` (SHA-256) e log sem `tokenCode`. |
| L-05 | Spam de tokens QR ativos pelo mesmo usuário | Reaproveita token ativo não expirado do mesmo benefício. |
| L-06 | `POST /api/funnel/events` aceitava strings livres | Allowlist Zod `z.enum([...])`. |
| L-08 | `constantTimeEquals` vazava tamanho do token | Comparação via digests SHA-256 + `crypto.timingSafeEqual`. |
| L-09 | `PATCH /api/onboarding` aceitava `stepKey` arbitrário | Validado contra `DEFAULT_ONBOARDING_STEPS[roleKey]`. |
| L-10 | `POST /api/organizations` aberto a alunos | Restrito a `ADMIN`, `TRAINER`, `NUTRITIONIST`, `MERCHANT`. |
| L-11 | CSV escape com espaços iniciais | Regex endurecida para `/^[\s]*[=+\-@\t\r|]/`. |

## 4. Riscos Residuais & Pendências Operacionais
- **M-04 (`eligibilityDays`):** carência de 7 dias ainda não implementada com job agendado (reward é liberado na confirmação da primeira fatura paga > 0; documentado para ativação junto ao scheduler em produção).
- **L-07 (Rate limit distribuído):** `src/lib/rate-limit.ts` é in-memory; recomendado migrar para Redis/Upstash antes de escalar para múltiplas réplicas.
- **I-01 (QR Code ISO/IEC 18004):** `src/lib/qr-svg.ts` gera matriz visual determinística; o código textual `BEN-...` é a credencial validada. Para leitura por câmeras genéricas de terceiros, integrar biblioteca QR padrão posteriormente.
- **M-02 (DNS verification):** validação de propriedade de domínio personalizado via TXT/CNAME fica pendente antes de ativar White Label com domínio próprio em produção.
