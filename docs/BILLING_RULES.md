# Regras Comerciais e de Faturamento — ApexFit SaaS (Fase 4)

> **Status:** Homologação (cobranças reais **desabilitadas** por padrão via `BILLING_LIVE_ENABLED=false` e `PAYMENT_GATEWAY=SANDBOX_LOCAL`).
> **Princípio:** Nenhum valor comercial é fixado no código. Todos os planos, descontos, limites, vigências e campanhas são administrados via banco de dados (`/admin/financeiro`).

## 1. Modelo de Negócio Multiprofissional
- **Personal Trainer:** planos por faixa de alunos ativos, mensal/anual e módulos adicionais.
- **Nutricionista:** planos por faixa de pacientes ativos, mensal/anual e recursos adicionais.
- **Lojista:** planos mensais/anuais com limites de produtos ativos e campanhas.
- **Academias e Estúdios (`ORGANIZATION`):** planos B2B multi-unidade, equipe e White Label.
- **Planos Combinados (`MULTI`):** conta única com desconto progressivo multi-módulo (`multiModuleDiscountPct`), calculado exclusivamente no servidor a partir de `plan.modulesJson`.
- **Alunos:** uso gratuito dos recursos liberados pelos profissionais vinculados.

## 2. Definição de Utilização Comercial (Sem Cobrança Duplicada)
O serviço centralizado `src/modules/billing/entitlements.ts` separa:
- **Cadastrado:** registros únicos (`Set<studentId>`) vinculados historicamente ao profissional.
- **Vinculado:** vínculos não arquivados (`status !== "ARCHIVED"`).
- **Ativo (contabilizado para limite):** vínculos com `status === "ACTIVE"` (deduplicados por `studentId`).
- **Arquivado:** vínculos encerrados (`status === "ARCHIVED"`), preservando integralmente o histórico.

Quando um profissional atua simultaneamente como **Personal + Nutricionista**, os contadores de `activeStudents` e `activePatients` são independentes.

### Bloqueio no Backend (H-06)
Os limites são validados no backend antes de:
- Criar novo aluno ou reativar vínculo no portal do Personal (`assertCanAddActiveStudent`).
- Aceitar convite de aluno/paciente (`assertCanAddActiveStudent` / `assertCanAddActivePatient`).
- Publicar novo produto ativo no portal do Lojista (`assertCanPublishProduct`).

**Garantia de dados:** atingir um limite retorna HTTP `402 PLAN_LIMIT_REACHED` e **nunca** exclui dados nem bloqueia o histórico de alunos existentes.

## 3. Precificação Determinística no Servidor
Implementada em `calculateCheckoutPricing()` (`src/modules/billing/state-machine.ts`):
1. Parte do preço base do plano (`monthlyPriceCents` ou `yearlyPriceCents`).
2. Aplica desconto do plano (`discountPercent`).
3. Aplica desconto multi-módulo (`multiModuleDiscountPct`) **somente** quando `modules.length >= 2`, derivados exclusivamente de `plan.modulesJson` (nunca do payload do cliente).
4. Aplica cupom/campanha válida (`discountPercent` ou `discountAmountCents`) — uso único por usuário e contador atômico condicional (`redeemedCount < maxRedemptions`).
5. Aplica saldo disponível de créditos de indicação (`PROMO_CREDIT_CENTS`), calculado dentro de transação `Serializable`.

## 4. Máquina de Estados da Assinatura
Estados suportados (`SubscriptionStatus`):
- `TRIALING` — avaliação gratuita (máximo 1 trial por usuário, verificado de forma serializável em todas as modalidades para impedir empilhamento de trials).
- `PENDING_PAYMENT` — aguardando confirmação do gateway.
- `ACTIVE` — assinatura paga/confirmada com acesso integral.
- `RENEWAL_UPCOMING` — próxima da renovação.
- `PAST_DUE` — pagamento atrasado (antes de suspensão).
- `GRACE_PERIOD` — período de tolerância (5 dias após atraso de assinatura ativa).
- `SUSPENDED` — suspensa após expirar tolerância ou estorno (`REFUNDED`).
- `CANCELLED` — cancelada (com sincronização de cancelamento junto ao gateway).
- `EXPIRED` — expirada.

As transições permitidas são validadas por `canTransitionSubscriptionStatus()`.

## 5. Upgrade, Downgrade e Pró-rata
- Permitido apenas para assinaturas `ACTIVE` ou `RENEWAL_UPCOMING` e modalidades compatíveis (mesmo `profileType` ou destino `MULTI`).
- **Upgrade pago (`proratedDeltaCents > 0`):** gera uma fatura proporcional `PENDING` vinculada à assinatura e **mantém o plano atual ativo** até que o webhook confirme `PAID`. Somente então o plano, ciclo e preço snapshot são atualizados.
- **Downgrade / diferença zero:** aplicado imediatamente com avisos claros caso a utilização atual exceda o novo limite (sem excluir dados).

## 6. Cancelamento e Reativação
- **Cancelamento:** aciona `gateway.cancelSubscription()` antes de marcar `CANCELLED` localmente, evitando cobranças recorrentes indevidas após saída do usuário.
- **Reativação:** para planos pagos (`priceCentsSnapshot > 0`), recria cobrança e gera fatura `PENDING` real no gateway em modo `PENDING_PAYMENT`.

## 7. Créditos e Programa de Indicações
- Autoindicação bloqueada por `userId` e e-mail (case-insensitive).
- Atribuição tardia após já existir fatura `PAID` é bloqueada (`REFERRAL_AFTER_PAYMENT_FORBIDDEN`).
- Recompensa concedida somente após confirmação real de fatura com `netAmountCents > 0`, respeitando `maxRewardsPerReferrer` em transação `Serializable`.
- Estorno (`REFUNDED`) só reverte a recompensa quando `triggerInvoiceId === invoice.id` (fatura que originou o prêmio).
- Checkouts `PENDING_PAYMENT` cancelados/expirados sem fatura paga **não** prendem créditos de indicação do usuário.

## 8. Métricas Financeiras (SaaS)
Calculadas exclusivamente a partir de registros reais em `calculateSaaSRevenueMetrics()`:
- **MRR:** soma mensalizada das assinaturas ativas (`YEARLY / 12`).
- **ARR:** `MRR * 12`.
- **Churn Rate:** cancelamentos no período / base ativa no início do período.
- **Conversão de Trial:** trials convertidos / trials iniciados.
- **Exportação CSV:** protegida contra formula injection (`/^[\s]*[=+\-@\t\r|]/`).
- **Nota fiscal:** comprovantes exibem aviso explícito de que emissão de NF-e requer integração fiscal dedicada (nenhuma NF-e fictícia é gerada).
