import { recordAuditLog } from "@/lib/audit";
import { db } from "@/lib/db";
import { createNotification } from "@/modules/notifications/service";
import { HttpError } from "@/modules/tenant/guard";

/**
 * Gestão financeira DA CONSULTORIA do profissional (totalmente separada da assinatura SaaS).
 * Não intermedia pagamentos de alunos nesta etapa.
 */

function assertSafeOptionalUrl(url: string | null | undefined) {
  if (!url) return;
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol !== "https:") throw new Error("invalid");
  } catch {
    throw new HttpError(400, "INVALID_URL", "Informe uma URL HTTPS válida.");
  }
}

export async function createConsultingPlan(
  ownerUserId: string,
  input: {
    name: string;
    description?: string | null;
    modality: string;
    amountCents: number;
    billingCycle: string;
    sessionsCount?: number | null;
    renewalTerms?: string | null;
    pixKey?: string | null;
    paymentUrl?: string | null;
  },
) {
  assertSafeOptionalUrl(input.paymentUrl);
  return db.consultingPlan.create({
    data: {
      ownerUserId,
      name: input.name.trim().slice(0, 120),
      description: input.description?.trim() || null,
      modality: input.modality,
      amountCents: Math.max(0, Math.round(input.amountCents)),
      billingCycle: input.billingCycle,
      sessionsCount: input.sessionsCount ?? null,
      renewalTerms: input.renewalTerms?.trim() || null,
      pixKey: input.pixKey?.trim() || null,
      paymentUrl: input.paymentUrl?.trim() || null,
    },
  });
}

export async function listConsultingPlans(ownerUserId: string) {
  return db.consultingPlan.findMany({
    where: { ownerUserId },
    orderBy: { createdAt: "desc" },
  });
}

export async function createConsultingContract(
  professionalUserId: string,
  input: {
    planId: string;
    studentUserId: string;
    dueDayOfMonth?: number;
    amountCents?: number;
    notes?: string | null;
    invoiceCount?:number;
    renewalReminderDays?:number;
    startsOn?:string;
    reminderDays?:number[];
    generateFirstInvoice?: boolean;
  },
) {
  const plan = await db.consultingPlan.findUnique({ where: { id: input.planId } });
  if (!plan || plan.ownerUserId !== professionalUserId) {
    throw new HttpError(403, "FORBIDDEN_PLAN", "Plano de consultoria não encontrado.");
  }

  // H-04: exige vínculo profissional ativo com o aluno/paciente antes de gerar contratos/cobranças
  const [proUser, stuUser] = await Promise.all([
    db.user.findUnique({
      where: { id: professionalUserId },
      include: {
        trainerProfile: { select: { id: true } },
        nutritionistProfile: { select: { id: true } },
      },
    }),
    db.user.findUnique({
      where: { id: input.studentUserId },
      include: { studentProfile: { select: { id: true } } },
    }),
  ]);
  if (!stuUser?.studentProfile) {
    throw new HttpError(404, "STUDENT_NOT_FOUND", "Aluno/paciente não encontrado.");
  }
  const [tLink, nLink] = await Promise.all([
    proUser?.trainerProfile
      ? db.trainerStudent.findFirst({
          where: { trainerId: proUser.trainerProfile.id, studentId: stuUser.studentProfile.id, status: "ACTIVE" },
          select: { id: true },
        })
      : null,
    proUser?.nutritionistProfile
      ? db.nutritionistPatient.findFirst({
          where: { nutritionistId: proUser.nutritionistProfile.id, studentId: stuUser.studentProfile.id, status: "ACTIVE" },
          select: { id: true },
        })
      : null,
  ]);
  if (!tLink && !nLink) {
    throw new HttpError(
      403,
      "NO_ACTIVE_LINK",
      "Você só pode criar contratos de consultoria para alunos/pacientes vinculados a você.",
    );
  }

  const amountCents = input.amountCents !== undefined ? Math.max(0, Math.round(input.amountCents)) : plan.amountCents;
  const dueDay = Math.max(1, Math.min(28, input.dueDayOfMonth ?? 5));

  const months=({MONTHLY:1,QUARTERLY:3,SEMIANNUAL:6,ANNUAL:12,SINGLE:0} as Record<string,number>)[plan.billingCycle];
  const count=input.invoiceCount??1;
  if(months===undefined||(!months&&count!==1)||!Number.isInteger(count)||count<1||count>24)
    throw new HttpError(400,"CYCLE","Confira a periodicidade e a quantidade de cobranças.");
  const start = new Date(input.startsOn??new Date().toLocaleDateString("sv-SE",{timeZone:"America/Sao_Paulo"}));
  const dueAt=(index:number)=>new Date(Date.UTC(start.getUTCFullYear(),start.getUTCMonth()+(start.getUTCDate()>dueDay?1:0)+index*months,dueDay));
  const endsAt=months&&input.generateFirstInvoice!==false?dueAt(count):null;
  return db.$transaction(async tx=>{
  const contract = await tx.consultingContract.create({
    data: {
      planId: plan.id,
      startsAt:start,endsAt,
      professionalUserId,
      studentUserId: input.studentUserId,
      amountCents,
      dueDayOfMonth: dueDay,
      notes: input.notes?.trim() || null,
      status: "ACTIVE",
    },
    include: {
      plan: true,
      student: { select: { id: true, name: true, email: true } },
    },
  });

  if (input.generateFirstInvoice !== false) {
    for(let index=0;index<count;index++){
    const dueDate=dueAt(index);
    const inv = await tx.consultingInvoice.create({
      data:{contractId:contract.id,dueDate,amountCents,status:"UPCOMING",paymentSource:"MANUAL"}
    });
    const reminders=[...new Set(input.reminderDays??[-3,0,3])].map(day=>({
      userId:input.studentUserId,type:"CONSULTING_DUE_REMINDER" as const,
      title:"Acompanhamento",body:"Há uma atualização da sua consultoria no ApexFit.",
      linkUrl:"/app/consultoria",scheduledFor:new Date(dueDate.getTime()+day*86400000+12*3600000),
      dedupeKey:"consulting-due:"+inv.id+":"+day
    })).filter(r=>r.scheduledFor.getTime()>Date.now());
    if(reminders.length) await tx.scheduledNotification.createMany({data:reminders});
    }
    if(endsAt&&input.renewalReminderDays!=null){
      const scheduledFor=new Date(endsAt.getTime()-input.renewalReminderDays*86400000+12*3600000);
      if(scheduledFor>new Date())await tx.scheduledNotification.create({data:{
        userId:input.studentUserId,type:"CONSULTING_DUE_REMINDER",scheduledFor,
        dedupeKey:"consulting-renewal:"+contract.id,title:"Acompanhamento",
        body:"Seu próximo ciclo de acompanhamento está chegando.",linkUrl:"/app/consultoria"
      }});
    }
  }

  return contract;
  });
}

