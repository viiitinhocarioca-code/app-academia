/**
 * Minha Saúde — Fase 3: cofre de documentos, exames, despesas, viagem, perguntas e relatório.
 * Sem interpretação clínica de exames, sem conversão de unidades, sem IA obrigatória.
 */
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { addDaysToLocalDate, formatLocalDate, normalizeTimezone } from "@/lib/timezone";
import { buildPdfFromStreams, drawText } from "@/modules/body-evolution/pdf-generator";
import { HttpError } from "@/modules/tenant/guard";
import {
  DEFAULT_TRAVEL_CHECKLIST,
  DOCUMENT_CATEGORIES,
  EXAM_INDICATORS,
  EXPENSE_CATEGORIES,
  REPORT_CATEGORIES,
  SITE_LABEL,
  SYMPTOM_CATALOG,
  INTENSITY_LABEL,
  type DocumentCategory,
  type ExamIndicator,
  type ExamInput,
  type ExpenseInput,
  type Intensity,
  type ReportCategory,
  type SiteCode,
  type SymptomCode,
  type TravelCategory,
  type TravelInput,
} from "./contracts";
import { removeHealthDocument, saveHealthDocument, signDocumentToken } from "./document-storage";
import { getHealthEvolution } from "./integrated";
import { scheduledDatesInRange, type ScheduleVersion } from "./rules";

const num = (v: { toString(): string } | null | undefined) => (v == null ? null : Number(v.toString()));

async function clock(studentId: string) {
  const s = await db.studentProfile.findUniqueOrThrow({
    where: { id: studentId },
    select: { timezone: true, user: { select: { name: true } } },
  });
  const timezone = normalizeTimezone(s.timezone);
  return { timezone, today: formatLocalDate(new Date(), timezone), name: s.user.name };
}

async function revision(studentId: string, actorUserId: string, entityType: string, entityId: string, action: string, before: unknown, after: unknown) {
  await db.healthRecordRevision.create({
    data: {
      studentId,
      actorUserId,
      entityType,
      entityId,
      action,
      beforeJson: before ? (JSON.parse(JSON.stringify(before)) as Prisma.InputJsonValue) : undefined,
      afterJson: after ? (JSON.parse(JSON.stringify(after)) as Prisma.InputJsonValue) : undefined,
    },
  });
}

// ─── Cofre de documentos (Tela 10) ───────────────────────────────

function docDTO(d: Prisma.HealthDocumentGetPayload<object>) {
  return {
    id: d.id,
    category: d.category,
    title: d.title,
    description: d.description,
    documentDate: d.documentDate,
    mimeType: d.mimeType,
    sizeBytes: d.sizeBytes,
    treatmentId: d.treatmentId,
    examId: d.examId,
    createdAt: d.createdAt.toISOString(),
  };
}
export type HealthDocumentDTO = ReturnType<typeof docDTO>;

export async function uploadDocument(
  studentId: string,
  userId: string,
  input: { buffer: Buffer; title: string; category: DocumentCategory; documentDate: string | null; description: string | null },
) {
  const title = input.title.trim().slice(0, 120) || "Documento";
  if (!(input.category in DOCUMENT_CATEGORIES)) throw new HttpError(400, "INVALID_CATEGORY", "Categoria inválida.");
  const saved = await saveHealthDocument(studentId, input.buffer);
  try {
    const doc = await db.healthDocument.create({
      data: {
        studentId,
        category: input.category,
        title,
        description: input.description?.slice(0, 500) ?? null,
        documentDate: input.documentDate,
        ...saved,
      },
    });
    await db.healthDocumentAccessLog.create({ data: { documentId: doc.id, studentId, actorUserId: userId, action: "UPLOAD" } });
    return docDTO(doc);
  } catch (error) {
    await removeHealthDocument(saved.storageKey);
    throw error;
  }
}

export async function listDocuments(
  studentId: string,
  opts: { q?: string; category?: string; order?: "recent" | "oldest" | "name" } = {},
) {
  const rows = await db.healthDocument.findMany({
    where: {
      studentId,
      deletedAt: null,
      ...(opts.category && opts.category in DOCUMENT_CATEGORIES ? { category: opts.category } : {}),
      ...(opts.q ? { title: { contains: opts.q.slice(0, 60), mode: "insensitive" as const } } : {}),
    },
    orderBy:
      opts.order === "name"
        ? [{ title: "asc" }]
        : opts.order === "oldest"
          ? [{ createdAt: "asc" }]
          : [{ createdAt: "desc" }],
    take: 200,
  });
  const counts = await db.healthDocument.groupBy({ by: ["category"], where: { studentId, deletedAt: null }, _count: { _all: true } });
  return {
    items: rows.map(docDTO),
    counts: Object.fromEntries(counts.map((c) => [c.category, c._count._all])),
  };
}

