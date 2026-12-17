/**
 * Camada de entrega transacional de e-mails via HTTP (Resend API).
 * Em ambiente local/desenvolvimento sem RESEND_API_KEY, registra envio simulado
 * sem expor tokens em respostas de produção nem quebrar fluxos de cadastro/reset.
 */

export interface EmailDeliveryResult {
  delivered: boolean;
  provider: "resend" | "console_dev";
  messageId?: string;
  error?: string;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function getAppBaseUrl(): string {
  return (process.env.APP_URL || "http://localhost:3000").replace(/\/+$/, "");
}

async function sendTransactionalEmail(params: {
  to: string;
  subject: string;
  html: string;
  text: string;
  contextTag: string;
}): Promise<EmailDeliveryResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.MAIL_FROM?.trim() || "ApexFit <no-reply@apexfit.local>";

  if (!apiKey) {
    if (process.env.NODE_ENV === "production") {
      console.warn(
        `[MAILER_DISABLED] RESEND_API_KEY não configurada para envio (${params.contextTag}).`,
      );
    } else {
      console.info(
        `[MAILER_DEV] (${params.contextTag}) Para: ${params.to} | Assunto: ${params.subject}`,
      );
    }
    return {
      delivered: false,
      provider: "console_dev",
      error: "RESEND_API_KEY não configurada.",
    };
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [params.to],
        subject: params.subject,
        html: params.html,
        text: params.text,
      }),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      console.error(`[MAILER_ERROR] HTTP ${res.status}: ${errBody}`);
      return {
        delivered: false,
        provider: "resend",
        error: `Falha no provedor (${res.status}).`,
      };
    }

    const json = (await res.json()) as { id?: string };
    return {
      delivered: true,
      provider: "resend",
      messageId: json.id,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro de rede ao enviar e-mail";
    console.error(`[MAILER_EXCEPTION] ${msg}`);
    return {
      delivered: false,
      provider: "resend",
      error: msg,
    };
  }
}

export async function sendStudentInviteEmail(params: {
  to: string;
  studentName: string;
  trainerName: string;
  token: string;
}): Promise<EmailDeliveryResult> {
  const activationUrl = `${getAppBaseUrl()}/ativar-conta`;
  const safeStudent = escapeHtml(params.studentName);
  const safeTrainer = escapeHtml(params.trainerName);
  const safeToken = escapeHtml(params.token);

  return sendTransactionalEmail({
    to: params.to,
    subject: "Convite ApexFit — Ative sua conta de aluno",
    contextTag: "student_invite",
    text: `Olá ${params.studentName},\n\n${params.trainerName} enviou um convite para você acessar sua ficha de treino no ApexFit.\n\nAcesse: ${activationUrl}\nCódigo de ativação: ${params.token}\n\nEsse convite expira em 7 dias.`,
    html: `<div style="font-family:Inter,Arial,sans-serif;background:#090909;color:#F5F5F5;padding:24px;border-radius:16px">
      <h2 style="margin:0 0 12px;color:#CDFA48;">Bem-vindo ao ApexFit</h2>
      <p style="margin:0 0 12px;">Olá <strong>${safeStudent}</strong>, seu personal trainer <strong>${safeTrainer}</strong> convidou você para acompanhar seus treinos na plataforma.</p>
      <p style="margin:0 0 8px;">Use o código abaixo em <a href="${activationUrl}" style="color:#CDFA48;">${activationUrl}</a>:</p>
      <div style="background:#171717;border:1px solid #333;padding:12px 16px;border-radius:10px;font-family:monospace;font-size:15px;color:#CDFA48;">${safeToken}</div>
      <p style="margin:14px 0 0;font-size:12px;color:#A1A1AA;">O código expira em 7 dias.</p>
    </div>`,
  });
}

export async function sendPasswordResetEmail(params: {
  to: string;
  token: string;
}): Promise<EmailDeliveryResult> {
  const resetUrl = `${getAppBaseUrl()}/recuperar-senha`;
  const safeToken = escapeHtml(params.token);

  return sendTransactionalEmail({
    to: params.to,
    subject: "ApexFit — Redefinição de senha",
    contextTag: "password_reset",
    text: `Você solicitou a redefinição da sua senha no ApexFit.\n\nAcesse: ${resetUrl}\nCódigo de recuperação: ${params.token}\n\nO código é de uso único e expira em 1 hora. Se não foi você, ignore este e-mail.`,
    html: `<div style="font-family:Inter,Arial,sans-serif;background:#090909;color:#F5F5F5;padding:24px;border-radius:16px">
      <h2 style="margin:0 0 12px;color:#CDFA48;">Redefinição de senha</h2>
      <p style="margin:0 0 12px;">Recebemos uma solicitação para redefinir sua senha de acesso ao ApexFit.</p>
      <p style="margin:0 0 8px;">Informe o código abaixo em <a href="${resetUrl}" style="color:#CDFA48;">${resetUrl}</a>:</p>
      <div style="background:#171717;border:1px solid #333;padding:12px 16px;border-radius:10px;font-family:monospace;font-size:15px;color:#CDFA48;">${safeToken}</div>
      <p style="margin:14px 0 0;font-size:12px;color:#A1A1AA;">Código de uso único válido por 1 hora. Se não foi você, ignore esta mensagem.</p>
    </div>`,
  });
}
