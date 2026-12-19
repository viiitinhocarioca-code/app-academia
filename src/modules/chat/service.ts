import { db } from "@/lib/db";
import { createNotification } from "@/modules/notifications/service";
import { HttpError } from "@/modules/tenant/guard";

function sortPair(u1: string, u2: string): [string, string] {
  return u1 < u2 ? [u1, u2] : [u2, u1];
}

async function assertAllowedChatPair(initiatorUserId: string, targetUserId: string) {
  if (initiatorUserId === targetUserId) {
    throw new HttpError(400, "INVALID_RECIPIENT", "Não é possível iniciar conversa consigo mesmo.");
  }

  const [initiator, target] = await Promise.all([
    db.user.findUnique({
      where: { id: initiatorUserId },
      include: {
        trainerProfile: { select: { id: true, approvalStatus: true } },
        nutritionistProfile: { select: { id: true, approvalStatus: true } },
        merchantProfile: { select: { id: true } },
        studentProfile: { select: { id: true } },
      },
    }),
    db.user.findUnique({
      where: { id: targetUserId },
      include: {
        trainerProfile: { select: { id: true, approvalStatus: true } },
        nutritionistProfile: { select: { id: true, approvalStatus: true } },
        studentProfile: { select: { id: true } },
      },
    }),
  ]);

  if (!initiator || !target) {
    throw new HttpError(404, "USER_NOT_FOUND", "Destinatário não encontrado.");
  }

  // Bloqueio estrito: lojistas NÃO podem enviar mensagens privadas indiscriminadas para alunos
  const isMerchantOnly =
    Boolean(initiator.merchantProfile) &&
    initiator.trainerProfile?.approvalStatus !== "APPROVED" &&
    initiator.nutritionistProfile?.approvalStatus !== "APPROVED" &&
    initiator.role !== "ADMIN";
  if (isMerchantOnly && target.studentProfile) {
    throw new HttpError(
      403,
      "MERCHANT_DM_FORBIDDEN",
      "Lojistas não podem iniciar conversas privadas com alunos.",
    );
  }

  // Admin pode responder suporte; fora isso exige vínculo ativo Personal/Nutricionista <-> Aluno
  if (initiator.role === "ADMIN" || target.role === "ADMIN") {
    return { contextType: "SUPPORT" };
  }

  const trainerStudentPairs = [
    { t: initiator.trainerProfile?.id, s: target.studentProfile?.id },
    { t: target.trainerProfile?.id, s: initiator.studentProfile?.id },
  ].filter((p) => p.t && p.s);

  for (const p of trainerStudentPairs) {
    const link = await db.trainerStudent.findUnique({
      where: { trainerId_studentId: { trainerId: p.t!, studentId: p.s! } },
    });
    if (link && link.status !== "ARCHIVED") {
      return { contextType: "STUDENT" };
    }
  }

  const nutriPatientPairs = [
    { n: initiator.nutritionistProfile?.id, s: target.studentProfile?.id },
    { n: target.nutritionistProfile?.id, s: initiator.studentProfile?.id },
  ].filter((p) => p.n && p.s);

  for (const p of nutriPatientPairs) {
    const link = await db.nutritionistPatient.findUnique({
      where: { nutritionistId_studentId: { nutritionistId: p.n!, studentId: p.s! } },
    });
    if (link && link.status !== "ARCHIVED") {
      return { contextType: "PATIENT" };
    }
  }

  throw new HttpError(
    403,
    "NO_ACTIVE_LINK",
    "O chat privado só é permitido entre alunos e profissionais vinculados.",
  );
}

export async function getOrCreateConversation(
  initiatorUserId: string,
  targetUserId: string,
) {
  const { contextType } = await assertAllowedChatPair(initiatorUserId, targetUserId);
  const [userAId, userBId] = sortPair(initiatorUserId, targetUserId);

  return db.chatConversation.upsert({
    where: { userAId_userBId: { userAId, userBId } },
    update: {},
    create: { userAId, userBId, contextType },
  });
}

export async function listChatConversations(
  userId: string,
  filter?: "ALL" | "UNREAD" | "STUDENT" | "PATIENT" | "LEAD",
) {
  const convs = await db.chatConversation.findMany({
    where: {
      OR: [{ userAId: userId }, { userBId: userId }],
      ...(filter && filter !== "ALL" && filter !== "UNREAD"
        ? { contextType: filter }
        : {}),
    },
    include: {
      userA: { select: { id: true, name: true, role: true } },
      userB: { select: { id: true, name: true, role: true } },
      messages: {
        orderBy: { createdAt: "desc" },
        take: 1,
      },
      _count: {
        select: {
          messages: { where: { senderId: { not: userId }, readAt: null } },
        },
      },
    },
    orderBy: [{ lastMessageAt: "desc" }, { createdAt: "desc" }],
  });

  const mapped = convs.map((c) => {
    const other = c.userAId === userId ? c.userB : c.userA;
    return {
      id: c.id,
      contextType: c.contextType,
      isClosed: c.isClosed,
      blockedById: c.blockedById,
      otherUser: other,
      lastMessage: c.messages[0] ?? null,
      unreadCount: c._count.messages,
      lastMessageAt: c.lastMessageAt?.toISOString() ?? c.createdAt.toISOString(),
    };
  });

  if (filter === "UNREAD") {
    return mapped.filter((c) => c.unreadCount > 0);
  }
  return mapped;
}