async function ownDoc(studentId: string, id: string) {
  const doc = await db.healthDocument.findFirst({ where: { id, studentId, deletedAt: null } });
  if (!doc) throw new HttpError(404, "DOCUMENT_NOT_FOUND", "Documento não encontrado.");
  return doc;
}

export async function updateDocument(
  studentId: string,
  userId: string,
  id: string,
  patch: { title?: string; description?: string | null; category?: string; documentDate?: string | null; treatmentId?: string | null; examId?: string | null },
) {
  const before = await ownDoc(studentId, id);
  if (patch.treatmentId) {
    const ok = await db.medicationTreatment.findFirst({ where: { id: patch.treatmentId, studentId }, select: { id: true } });
    if (!ok) throw new HttpError(404, "TREATMENT_NOT_FOUND", "Tratamento não encontrado.");
  }
  if (patch.examId) {
    const ok = await db.healthExam.findFirst({ where: { id: patch.examId, studentId, deletedAt: null }, select: { id: true } });
    if (!ok) throw new HttpError(404, "EXAM_NOT_FOUND", "Exame não encontrado.");
  }
  const after = await db.healthDocument.update({ where: { id }, data: patch });
  await db.healthDocumentAccessLog.create({ data: { documentId: id, studentId, actorUserId: userId, action: "RENAME" } });
  await revision(studentId, userId, "DOCUMENT", id, "UPDATE", docDTO(before), docDTO(after));
  return docDTO(after);
}

/** Exclusão controlada: marca como excluído, apaga o arquivo e mantém a trilha de acesso. */
export async function deleteDocument(studentId: string, userId: string, id: string) {
  const doc = await ownDoc(studentId, id);
  await db.healthDocument.update({ where: { id }, data: { deletedAt: new Date() } });
  await db.healthDocumentAccessLog.create({ data: { documentId: id, studentId, actorUserId: userId, action: "DELETE" } });
  await revision(studentId, userId, "DOCUMENT", id, "DELETE", docDTO(doc), null);
  await removeHealthDocument(doc.storageKey);
}

export async function documentAccessUrl(studentId: string, userId: string, id: string, download: boolean) {
  await ownDoc(studentId, id);
  const token = signDocumentToken(id, userId);
  return `/api/student/saude/documentos/${id}?t=${encodeURIComponent(token)}${download ? "&download=1" : ""}`;
}

/** Usado pela rota de arquivo depois de validar sessão + token + propriedade. */
export async function getDocumentForServing(studentId: string, userId: string, id: string, action: "VIEW" | "DOWNLOAD") {
  const doc = await ownDoc(studentId, id);
  await db.healthDocumentAccessLog.create({ data: { documentId: id, studentId, actorUserId: userId, action } });
  return doc;
}

export async function logDeniedDocumentAccess(documentId: string, actorUserId: string | null) {
  const doc = await db.healthDocument.findUnique({ where: { id: documentId }, select: { studentId: true } });
  if (!doc) return;
  await db.healthDocumentAccessLog.create({ data: { documentId, studentId: doc.studentId, actorUserId, action: "DENIED" } });
}

// ─── Exames (Tela 09) ────────────────────────────────────────────

function examDTO(e: Prisma.HealthExamGetPayload<{ include: { results: true } }>) {
  return {
    id: e.id,
    name: e.name,
    category: e.category,
    performedOn: e.performedOn,
    laboratory: e.laboratory,
    requestedBy: e.requestedBy,
    notes: e.notes,
    documentId: e.documentId,
    results: e.results.map((r) => ({
      id: r.id,
      indicatorCode: r.indicatorCode,
      name: r.indicatorCode === "CUSTOM" ? r.customName ?? "Indicador" : EXAM_INDICATORS[r.indicatorCode as ExamIndicator]?.name ?? r.indicatorCode,
      valueNumeric: num(r.valueNumeric),
      valueText: r.valueText,
      unit: r.unit,
      referenceText: r.referenceText,
      source: r.source,
    })),
  };
}
export type ExamDTO = ReturnType<typeof examDTO>;

async function assertOwnDocument(studentId: string, documentId: string | null) {
  if (!documentId) return;
  const ok = await db.healthDocument.findFirst({ where: { id: documentId, studentId, deletedAt: null }, select: { id: true } });
  if (!ok) throw new HttpError(404, "DOCUMENT_NOT_FOUND", "Documento não encontrado.");
}

