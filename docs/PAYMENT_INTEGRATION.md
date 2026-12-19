# Integração de Pagamentos — ApexFit SaaS (Fase 4)

> **Aviso de Segurança:** Este projeto opera em **homologação** por padrão (`PAYMENT_GATEWAY=SANDBOX_LOCAL`, `ASAAS_ENV=sandbox`, `BILLING_LIVE_ENABLED=false`). Nenhuma cobrança real é efetuada sem ativação explícita e autorizada em produção.

## 1. Comparativo de Gateways (Mercado Brasileiro)

| Critério | **Asaas API v3** *(selecionado)* | Mercado Pago | Stripe | Pagar.me |
| --- | --- | --- | --- | --- |
| Assinaturas recorrentes | Nativo (`POST /subscriptions`) | Nativo (Preapproval) | Nativo (Billing/Subscriptions) | Nativo (Plans/Subscriptions) |
| Pix recorrente / avulso | Sim (QR/Copia-e-Cola) | Sim | Limitado no BR | Sim |
| Cartão de crédito | Sim | Sim | Sim | Sim |
| Boleto bancário | Sim | Sim | Sim (BR) | Sim |
| Webhooks & Autenticação | `asaas-access-token` dedicado | `x-signature` HMAC | `Stripe-Signature` HMAC | HMAC/Basic |
| Sandbox / Homologação | Gratuito (`sandbox.asaas.com`) | Gratuito | Gratuito (Test Mode) | Gratuito |
| Adequação SaaS BR (CPF/CNPJ, régua) | **Excelente** | Boa | Boa (foco global/cartão) | Boa |

### Justificativa da Escolha
O **Asaas API v3** foi selecionado como provedor inicial de homologação por oferecer suporte completo ao mercado brasileiro (Pix, Boleto e Cartão com recorrência nativa), autenticação simples via `access_token` (não Bearer) e token de webhook dedicado (`asaas-access-token`), além de sandbox independente.

A arquitetura desacoplada (`PaymentGatewayAdapter` em `src/modules/billing/gateway.ts`) permite trocar ou adicionar provedores futuramente sem alterar as regras de negócio.

## 2. Variáveis de Ambiente

```env
# Adaptador ativo: "SANDBOX_LOCAL" (padrão local) ou "ASAAS"
PAYMENT_GATEWAY=SANDBOX_LOCAL

# Ambiente Asaas: "sandbox" (padrão) ou "production"
ASAAS_ENV=sandbox

# Trava dupla obrigatória para cobranças reais em produção (NUNCA ativar em homologação)
BILLING_LIVE_ENABLED=false

# Obrigatória quando PAYMENT_GATEWAY=ASAAS (API v3 usa header access_token)
ASAAS_API_KEY=

# Token secreto obrigatório para validar webhooks (header asaas-access-token)
# Fail-closed: sem este valor, todos os webhooks retornam HTTP 401
ASAAS_WEBHOOK_TOKEN=

# Opcional: somente para permitir webhook sandbox caso NODE_ENV=production
ALLOW_SANDBOX_WEBHOOKS=false
```

## 3. Travas de Segurança do Gateway
1. **Produção exige trava dupla:** `AsaasGatewayAdapter` só usa `https://api.asaas.com/v3` quando `ASAAS_ENV === "production"` **e** `BILLING_LIVE_ENABLED === "true"`.
2. **Sem fallback silencioso:** se `PAYMENT_GATEWAY=ASAAS` estiver definido sem `ASAAS_API_KEY`, `getPaymentGatewayAdapter()` lança HTTP `503 GATEWAY_NOT_CONFIGURED` em vez de cair silenciosamente para `SANDBOX_LOCAL`.
3. **Sem segredo hardcoded:** `SandboxLocalGatewayAdapter.verifyWebhookAuth()` falha fechado (`401`) se `ASAAS_WEBHOOK_TOKEN` estiver ausente, e bloqueia execução em `NODE_ENV=production` sem `ALLOW_SANDBOX_WEBHOOKS=true`.
4. **Timing-safe:** `constantTimeEquals()` compara digests SHA-256 via `crypto.timingSafeEqual`, eliminando vazamento de tamanho por tempo de resposta.
5. **Timeout explícito:** chamadas `fetch()` ao Asaas usam `AbortSignal.timeout(10_000)`.
6. **Zero armazenamento de cartão:** PAN e CVV nunca trafegam nem são armazenados no banco da aplicação.

## 4. Fluxo de Webhook (`/api/billing/webhooks/asaas`)
1. Valida `asaas-access-token` contra `ASAAS_WEBHOOK_TOKEN` (fail-closed -> `401`).
2. Normaliza o evento (`normalizeWebhookEvent`). Rejeita payloads sem identificador determinístico (`id`, `payment.id` ou `subscription.id`) com HTTP `400 INVALID_WEBHOOK_EVENT`.
3. Garante idempotência estrita via coluna única `PaymentWebhookEvent.externalEventId` (inclusive capturando race condition `P2002`).
4. Protege contra eventos fora de ordem: faturas `PAID` ou `REFUNDED` nunca são rebaixadas para `PENDING`, `OVERDUE`, `FAILED` ou `CANCELLED`.
5. Atualiza `Subscription.status` somente quando não for fora de ordem e houver transição real da fatura (ou evento sem fatura), usando `updateMany` condicional no status atual.
6. Confirmação `PAID` de faturas de upgrade aplica automaticamente `pendingUpgradePlanId` na mesma transação.
7. Dispara avaliação de recompensas/estornos de indicação; eventuais falhas são registradas em log e em `PaymentWebhookEvent.errorMessage`.

## 5. Como Testar em Homologação
### Modo Local (`SANDBOX_LOCAL`)
1. Defina `PAYMENT_GATEWAY=SANDBOX_LOCAL` e `ASAAS_WEBHOOK_TOKEN=<token-local>`.
2. Acesse `/planos` -> `/checkout/[planSlug]` e finalize uma solicitação (nenhuma cobrança real é gerada).
3. Envie um `POST` para `/api/billing/webhooks/asaas` com header `asaas-access-token: <token-local>` e payload `PAYMENT_RECEIVED` contendo o `gatewayInvoiceId` criado.

### Modo Asaas Sandbox (`ASAAS`)
1. Crie conta em `https://sandbox.asaas.com`.
2. Configure `PAYMENT_GATEWAY=ASAAS`, `ASAAS_ENV=sandbox`, `BILLING_LIVE_ENABLED=false`, `ASAAS_API_KEY=<sandbox-key>` e `ASAAS_WEBHOOK_TOKEN=<token-webhook>`.
3. Cadastre no painel Sandbox o webhook apontando para `<url>/api/billing/webhooks/asaas` com o mesmo token no campo de autenticação.
