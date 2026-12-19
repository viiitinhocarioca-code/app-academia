import crypto from "node:crypto";
import type {
  BillingCycle,
  GatewayProvider,
  InvoiceStatus,
  PaymentMethodType,
} from "@/generated/prisma/client";
import { HttpError } from "@/modules/tenant/guard";

export interface GatewayCustomerInput {
  userId: string;
  name: string;
  email: string;
  cpfCnpj?: string | null;
}

export interface GatewaySubscriptionInput {
  customerId: string;
  billingCycle: BillingCycle;
  paymentMethod: PaymentMethodType;
  amountCents: number;
  description: string;
  nextDueDate: string; // YYYY-MM-DD
  externalReference: string;
}

export interface GatewaySubscriptionResult {
  provider: GatewayProvider;
  gatewaySubscriptionId: string;
  gatewayInvoiceId: string | null;
  receiptUrl: string | null;
  sandboxPayload: Record<string, unknown> | null;
}

export interface NormalizedWebhookEvent {
  externalEventId: string;
  eventType: string;
  gatewaySubscriptionId: string | null;
  gatewayInvoiceId: string | null;
  invoiceStatus: InvoiceStatus | null;
  paidAt: Date | null;
  refundedAt: Date | null;
}

export interface PaymentGatewayAdapter {
  readonly provider: GatewayProvider;
  readonly isSandbox: boolean;
  createCustomer(input: GatewayCustomerInput): Promise<{ customerId: string }>;
  createSubscription(input: GatewaySubscriptionInput): Promise<GatewaySubscriptionResult>;
  cancelSubscription(gatewaySubscriptionId: string): Promise<void>;
  verifyWebhookAuth(headerToken: string | null): boolean;
  normalizeWebhookEvent(payload: Record<string, unknown>): NormalizedWebhookEvent;
}

function constantTimeEquals(a: string, b: string): boolean {
  const hashA = crypto.createHash("sha256").update(a).digest();
  const hashB = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

/**
 * Adaptador oficial para Asaas API v3.
 * Por segurança, utiliza SANDBOX por padrão; URL de produção exige
 * simultaneamente ASAAS_ENV="production" e BILLING_LIVE_ENABLED="true".
 */
export class AsaasGatewayAdapter implements PaymentGatewayAdapter {
  readonly provider: GatewayProvider = "ASAAS";
  readonly isSandbox: boolean;
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly webhookToken: string;

  constructor() {
    const liveAllowed =
      process.env.ASAAS_ENV === "production" &&
      process.env.BILLING_LIVE_ENABLED === "true";
    this.isSandbox = !liveAllowed;
    this.baseUrl = liveAllowed
      ? "https://api.asaas.com/v3"
      : "https://sandbox.asaas.com/api/v3";
    this.apiKey = process.env.ASAAS_API_KEY ?? "";
    this.webhookToken = process.env.ASAAS_WEBHOOK_TOKEN ?? "";
  }

  private async request<T>(endpoint: string, init: RequestInit): Promise<T> {
    if (!this.apiKey) {
      throw new HttpError(
        503,
        "GATEWAY_NOT_CONFIGURED",
        "Chave ASAAS_API_KEY não configurada para o ambiente de homologação.",
      );
    }
    const res = await fetch(`${this.baseUrl}${endpoint}`, {
      ...init,
      signal: init.signal ?? AbortSignal.timeout(10_000),
      headers: {
        "Content-Type": "application/json",
        access_token: this.apiKey,
        ...(init.headers ?? {}),
      },
    });
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      const msg =
        Array.isArray(json.errors) && json.errors[0]
          ? String((json.errors[0] as { description?: string }).description ?? "Erro no gateway.")
          : `Erro Asaas HTTP ${res.status}`;
      throw new HttpError(502, "GATEWAY_ERROR", msg);
    }
    return json as T;
  }

  async createCustomer(input: GatewayCustomerInput): Promise<{ customerId: string }> {
    const data = await this.request<{ id: string }>("/customers", {
      method: "POST",
      body: JSON.stringify({
        name: input.name,
        email: input.email,
        cpfCnpj: input.cpfCnpj || undefined,
        externalReference: input.userId,
      }),
    });
    return { customerId: data.id };
  }

  async createSubscription(
    input: GatewaySubscriptionInput,
  ): Promise<GatewaySubscriptionResult> {
    const cycle = input.billingCycle === "YEARLY" ? "YEARLY" : "MONTHLY";
    const data = await this.request<{ id: string }>("/subscriptions", {
      method: "POST",
      body: JSON.stringify({
        customer: input.customerId,
        billingType: input.paymentMethod,
        nextDueDate: input.nextDueDate,
        value: Number((input.amountCents / 100).toFixed(2)),
        cycle,
        description: input.description,
        externalReference: input.externalReference,
      }),
    });
    return {
      provider: "ASAAS",
      gatewaySubscriptionId: data.id,
      gatewayInvoiceId: null,
      receiptUrl: null,
      sandboxPayload: this.isSandbox ? { mode: "ASAAS_SANDBOX" } : null,
    };
  }

  async cancelSubscription(gatewaySubscriptionId: string): Promise<void> {
    await this.request(`/subscriptions/${encodeURIComponent(gatewaySubscriptionId)}`, {
      method: "DELETE",
    });
  }

  verifyWebhookAuth(headerToken: string | null): boolean {
    if (!this.webhookToken || !headerToken) return false;
    return constantTimeEquals(headerToken.trim(), this.webhookToken.trim());
  }

  normalizeWebhookEvent(payload: Record<string, unknown>): NormalizedWebhookEvent {
    const eventType = String(payload.event ?? "UNKNOWN");
    const payment = (payload.payment ?? {}) as Record<string, unknown>;
    const subscription = (payload.subscription ?? {}) as Record<string, unknown>;
    const fallbackEntityId = payment.id ?? subscription.id;
    if (!payload.id && !fallbackEntityId) {
      throw new HttpError(
        400,
        "INVALID_WEBHOOK_EVENT",
        "Evento de webhook sem identificador determinístico (id, payment.id ou subscription.id).",
      );
    }
    const externalEventId = String(
      payload.id ?? `${eventType}:${String(fallbackEntityId)}`,
    );

    let invoiceStatus: InvoiceStatus | null = null;
    let paidAt: Date | null = null;
    let refundedAt: Date | null = null;

    if (eventType === "PAYMENT_RECEIVED" || eventType === "PAYMENT_CONFIRMED") {
      invoiceStatus = "PAID";
      paidAt = payment.paymentDate ? new Date(String(payment.paymentDate)) : new Date();
    } else if (eventType === "PAYMENT_OVERDUE") {
      invoiceStatus = "OVERDUE";
    } else if (
      eventType === "PAYMENT_REFUNDED" ||
      eventType === "PAYMENT_CHARGEBACK_REQUESTED"
    ) {
      invoiceStatus = "REFUNDED";
      refundedAt = new Date();
    } else if (eventType === "PAYMENT_DELETED") {
      invoiceStatus = "CANCELLED";
    } else if (eventType === "PAYMENT_FAILED" || eventType === "PAYMENT_REPROVED_BY_RISK_ANALYSIS") {
      invoiceStatus = "FAILED";
    }

    return {
      externalEventId,
      eventType,
      gatewaySubscriptionId: payment.subscription
        ? String(payment.subscription)
        : subscription.id
          ? String(subscription.id)
          : null,
      gatewayInvoiceId: payment.id ? String(payment.id) : null,
      invoiceStatus,
      paidAt,
      refundedAt,
    };
  }
}