export async function listExams(studentId: string, category?: string) {
  const rows = await db.healthExam.findMany({
    where: { studentId, deletedAt: null, ...(category ? { category } : {}) },
    orderBy: [{ performedOn: "desc" }, { createdAt: "desc" }],
    include: { results: true },
    take: 200,
  });
  return rows.map(examDTO);
}

export async function saveExam(studentId: string, userId: string, input: ExamInput, examId?: string, source: "MANUAL" | "EXTRACTED_CONFIRMED" = "MANUAL") {
  await assertOwnDocument(studentId, input.documentId);
  const before = examId
    ? await db.healthExam.findFirst({ where: { id: examId, studentId, deletedAt: null }, include: { results: true } })
    : null;
  if (examId && !before) throw new HttpError(404, "EXAM_NOT_FOUND", "Exame não encontrado.");
  const saved = await db.$transaction(async (tx) => {
    const data = {
      name: input.name,
      category: input.category,
      performedOn: input.performedOn,
      laboratory: input.laboratory,
      requestedBy: input.requestedBy,
      notes: input.notes,
      documentId: input.documentId,
    };
    const exam = examId
      ? await tx.healthExam.update({ where: { id: examId }, data })
      : await tx.healthExam.create({ data: { studentId, ...data } });
    if (examId) await tx.healthExamResult.deleteMany({ where: { examId } });
    for (const r of input.results) {
      await tx.healthExamResult.create({
        data: {
          examId: exam.id,
          studentId,
          indicatorCode: r.indicatorCode,
          customName: r.indicatorCode === "CUSTOM" ? r.customName : null,
          valueNumeric: r.valueNumeric,
          valueText: r.valueText,
          unit: r.unit,
          referenceText: r.referenceText,
          source,
        },
      });
    }
    if (input.documentId) await tx.healthDocument.update({ where: { id: input.documentId }, data: { examId: exam.id } });
    return tx.healthExam.findUniqueOrThrow({ where: { id: exam.id }, include: { results: true } });
  });
  await revision(studentId, userId, "EXAM", saved.id, examId ? "UPDATE" : "CREATE", before ? examDTO(before) : null, examDTO(saved));
  return examDTO(saved);
}

export async function deleteExam(studentId: string, userId: string, examId: string) {
  const before = await db.healthExam.findFirst({ where: { id: examId, studentId, deletedAt: null }, include: { results: true } });
  if (!before) throw new HttpError(404, "EXAM_NOT_FOUND", "Exame não encontrado.");
  await db.healthExam.update({ where: { id: examId }, data: { deletedAt: new Date() } });
  await revision(studentId, userId, "EXAM", examId, "DELETE", examDTO(before), null);
}

/**
 * Série histórica de um indicador. Só reúne resultados numéricos com a MESMA unidade;
 * unidades diferentes ficam em séries separadas (sem conversão).
 */
export async function examSeries(studentId: string, indicatorCode: string, customName?: string) {
  const rows = await db.healthExamResult.findMany({
    where: {
      studentId,
      indicatorCode,
      ...(indicatorCode === "CUSTOM" && customName ? { customName } : {}),
      valueNumeric: { not: null },
      exam: { deletedAt: null },
    },
    include: { exam: { select: { performedOn: true, laboratory: true, id: true } } },
  });
  const byUnit = new Map<string, Array<{ date: string; value: number; laboratory: string | null; referenceText: string | null; examId: string }>>();
  for (const r of rows) {
    const unit = (r.unit ?? "").trim();
    const list = byUnit.get(unit) ?? [];
    list.push({ date: r.exam.performedOn, value: Number(r.valueNumeric), laboratory: r.exam.laboratory, referenceText: r.referenceText, examId: r.exam.id });
    byUnit.set(unit, list);
  }
  return Array.from(byUnit, ([unit, points]) => ({
    unit,
    points: points.sort((a, b) => a.date.localeCompare(b.date)),
  }));
}

// ─── Despesas (Tela 12) ──────────────────────────────────────────

function expenseDTO(e: Prisma.HealthExpenseGetPayload<object>) {
  return {
    id: e.id,
    description: e.description,
    category: e.category,
    amount: Number(e.amount),
    paidOn: e.paidOn,
    paymentMethod: e.paymentMethod,
    store: e.store,
    receiptDocumentId: e.receiptDocumentId,
    notes: e.notes,
    sourceType: e.sourceType,
  };
}
export type ExpenseDTO = ReturnType<typeof expenseDTO>;