export async function listConversationMessages(userId: string, conversationId: string) {
  const conv = await db.chatConversation.findUnique({ where: { id: conversationId } });
  if (!conv || (conv.userAId !== userId && conv.userBId !== userId)) {
    throw new HttpError(403, "FORBIDDEN_CONVERSATION", "Conversa não encontrada.");
  }

  await db.chatMessage.updateMany({
    where: { conversationId, senderId: { not: userId }, readAt: null },
    data: { readAt: new Date() },
  });

  const messages = await db.chatMessage.findMany({
    where: { conversationId },
    orderBy: { createdAt: "asc" },
    take: 120,
    include: { sender: { select: { id: true, name: true } } },
  });

  return { conversation: conv, messages };
}

export async function sendChatMessage(params: {
  senderUserId: string;
  conversationId: string;
  body: string;
  attachmentUrl?: string | null;
}) {
  const conv = await db.chatConversation.findUnique({
    where: { id: params.conversationId },
  });
  if (!conv || (conv.userAId !== params.senderUserId && conv.userBId !== params.senderUserId)) {
    throw new HttpError(403, "FORBIDDEN_CONVERSATION", "Conversa não encontrada.");
  }
  if (conv.blockedById) {
    throw new HttpError(403, "CONVERSATION_BLOCKED", "Esta conversa está bloqueada.");
  }
  if (conv.isClosed) {
    throw new HttpError(403, "CONVERSATION_CLOSED", "Esta conversa foi encerrada.");
  }

  // M-09: revalida vínculo ativo a cada envio (exceto suporte administrativo)
  if (conv.contextType !== "SUPPORT") {
    const recipientIdCheck = conv.userAId === params.senderUserId ? conv.userBId : conv.userAId;
    await assertAllowedChatPair(params.senderUserId, recipientIdCheck);
  }

  if (params.attachmentUrl) {
    const u = params.attachmentUrl.trim();
    const safeLocal = u.startsWith("/uploads/") && !u.includes("..") && !u.includes("\\");
    let safeHttps = false;
    if (!safeLocal) {
      try {
        safeHttps = new URL(u).protocol === "https:";
      } catch {
        safeHttps = false;
      }
    }
    if (!safeLocal && !safeHttps) {
      throw new HttpError(400, "INVALID_ATTACHMENT_URL", "Anexo inválido.");
    }
  }

  const recipientId = conv.userAId === params.senderUserId ? conv.userBId : conv.userAId;
  const now = new Date();
  const msg = await db.$transaction(async (tx) => {
    const created = await tx.chatMessage.create({
      data: {
        conversationId: conv.id,
        senderId: params.senderUserId,
        body: params.body.trim().slice(0, 2000),
        attachmentUrl: params.attachmentUrl?.trim() || null,
      },
      include: { sender: { select: { id: true, name: true } } },
    });
    await tx.chatConversation.update({
      where: { id: conv.id },
      data: { lastMessageAt: now },
    });
    return created;
  });

  await createNotification({
    userId: recipientId,
    type: "CHAT_MESSAGE_RECEIVED",
    title: `Nova mensagem de ${msg.sender.name}`,
    body: msg.body.slice(0, 120),
    linkUrl: "/app/mensagens",
    dedupeKey: `chat:${msg.id}`,
  }).catch(() => {});

  return msg;
}

export async function updateConversationStatus(params: {
  actorUserId: string;
  conversationId: string;
  action: "CLOSE" | "REOPEN" | "BLOCK" | "UNBLOCK";
}) {
  const conv = await db.chatConversation.findUnique({ where: { id: params.conversationId } });
  if (!conv || (conv.userAId !== params.actorUserId && conv.userBId !== params.actorUserId)) {
    throw new HttpError(403, "FORBIDDEN_CONVERSATION", "Conversa não encontrada.");
  }
  if (params.action === "UNBLOCK" && conv.blockedById !== params.actorUserId) {
    throw new HttpError(403, "CANNOT_UNBLOCK", "Apenas quem bloqueou pode desbloquear.");
  }
  // M-09: impede que o usuário bloqueado sobrescreva blockedById para se autodesbloquear
  if (
    params.action === "BLOCK" &&
    conv.blockedById &&
    conv.blockedById !== params.actorUserId
  ) {
    throw new HttpError(
      403,
      "ALREADY_BLOCKED_BY_OTHER",
      "Esta conversa já está bloqueada pela outra parte.",
    );
  }
  return db.chatConversation.update({
    where: { id: conv.id },
    data: {
      ...(params.action === "CLOSE" ? { isClosed: true } : {}),
      ...(params.action === "REOPEN" ? { isClosed: false } : {}),
      ...(params.action === "BLOCK" ? { blockedById: params.actorUserId } : {}),
      ...(params.action === "UNBLOCK" ? { blockedById: null } : {}),
    },
  });
}

export async function reportChatConversation(params: {
  reporterId: string;
  conversationId: string;
  reason: string;
  details?: string | null;
}) {
  const conv = await db.chatConversation.findUnique({ where: { id: params.conversationId } });
  if (!conv || (conv.userAId !== params.reporterId && conv.userBId !== params.reporterId)) {
    throw new HttpError(403, "FORBIDDEN_CONVERSATION", "Conversa não encontrada.");
  }
  return db.chatReport.create({
    data: {
      conversationId: conv.id,
      reporterId: params.reporterId,
      reason: params.reason.trim().slice(0, 120),
      details: params.details?.trim().slice(0, 600) || null,
    },
  });
}

export async function listQuickReplies(userId: string) {
  return db.chatQuickReply.findMany({ where: { userId }, orderBy: { createdAt: "desc" } });
}

export async function createQuickReply(userId: string, title: string, body: string) {
  return db.chatQuickReply.create({
    data: {
      userId,
      title: title.trim().slice(0, 60),
      body: body.trim().slice(0, 600),
    },
  });
}