export async function listConsultingContracts(professionalUserId: string) {
  return db.consultingContract.findMany({
    where: { professionalUserId },
    include: {
      plan: true,
      student: { select: { id: true, name: true, email: true } },
      invoices: { orderBy: { dueDate: "desc" }, take: 12 },
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function attachConsultingProof(
  studentUserId: string,
  invoiceId: string,
  proofUrl: string,
) {
  assertSafeOptionalUrl(proofUrl);
  const inv = await db.consultingInvoice.findUnique({
    where: { id: invoiceId },
    include: { contract: true },
  });
  if (!inv || inv.contract.studentUserId !== studentUserId) {
    throw new HttpError(403, "FORBIDDEN_INVOICE", "Mensalidade não encontrada.");
  }
  if (["PAID","CANCELLED"].includes(inv.status)) throw new HttpError(409,"CLOSED","Mensalidade encerrada.");
  // Comprovante enviado NUNCA confirma automaticamente o pagamento
  return db.consultingInvoice.update({
    where: { id: invoiceId,updatedAt:inv.updatedAt },
    data: {
      receiptProofUrl: proofUrl.trim(),
      proofApproved: false,
      status: inv.status === "UPCOMING" ? "PENDING" : inv.status,
    },
  });
}

export async function updateConsultingInvoiceStatus(
  professionalUserId: string,
  input: {
    invoiceId: string;
    status: "UPCOMING" | "PENDING" | "PAID" | "OVERDUE" | "CANCELLED" | "PARTIALLY_PAID";
    notifyStudent?:boolean;
    paidAmountCents?: number;
    paymentSource?: "MANUAL" | "EXTERNAL_CONFIRMED";
    notes?: string | null;
  },
) {
  const inv = await db.consultingInvoice.findUnique({
    where: { id: input.invoiceId },
    include: { contract: true },
  });
  if (!inv || inv.contract.professionalUserId !== professionalUserId) {
    throw new HttpError(403, "FORBIDDEN_INVOICE", "Mensalidade não encontrada.");
  }
  // M-06: impede reativar mensalidade cancelada como paga diretamente
  if (inv.status === "CANCELLED" && input.status !== "CANCELLED") {
    throw new HttpError(400, "INVALID_STATUS_TRANSITION", "Mensalidade cancelada não pode ser alterada para outro status.");
  }

  const paidAmount =
    input.status === "PAID"
      ? (input.paidAmountCents ?? inv.amountCents)
      : input.status === "PARTIALLY_PAID"
        ? Math.max(0, Math.min(inv.amountCents, input.paidAmountCents ?? 0))
        : inv.paidAmountCents;

  if(inv.status==="PAID" || paidAmount<inv.paidAmountCents ||
     (paidAmount>0 && !["PAID","PARTIALLY_PAID"].includes(input.status)) ||
     (input.status==="PAID" && paidAmount!==inv.amountCents) ||
     (input.status==="PARTIALLY_PAID" && !(paidAmount>0 && paidAmount<inv.amountCents)))
    throw new HttpError(409,"INVALID_PAYMENT","Revise o total acumulado e o estado da mensalidade.");
  const updated=await db.$transaction(async tx=>{
  const claimed = await tx.consultingInvoice.updateMany({
    where: { id: inv.id, status: inv.status, updatedAt:inv.updatedAt },
    data: {
      status: input.status,
      paidAmountCents: paidAmount,
      paymentSource: input.paymentSource ?? inv.paymentSource,
      proofApproved: input.status === "PAID" ? true : inv.proofApproved,
      paidAt: input.status === "PAID" ? new Date() : inv.paidAt,
      ...(input.notes !== undefined ? { notes: input.notes?.trim() || null } : {}),
    },
  });
  if (claimed.count !== 1) {
    throw new HttpError(409, "CONCURRENT_UPDATE", "Esta mensalidade foi atualizada simultaneamente.");
  }


  if(["PAID","CANCELLED"].includes(input.status)) await tx.scheduledNotification.updateMany({
    where:{userId:inv.contract.studentUserId,status:"PENDING",dedupeKey:{startsWith:"consulting-due:"+inv.id+":"}},
    data:{status:"CANCELLED"}
  });
  return tx.consultingInvoice.findUniqueOrThrow({where:{id:inv.id}});
  });
  if (input.status === "PAID" && input.notifyStudent!==false) {
    await createNotification({
      userId: inv.contract.studentUserId,
      type: "CONSULTING_PAYMENT_CONFIRMED",
      title: "Acompanhamento",
      body: "Seu profissional confirmou o registro da sua consultoria.",
      linkUrl: "/app/consultoria",
      dedupeKey: `consulting-paid:${inv.id}`,
    }).catch(() => {});
  }

  await recordAuditLog({
    actorUserId: professionalUserId,
    action: "CONSULTING_INVOICE_UPDATED",
    entityType: "ConsultingInvoice",
    entityId: inv.id,
    metadata: { status: input.status, paymentSource: updated.paymentSource },
  });

  return updated;
}

export async function getConsultingDashboard(professionalUserId: string) {
  const invoices = await db.consultingInvoice.findMany({
    where: { contract: { professionalUserId } },
    include: {
      contract: {
        include: {
          plan: { select: { name: true, modality: true } },
          student: { select: { id: true, name: true, email: true } },
        },
      },
    },
    orderBy: { dueDate: "desc" },

  });

  let totalReceivableCents = 0;
  let receivedManualCents = 0;
  let receivedExternalCents = 0;
  let pendingCount = 0;
  let overdueCount = 0;

  const now = new Date(new Date().toLocaleDateString("sv-SE",{timeZone:"America/Sao_Paulo"}));
  const in7Days = new Date(now.getTime() + 7 * 86400_000);

  const upcomingRenewals=await db.consultingContract.count({where:{professionalUserId,status:"ACTIVE",endsAt:{gte:now,lte:in7Days}}});
  for (const inv of invoices) {
    if (inv.status === "PAID" || inv.status === "PARTIALLY_PAID") {
      if (inv.paymentSource === "EXTERNAL_CONFIRMED") {
        receivedExternalCents += inv.paidAmountCents;
      } else {
        receivedManualCents += inv.paidAmountCents;
      }
    }
    if (inv.status === "UPCOMING" || inv.status === "PENDING" || inv.status === "OVERDUE" || inv.status === "PARTIALLY_PAID") {
      totalReceivableCents += Math.max(0, inv.amountCents - inv.paidAmountCents);
    }
    if(["PENDING","UPCOMING"].includes(inv.status) && inv.dueDate < now) inv.status="OVERDUE";
    if (inv.status === "PENDING") pendingCount++;
    if (inv.status === "OVERDUE" || (inv.status==="PARTIALLY_PAID" && inv.dueDate<now)) overdueCount++;
  }

  return {
    summary: {
      totalReceivableCents,
      receivedManualCents,
      receivedExternalCents,
      totalReceivedCents: receivedManualCents + receivedExternalCents,
      pendingCount,
      overdueCount,
      upcomingRenewals,
    },
    invoices,
    notice:
      "Valores da consultoria são geridos diretamente pelo profissional — sem intermediação financeira da plataforma e sem bloquear histórico do aluno.",
  };
}