export async function getExpenses(studentId: string, year: number) {
  const from = `${year}-01-01`;
  const to = `${year}-12-31`;
  const [rows, lots] = await Promise.all([
    db.healthExpense.findMany({
      where: { studentId, deletedAt: null, paidOn: { gte: from, lte: to } },
      orderBy: [{ paidOn: "desc" }, { createdAt: "desc" }],
    }),
    db.healthInventoryLot.findMany({
      where: { studentId, archivedAt: null, pricePaid: { not: null } },
      select: { id: true, medicationName: true, pricePaid: true, purchasedOn: true, store: true, quantityPurchased: true, stockUnit: true },
    }),
  ]);
  const imported = await db.healthExpense.findMany({
    where: { studentId, sourceType: "INVENTORY_LOT", sourceId: { in: lots.map((l) => l.id) } },
    select: { sourceId: true },
  });
  const importedSet = new Set(imported.map((i) => i.sourceId));
  const items = rows.map(expenseDTO);
  const monthly = Array.from({ length: 12 }, (_, m) => {
    const key = `${year}-${String(m + 1).padStart(2, "0")}`;
    return { month: key, total: Number(items.filter((i) => i.paidOn.startsWith(key)).reduce((s, i) => s + i.amount, 0).toFixed(2)) };
  });
  const byCategory = Object.keys(EXPENSE_CATEGORIES)
    .map((c) => ({ category: c, total: Number(items.filter((i) => i.category === c).reduce((s, i) => s + i.amount, 0).toFixed(2)) }))
    .filter((c) => c.total > 0)
    .sort((a, b) => b.total - a.total);
  return {
    year,
    items,
    yearTotal: Number(items.reduce((s, i) => s + i.amount, 0).toFixed(2)),
    monthly,
    byCategory,
    // Compras do estoque que ainda podem ser levadas às despesas (com confirmação do usuário).
    pendingInventoryPurchases: lots
      .filter((l) => !importedSet.has(l.id))
      .map((l) => ({
        lotId: l.id,
        description: `${l.medicationName} · ${Number(l.quantityPurchased)} ${l.stockUnit}`,
        amount: Number(l.pricePaid),
        paidOn: l.purchasedOn,
        store: l.store,
      })),
  };
}

export async function saveExpense(studentId: string, userId: string, input: ExpenseInput, expenseId?: string) {
  await assertOwnDocument(studentId, input.receiptDocumentId);
  const before = expenseId ? await db.healthExpense.findFirst({ where: { id: expenseId, studentId, deletedAt: null } }) : null;
  if (expenseId && !before) throw new HttpError(404, "EXPENSE_NOT_FOUND", "Despesa não encontrada.");
  const saved = expenseId
    ? await db.healthExpense.update({ where: { id: expenseId }, data: input })
    : await db.healthExpense.create({ data: { studentId, ...input, sourceType: "MANUAL" } });
  await revision(studentId, userId, "EXPENSE", saved.id, expenseId ? "UPDATE" : "CREATE", before ? expenseDTO(before) : null, expenseDTO(saved));
  return expenseDTO(saved);
}

export async function deleteExpense(studentId: string, userId: string, id: string) {
  const before = await db.healthExpense.findFirst({ where: { id, studentId, deletedAt: null } });
  if (!before) throw new HttpError(404, "EXPENSE_NOT_FOUND", "Despesa não encontrada.");
  // Despesa importada do estoque é apagada de verdade para liberar a reimportação; manual vira exclusão lógica.
  if (before.sourceType === "INVENTORY_LOT") await db.healthExpense.delete({ where: { id } });
  else await db.healthExpense.update({ where: { id }, data: { deletedAt: new Date() } });
  await revision(studentId, userId, "EXPENSE", id, "DELETE", expenseDTO(before), null);
}

/** Leva a compra de um lote às despesas UMA única vez (único por sourceType+sourceId). */
export async function importLotExpense(studentId: string, userId: string, lotId: string) {
  const lot = await db.healthInventoryLot.findFirst({ where: { id: lotId, studentId } });
  if (!lot) throw new HttpError(404, "LOT_NOT_FOUND", "Lote não encontrado.");
  if (lot.pricePaid === null) throw new HttpError(400, "NO_PRICE", "A compra não tem valor registrado.");
  const exists = await db.healthExpense.findUnique({ where: { sourceType_sourceId: { sourceType: "INVENTORY_LOT", sourceId: lot.id } } });
  if (exists) throw new HttpError(409, "ALREADY_IMPORTED", "Esta compra já está nas despesas.");
  const { today } = await clock(studentId);
  const saved = await db.healthExpense.create({
    data: {
      studentId,
      description: `${lot.medicationName} · ${Number(lot.quantityPurchased)} ${lot.stockUnit}`,
      category: "MEDICATION",
      amount: lot.pricePaid,
      paidOn: lot.purchasedOn ?? today,
      store: lot.store,
      receiptDocumentId: lot.receiptDocumentId,
      sourceType: "INVENTORY_LOT",
      sourceId: lot.id,
    },
  });
  await revision(studentId, userId, "EXPENSE", saved.id, "CREATE", null, expenseDTO(saved));
  return expenseDTO(saved);
}