/**
 * Adaptador explícito de homologação local (sem cobranças reais).
 * Bloqueado caso BILLING_LIVE_ENABLED="true" em produção.
 */
export class SandboxLocalGatewayAdapter implements PaymentGatewayAdapter {
  readonly provider: GatewayProvider = "SANDBOX_LOCAL";
  readonly isSandbox = true;

  private assertNotLiveProduction() {
    if (
      process.env.NODE_ENV === "production" &&
      process.env.BILLING_LIVE_ENABLED === "true"
    ) {
      throw new HttpError(
        500,
        "SANDBOX_FORBIDDEN_IN_LIVE_PROD",
        "Adaptador local de homologação não pode ser usado com cobranças reais ativas.",
      );
    }
  }

  async createCustomer(input: GatewayCustomerInput): Promise<{ customerId: string }> {
    this.assertNotLiveProduction();
    return { customerId: `sbx_cus_${input.userId.slice(0, 12)}` };
  }

  async createSubscription(
    input: GatewaySubscriptionInput,
  ): Promise<GatewaySubscriptionResult> {
    this.assertNotLiveProduction();
    const subId = `sbx_sub_${crypto.randomBytes(6).toString("hex")}`;
    const invId = `sbx_inv_${crypto.randomBytes(6).toString("hex")}`;
    return {
      provider: "SANDBOX_LOCAL",
      gatewaySubscriptionId: subId,
      gatewayInvoiceId: invId,
      receiptUrl: null,
      sandboxPayload: {
        notice: "AMBIENTE DE HOMOLOGAÇÃO — Nenhuma cobrança real foi gerada.",
        paymentMethod: input.paymentMethod,
        amountBrl: (input.amountCents / 100).toFixed(2),
        dueDate: input.nextDueDate,
        pixCopyPasteDemo:
          input.paymentMethod === "PIX"
            ? `HOMOLOGACAO-PIX-${invId.toUpperCase()}`
            : null,
      },
    };
  }

  async cancelSubscription(): Promise<void> {
    this.assertNotLiveProduction();
  }

  verifyWebhookAuth(headerToken: string | null): boolean {
    this.assertNotLiveProduction();
    if (
      process.env.NODE_ENV === "production" &&
      process.env.ALLOW_SANDBOX_WEBHOOKS !== "true"
    ) {
      return false;
    }
    const expected = process.env.ASAAS_WEBHOOK_TOKEN;
    if (!expected || !headerToken) return false;
    return constantTimeEquals(headerToken.trim(), expected.trim());
  }

  normalizeWebhookEvent(payload: Record<string, unknown>): NormalizedWebhookEvent {
    return new AsaasGatewayAdapter().normalizeWebhookEvent(payload);
  }
}

export function getPaymentGatewayAdapter(): PaymentGatewayAdapter {
  const configured = (process.env.PAYMENT_GATEWAY ?? "SANDBOX_LOCAL").toUpperCase();
  if (configured === "ASAAS") {
    if (!process.env.ASAAS_API_KEY) {
      throw new HttpError(
        503,
        "GATEWAY_NOT_CONFIGURED",
        "PAYMENT_GATEWAY=ASAAS configurado sem ASAAS_API_KEY.",
      );
    }
    return new AsaasGatewayAdapter();
  }
  return new SandboxLocalGatewayAdapter();
}