// ─── Viagem (Tela 17) ────────────────────────────────────────────

export async function listTravelPlans(studentId: string) {
  const plans = await db.healthTravelPlan.findMany({
    where: { studentId, deletedAt: null },
    orderBy: { startDate: "desc" },
    include: { items: { orderBy: { orderIndex: "asc" } } },
    take: 20,
  });
  return plans.map((p) => ({
    id: p.id,
    startDate: p.startDate,
    endDate: p.endDate,
    destination: p.destination,
    destinationTimezone: p.destinationTimezone,
    notes: p.notes,
    items: p.items.map((i) => ({ id: i.id, category: i.category, label: i.label, done: i.done })),
  }));
}

export async function createTravelPlan(studentId: string, userId: string, input: TravelInput) {
  const plan = await db.healthTravelPlan.create({
    data: {
      studentId,
      ...input,
      items: { create: DEFAULT_TRAVEL_CHECKLIST.map((i, idx) => ({ ...i, orderIndex: idx })) },
    },
  });
  await revision(studentId, userId, "TRAVEL_PLAN", plan.id, "CREATE", null, plan);
  return plan.id;
}

export async function deleteTravelPlan(studentId: string, userId: string, planId: string) {
  const plan = await db.healthTravelPlan.findFirst({ where: { id: planId, studentId, deletedAt: null } });
  if (!plan) throw new HttpError(404, "TRAVEL_NOT_FOUND", "Viagem não encontrada.");
  await db.healthTravelPlan.update({ where: { id: planId }, data: { deletedAt: new Date() } });
  await revision(studentId, userId, "TRAVEL_PLAN", planId, "DELETE", plan, null);
}

export async function updateChecklist(
  studentId: string,
  planId: string,
  op: { type: "toggle"; itemId: string; done: boolean } | { type: "add"; category: TravelCategory; label: string } | { type: "remove"; itemId: string },
) {
  const plan = await db.healthTravelPlan.findFirst({ where: { id: planId, studentId, deletedAt: null }, include: { items: true } });
  if (!plan) throw new HttpError(404, "TRAVEL_NOT_FOUND", "Viagem não encontrada.");
  if (op.type === "add") {
    await db.healthTravelChecklistItem.create({
      data: { planId, category: op.category, label: op.label.trim().slice(0, 120), orderIndex: plan.items.length },
    });
    return;
  }
  const item = plan.items.find((i) => i.id === op.itemId);
  if (!item) throw new HttpError(404, "ITEM_NOT_FOUND", "Item não encontrado.");
  if (op.type === "toggle") await db.healthTravelChecklistItem.update({ where: { id: item.id }, data: { done: op.done } });
  else await db.healthTravelChecklistItem.delete({ where: { id: item.id } });
}

/** O que vale durante a viagem: agenda ORIGINAL (no fuso de casa), consultas e documentos disponíveis. */
export async function getTravelInfo(studentId: string, planId: string) {
  const plan = await db.healthTravelPlan.findFirst({ where: { id: planId, studentId, deletedAt: null } });
  if (!plan) throw new HttpError(404, "TRAVEL_NOT_FOUND", "Viagem não encontrada.");
  const { timezone } = await clock(studentId);
  const [treatments, appts, docs] = await Promise.all([
    db.medicationTreatment.findMany({
      where: { studentId, active: true, pausedAt: null },
      include: { prescriptionVersions: true },
    }),
    db.healthAppointment.findMany({ where: { studentId, status: "SCHEDULED", localDate: { gte: plan.startDate, lte: plan.endDate } } }),
    db.healthDocument.groupBy({ by: ["category"], where: { studentId, deletedAt: null }, _count: { _all: true } }),
  ]);
  return {
    homeTimezone: timezone,
    destinationTimezone: plan.destinationTimezone,
    schedule: treatments.map((t) => ({
      treatmentId: t.id,
      medicationName: t.productName,
      presentation: t.presentation,
      dates: scheduledDatesInRange(
        t.prescriptionVersions.map<ScheduleVersion>((v) => ({
          scheduleType: v.scheduleType,
          intervalDays: v.intervalDays,
          weekday: v.weekday,
          timeOfDay: v.timeOfDay,
          effectiveFrom: v.effectiveFrom,
          effectiveTo: v.effectiveTo,
        })),
        plan.startDate,
        plan.endDate,
      ),
    })),
    appointments: appts.map((a) => ({ id: a.id, title: a.title, localDate: a.localDate, localTime: a.localTime })),
    documents: Object.fromEntries(docs.map((d) => [d.category, d._count._all])),
  };
}

// ─── Perguntas para a consulta ───────────────────────────────────

export async function listQuestions(studentId: string) {
  const rows = await db.healthReportQuestion.findMany({
    where: { studentId, deletedAt: null },
    orderBy: [{ resolved: "asc" }, { createdAt: "desc" }],
  });
  return rows.map((q) => ({ id: q.id, text: q.text, resolved: q.resolved, createdAt: q.createdAt.toISOString() }));
}

export async function addQuestion(studentId: string, text: string) {
  const t = text.trim();
  if (t.length < 3) throw new HttpError(400, "QUESTION_SHORT", "Escreva a pergunta.");
  await db.healthReportQuestion.create({ data: { studentId, text: t.slice(0, 500) } });
}

export async function updateQuestion(studentId: string, id: string, patch: { resolved?: boolean; remove?: boolean }) {
  const q = await db.healthReportQuestion.findFirst({ where: { id, studentId, deletedAt: null } });
  if (!q) throw new HttpError(404, "QUESTION_NOT_FOUND", "Pergunta não encontrada.");
  await db.healthReportQuestion.update({
    where: { id },
    data: patch.remove ? { deletedAt: new Date() } : { resolved: patch.resolved ?? q.resolved },
  });
}

// ─── Relatório para consulta (Tela 11) ───────────────────────────

export async function buildReport(studentId: string, from: string, to: string, categories: ReportCategory[]) {
  if (to < from) throw new HttpError(400, "INVALID_RANGE", "Período inválido.");
  if (to > addDaysToLocalDate(from, 400)) throw new HttpError(400, "RANGE_TOO_LONG", "Escolha até 400 dias.");
  const want = (c: ReportCategory) => categories.includes(c);
  const { name, today } = await clock(studentId);
  const out: {
    patient: string;
    from: string;
    to: string;
    generatedOn: string;
    sections: Array<{ key: ReportCategory; title: string; lines: string[]; missing?: string }>;
  } = { patient: name, from, to, generatedOn: today, sections: [] };
  const push = (key: ReportCategory, lines: string[], missing: string) =>
    out.sections.push({ key, title: REPORT_CATEGORIES[key], lines, missing: lines.length === 0 ? missing : undefined });

  if (want("TREATMENT")) {
    const ts = await db.medicationTreatment.findMany({ where: { studentId }, include: { prescriptionVersions: { orderBy: { version: "asc" } } } });
    const lines: string[] = [];
    for (const t of ts) {
      lines.push(`${t.productName}${t.activeIngredient ? ` (${t.activeIngredient})` : ""}${t.presentation ? ` · ${t.presentation}` : ""}`);
      for (const v of t.prescriptionVersions) {
        lines.push(
          `  v${v.version}: ${v.prescribedDoseMg !== null ? `${num(v.prescribedDoseMg)} mg` : "dose não informada"}${v.prescribedVolumeMl !== null ? ` · ${num(v.prescribedVolumeMl)} mL` : ""} · desde ${v.effectiveFrom}${v.effectiveTo ? ` até ${v.effectiveTo}` : ""} · ${v.source === "USER_INFORMED" ? "informada pelo paciente" : "validada por profissional"}`,
        );
      }
    }
    push("TREATMENT", lines, "Nenhum tratamento cadastrado.");
  }
  if (want("APPLICATIONS")) {
    const [apps, treatments] = await Promise.all([
      db.medicationApplication.findMany({ where: { studentId, deletedAt: null, localDate: { gte: from, lte: to } }, orderBy: { localDate: "asc" }, include: { treatment: { select: { productName: true } } } }),
      db.medicationTreatment.findMany({ where: { studentId }, include: { prescriptionVersions: true } }),
    ]);
    const lines = apps.map(
      (a) =>
        `${a.localDate}${a.localTime ? ` ${a.localTime}` : ""} · ${a.treatment.productName} · ${a.doseMg !== null ? `${num(a.doseMg)} mg` : "dose não informada"}${a.volumeMl !== null ? ` · ${num(a.volumeMl)} mL` : ""} · ${SITE_LABEL[a.site as SiteCode] ?? a.site}${a.divergenceNote ? " · divergência sinalizada" : ""}`,
    );
    const registered = new Set(apps.map((a) => `${a.treatmentId}|${a.localDate}`));
    const lastDay = to > today ? today : to;
    for (const t of treatments) {
      const missing = scheduledDatesInRange(
        t.prescriptionVersions.map((v) => ({ scheduleType: v.scheduleType, intervalDays: v.intervalDays, weekday: v.weekday, timeOfDay: v.timeOfDay, effectiveFrom: v.effectiveFrom, effectiveTo: v.effectiveTo })),
        from,
        lastDay,
      ).filter((d) => !registered.has(`${t.id}|${d.date}`));
      if (missing.length) lines.push(`Agendadas sem confirmação (${t.productName}): ${missing.map((m) => m.date).join(", ")}`);
    }
    push("APPLICATIONS", lines, "Nenhuma aplicação registrada no período.");
  }
  if (want("SYMPTOMS")) {
    const ss = await db.healthSymptomRecord.findMany({ where: { studentId, deletedAt: null, localDate: { gte: from, lte: to } }, orderBy: { occurredAt: "asc" } });
    push(
      "SYMPTOMS",
      ss.map((s) =>
        s.symptomCode === "NONE"
          ? `${s.localDate} · nenhum sintoma relatado`
          : `${s.localDate} · ${s.customLabel ?? SYMPTOM_CATALOG[s.symptomCode as SymptomCode] ?? s.symptomCode} · ${INTENSITY_LABEL[s.intensity as Intensity] ?? s.intensity}${s.durationMinutes ? ` · ${s.durationMinutes} min` : ""}${s.notes ? ` · ${s.notes}` : ""}`,
      ),
      "Sem relatos de sintomas no período (ausência de registro não significa ausência de sintomas).",
    );
  }
  if (want("CHECKINS")) {
    const cs = await db.healthDailyCheckIn.findMany({ where: { studentId, localDate: { gte: from, lte: to } }, orderBy: { localDate: "asc" } });
    push(
      "CHECKINS",
      cs.map((c) => `${c.localDate} · apetite ${c.appetite ?? "-"} · energia ${c.energy ?? "-"} · sono ${c.sleep ?? "-"} · bem-estar ${c.wellbeing ?? "-"}${c.notes ? ` · ${c.notes}` : ""}`),
      "Nenhum check-in no período.",
    );
  }
  if (want("BODY") || want("TRAINING") || want("HYDRATION")) {
    const evo = await getHealthEvolution(studentId, from, to);
    if (want("BODY"))
      push(
        "BODY",
        [
          ...evo.weight.map((w) => `${w.date} · ${w.value} kg (${w.source})`),
          ...evo.metrics.flatMap((m) => m.points.map((p) => `${p.date} · ${m.label}: ${p.value} ${p.unit} (${p.origin})`)),
        ],
        "Sem pesagens ou avaliações no período.",
      );
    if (want("TRAINING"))
      push(
        "TRAINING",
        [`Treinos realizados: ${evo.complementary.workouts}`, `Corridas: ${evo.complementary.runs} · ${evo.complementary.distanceKm} km`],
        "",
      );
    if (want("HYDRATION"))
      push(
        "HYDRATION",
        evo.complementary.hydrationAvgMl !== null
          ? [`Média diária registrada: ${evo.complementary.hydrationAvgMl} mL em ${evo.complementary.hydrationDays} dia(s) com registro`]
          : [],
        "Sem registros de água no período.",
      );
  }
  if (want("NUTRITION")) {
    const [count, diffs] = await Promise.all([
      db.mealLog.count({ where: { studentId, localDate: { gte: from, lte: to }, status: { in: ["COMPLETED", "PARTIAL"] } } }),
      db.healthMealDifficulty.findMany({ where: { studentId, deletedAt: null, localDate: { gte: from, lte: to } }, orderBy: { localDate: "asc" } }),
    ]);
    push(
      "NUTRITION",
      [`Refeições registradas: ${count}`, ...diffs.map((d) => `${d.localDate} · ${d.mealTitle}: ${d.reasons.join(", ")}${d.notes ? ` · ${d.notes}` : ""}`)],
      "",
    );
  }
  if (want("EXAMS")) {
    const exams = await listExams(studentId);
    const inRange = exams.filter((e) => e.performedOn >= from && e.performedOn <= to);
    push(
      "EXAMS",
      inRange.flatMap((e) => [
        `${e.performedOn} · ${e.name}${e.laboratory ? ` · ${e.laboratory}` : ""}`,
        ...e.results.map((r) => `  ${r.name}: ${r.valueNumeric ?? r.valueText ?? "-"} ${r.unit ?? ""}${r.referenceText ? ` (ref. do laboratório: ${r.referenceText})` : ""}`),
      ]),
      "Nenhum exame cadastrado no período.",
    );
  }
  if (want("APPOINTMENTS")) {
    const appts = await db.healthAppointment.findMany({ where: { studentId, localDate: { gte: from, lte: to } }, orderBy: { localDate: "asc" } });
    push("APPOINTMENTS", appts.map((a) => `${a.localDate}${a.localTime ? ` ${a.localTime}` : ""} · ${a.title}${a.professionalName ? ` · ${a.professionalName}` : ""} · ${a.status === "DONE" ? "realizada" : a.status === "CANCELED" ? "cancelada" : "agendada"}`), "Nenhuma consulta no período.");
  }
  if (want("PROGRAMS")) {
    const progs = await db.healthCareProgram.findMany({ where: { studentId, isTemplate: false } });
    push("PROGRAMS", progs.map((p) => `${p.name} · ${p.durationDays} dias${p.startDate ? ` desde ${p.startDate}` : ""} · ${p.status}`), "Nenhum programa.");
  }
  if (want("FEMALE_HEALTH")) {
    const prof = await db.healthProfile.findUnique({ where: { studentId } });
    if (prof?.femaleHealthEnabled) {
      const [cycles, logs] = await Promise.all([
        db.healthCycleEntry.findMany({ where: { studentId, deletedAt: null, startDate: { gte: from, lte: to } }, orderBy: { startDate: "asc" } }),
        db.healthFemaleLog.findMany({ where: { studentId, localDate: { gte: from, lte: to } }, orderBy: { localDate: "asc" } }),
      ]);
      push(
        "FEMALE_HEALTH",
        [...cycles.map((c) => `Ciclo: início ${c.startDate}${c.endDate ? `, término ${c.endDate}` : ""}${c.flow ? ` · fluxo ${c.flow}` : ""}`), ...logs.map((l) => `${l.localDate} · ${l.symptoms.join(", ") || "sem sintomas"}${l.mood ? ` · humor ${l.mood}/5` : ""}`)],
        "Sem registros de saúde feminina no período.",
      );
    }
  }
  if (want("QUESTIONS")) {
    const qs = await listQuestions(studentId);
    push("QUESTIONS", qs.filter((q) => !q.resolved).map((q) => `• ${q.text}`), "Nenhuma pergunta cadastrada.");
  }
  await db.healthReport.create({ data: { studentId, fromDate: from, toDate: to, categories } });
  return out;
}
export type HealthReportData = Awaited<ReturnType<typeof buildReport>>;

/** PDF A4 simples (sem dependências), com período, data de geração e aviso de limites. */
export function renderReportPdf(report: HealthReportData): Buffer {
  const pages: string[] = [];
  let s = "";
  let y = 800;
  const newPage = () => {
    if (s) pages.push(s);
    s = "";
    y = 800;
  };
  const line = (text: string, size = 10, bold = false, gray = 0.15) => {
    const max = size >= 12 ? 70 : 95;
    const chunks: string[] = [];
    let rest = text;
    while (rest.length > max) {
      const cut = rest.lastIndexOf(" ", max) > 20 ? rest.lastIndexOf(" ", max) : max;
      chunks.push(rest.slice(0, cut));
      rest = rest.slice(cut).trimStart();
    }
    chunks.push(rest);
    for (const c of chunks) {
      if (y < 60) newPage();
      s += drawText(40, y, c, size, bold, gray);
      y -= size + 5;
    }
  };
  line("Relatório para consulta · Minha saúde (ApexFit)", 15, true, 0);
  line(`Paciente: ${report.patient}`, 10);
  line(`Período: ${report.from} a ${report.to} · Gerado em ${report.generatedOn}`, 10);
  line("Registros informados pelo próprio paciente. Não contém diagnóstico, interpretação clínica nem recomendação de dose.", 9, false, 0.35);
  y -= 6;
  for (const sec of report.sections) {
    y -= 4;
    line(sec.title, 12, true, 0);
    if (sec.lines.length === 0 && sec.missing) line(sec.missing, 9, false, 0.4);
    for (const l of sec.lines) line(l, 9);
  }
  newPage();
  return buildPdfFromStreams(pages);
}
