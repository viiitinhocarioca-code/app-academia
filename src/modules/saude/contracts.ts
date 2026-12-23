/**
 * Minha Saúde — constantes e validações (cliente e servidor).
 * Ferramenta de REGISTRO e organização: nada aqui recomenda dose, local de aplicação,
 * compensação de dose, diagnóstico ou interrupção de tratamento.
 */
import { z } from "zod";

export const LOCAL_DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida.");
export const LOCAL_TIME = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Horário inválido.");

// ─── Tratamento ──────────────────────────────────────────────────

export const TREATMENT_STATUS = ["ACTIVE", "PAUSED", "ENDED"] as const;
export type TreatmentStatus = (typeof TREATMENT_STATUS)[number];

export const TREATMENT_STATUS_LABEL: Record<TreatmentStatus, string> = {
  ACTIVE: "Ativo",
  PAUSED: "Pausado",
  ENDED: "Encerrado",
};

export const SCHEDULE_TYPES = ["WEEKLY", "DAILY", "EVERY_N_DAYS"] as const;
export type ScheduleType = (typeof SCHEDULE_TYPES)[number];

export const SCHEDULE_TYPE_LABEL: Record<ScheduleType, string> = {
  WEEKLY: "Semanal",
  DAILY: "Diária",
  EVERY_N_DAYS: "A cada N dias",
};

export const PRESCRIPTION_SOURCE_LABEL: Record<string, string> = {
  USER_INFORMED: "Informada por você",
  PROFESSIONAL_VALIDATED: "Validada por profissional",
};

const decimal = (max: number) =>
  z
    .number({ message: "Informe um número." })
    .positive("Use um valor maior que zero.")
    .max(max, "Valor fora do intervalo.");

export const prescriptionInput = z
  .object({
    // Dose em mg e volume em mL são campos independentes: o app nunca converte um no outro.
    prescribedDoseMg: decimal(10000).nullable(),
    prescribedVolumeMl: decimal(1000).nullable(),
    scheduleType: z.enum(SCHEDULE_TYPES),
    intervalDays: z.number().int().min(2).max(60).nullable(),
    weekday: z.number().int().min(0).max(6).nullable(),
    timeOfDay: LOCAL_TIME,
    effectiveFrom: LOCAL_DATE,
    prescriberName: z.string().trim().max(120).nullable(),
    notes: z.string().trim().max(1000).nullable(),
  })
  .superRefine((v, ctx) => {
    if (v.scheduleType === "WEEKLY" && v.weekday === null) {
      ctx.addIssue({ code: "custom", path: ["weekday"], message: "Escolha o dia da semana." });
    }
    if (v.scheduleType === "EVERY_N_DAYS" && v.intervalDays === null) {
      ctx.addIssue({ code: "custom", path: ["intervalDays"], message: "Informe o intervalo em dias." });
    }
  });
export type PrescriptionInput = z.infer<typeof prescriptionInput>;

export const createTreatmentInput = z.object({
  medicationName: z.string().trim().min(2, "Informe o medicamento.").max(120),
  activeIngredient: z.string().trim().max(120).nullable(),
  manufacturer: z.string().trim().max(120).nullable(),
  presentation: z.string().trim().max(160).nullable(),
  concentrationMgPerMl: decimal(10000).nullable(),
  startedOn: LOCAL_DATE,
  nextVisitDate: LOCAL_DATE.nullable(),
  notes: z.string().trim().max(1000).nullable(),
  // O registro é só para medicamento com receita (mesma regra do módulo Força).
  hasPrescription: z.literal(true, { message: "Confirme que possui receita médica." }),
  prescription: prescriptionInput,
});
export type CreateTreatmentInput = z.infer<typeof createTreatmentInput>;

export const updateTreatmentInput = z.object({
  activeIngredient: z.string().trim().max(120).nullable().optional(),
  manufacturer: z.string().trim().max(120).nullable().optional(),
  presentation: z.string().trim().max(160).nullable().optional(),
  concentrationMgPerMl: decimal(10000).nullable().optional(),
  nextVisitDate: LOCAL_DATE.nullable().optional(),
  prescriber: z.string().trim().max(120).nullable().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
  status: z.enum(TREATMENT_STATUS).optional(),
});
export type UpdateTreatmentInput = z.infer<typeof updateTreatmentInput>;

// ─── Aplicação ───────────────────────────────────────────────────

/** Mesmos códigos já usados pelo módulo Força; NOT_INFORMED = sem local registrado. */
export const SITE_CODES = [
  "ABDOMEN_LEFT",
  "ABDOMEN_RIGHT",
  "THIGH_LEFT",
  "THIGH_RIGHT",
  "ARM_LEFT",
  "ARM_RIGHT",
  "NOT_INFORMED",
] as const;
export type SiteCode = (typeof SITE_CODES)[number];

export const SITE_LABEL: Record<SiteCode, string> = {
  ABDOMEN_LEFT: "Abdome, lado esquerdo",
  ABDOMEN_RIGHT: "Abdome, lado direito",
  THIGH_LEFT: "Coxa esquerda",
  THIGH_RIGHT: "Coxa direita",
  ARM_LEFT: "Braço esquerdo",
  ARM_RIGHT: "Braço direito",
  NOT_INFORMED: "Não informado",
};

export const applicationInput = z.object({
  treatmentId: z.string().min(1),
  localDate: LOCAL_DATE,
  localTime: LOCAL_TIME.nullable(),
  doseMg: decimal(10000).nullable(),
  volumeMl: decimal(1000).nullable(),
  site: z.enum(SITE_CODES),
  siteNotes: z.string().trim().max(300).nullable(),
  lotNumber: z.string().trim().max(60).nullable(),
  expiresOn: LOCAL_DATE.nullable(),
  notes: z.string().trim().max(1000).nullable(),
  // Consumo de estoque só ocorre quando o usuário confirma lote e quantidade, na unidade do lote.
  stock: z
    .object({
      lotId: z.string().min(1),
      quantity: decimal(100000),
    })
    .nullable(),
  clientMutationId: z.string().min(8).max(80).nullable(),
});
export type ApplicationInput = z.infer<typeof applicationInput>;

// ─── Check-in e sintomas ─────────────────────────────────────────

export const SCALE_LABELS = {
  appetite: { title: "Apetite", low: "Muito baixo", high: "Muito alto" },
  energy: { title: "Energia", low: "Muito baixa", high: "Muito alta" },
  sleep: { title: "Sono", low: "Muito ruim", high: "Muito bom" },
  wellbeing: { title: "Bem-estar", low: "Muito ruim", high: "Muito bom" },
  satiety: { title: "Saciedade percebida", low: "Muito baixa", high: "Muito alta" },
  trainingReadiness: { title: "Disposição para treinar", low: "Muito baixa", high: "Muito alta" },
  mealQuality: { title: "Qualidade da alimentação", low: "Muito ruim", high: "Muito boa" },
  bowel: { title: "Funcionamento intestinal", low: "Muito ruim", high: "Muito bom" },
} as const;
export type ScaleKey = keyof typeof SCALE_LABELS;
export const CORE_SCALES: ScaleKey[] = ["appetite", "energy", "sleep", "wellbeing"];
export const OPTIONAL_SCALES: ScaleKey[] = ["satiety", "trainingReadiness", "mealQuality", "bowel"];

export const WELLBEING_LEVELS = [
  { value: 5, label: "Muito bem" },
  { value: 4, label: "Bem" },
  { value: 3, label: "Regular" },
  { value: 2, label: "Mal" },
  { value: 1, label: "Muito mal" },
] as const;

export const SYMPTOM_CATALOG = {
  NAUSEA: "Náusea",
  VOMITING: "Vômito",
  CONSTIPATION: "Constipação",
  DIARRHEA: "Diarreia",
  REFLUX: "Refluxo",
  ABDOMINAL_PAIN: "Dor abdominal",
  HEADACHE: "Dor de cabeça",
  FATIGUE: "Cansaço",
  DIZZINESS: "Tontura",
  INJECTION_SITE_DISCOMFORT: "Desconforto no local da aplicação",
  OTHER: "Outro",
} as const;
export type SymptomCode = keyof typeof SYMPTOM_CATALOG;
export const SYMPTOM_CODES = Object.keys(SYMPTOM_CATALOG) as [SymptomCode, ...SymptomCode[]];

export const INTENSITIES = ["MILD", "MODERATE", "SEVERE"] as const;
export type Intensity = (typeof INTENSITIES)[number];
export const INTENSITY_LABEL: Record<Intensity, string> = {
  MILD: "Leve",
  MODERATE: "Moderada",
  SEVERE: "Intensa",
};

const scale = z.number().int().min(1).max(5).nullable();

export const checkInInput = z
  .object({
    localDate: LOCAL_DATE,
    appetite: scale,
    energy: scale,
    sleep: scale,
    wellbeing: scale,
    satiety: scale,
    trainingReadiness: scale,
    mealQuality: scale,
    bowel: scale,
    noSymptoms: z.boolean(),
    symptoms: z.array(z.enum(SYMPTOM_CODES)).max(SYMPTOM_CODES.length),
    notes: z.string().trim().max(1000).nullable(),
  })
  .superRefine((v, ctx) => {
    // "Nenhum" é mutuamente exclusivo com qualquer sintoma.
    if (v.noSymptoms && v.symptoms.length > 0) {
      ctx.addIssue({
        code: "custom",
        path: ["symptoms"],
        message: "“Nenhum” não pode ser combinado com sintomas.",
      });
    }
  });
export type CheckInInput = z.infer<typeof checkInInput>;

/** No diário, "NONE" registra explicitamente "nenhum sintoma" naquele relato. */
export const DIARY_CODES = [...SYMPTOM_CODES, "NONE"] as [SymptomCode | "NONE", ...Array<SymptomCode | "NONE">];

export const symptomInput = z.object({
  symptomCode: z.enum(DIARY_CODES),
  customLabel: z.string().trim().max(80).nullable(),
  intensity: z.enum(INTENSITIES),
  localDate: LOCAL_DATE,
  localTime: LOCAL_TIME.nullable(),
  durationMinutes: z.number().int().min(1).max(60 * 24 * 14).nullable(),
  impactActivities: z.boolean(),
  impactEating: z.boolean(),
  notes: z.string().trim().max(1000).nullable(),
});
export type SymptomInput = z.infer<typeof symptomInput>;

/** Um relato pode ter vários sintomas; "NONE" é exclusivo. */
export const symptomReportInput = z
  .object({ items: z.array(symptomInput).min(1).max(SYMPTOM_CODES.length) })
  .superRefine((v, ctx) => {
    const codes = v.items.map((i) => i.symptomCode);
    if (codes.includes("NONE") && codes.length > 1) {
      ctx.addIssue({ code: "custom", path: ["items"], message: "“Nenhum sintoma” não pode ser combinado com sintomas." });
    }
    if (new Set(codes).size !== codes.length) {
      ctx.addIssue({ code: "custom", path: ["items"], message: "Sintoma repetido no mesmo relato." });
    }
  });

/**
 * Aviso de segurança fixo (não gerado por IA). Texto-rascunho: precisa de revisão
 * por profissional de saúde antes de uso comercial. Não afirma causa nem sugere mudar o tratamento.
 */
export const SAFETY_NOTICE = {
  title: "Atenção a sinais de alerta",
  body: "Se o sintoma for intenso, persistir ou vier com dor forte na barriga, vômitos repetidos, desmaio ou falta de ar, procure atendimento médico. Em emergência, ligue 192 (SAMU). Não mude o tratamento por conta própria: converse com quem prescreveu.",
} as const;

export function needsSafetyNotice(items: Array<{ symptomCode: string; intensity: string }>): boolean {
  return items.some(
    (s) =>
      s.intensity === "SEVERE" ||
      ["VOMITING", "ABDOMINAL_PAIN", "DIZZINESS"].includes(s.symptomCode) && s.intensity !== "MILD",
  );
}

// ─── Agenda e consultas ──────────────────────────────────────────

export const APPOINTMENT_KINDS = ["MEDICAL", "NUTRITION", "ASSESSMENT", "EXAM", "CUSTOM"] as const;
export type AppointmentKind = (typeof APPOINTMENT_KINDS)[number];
export const APPOINTMENT_KIND_LABEL: Record<AppointmentKind, string> = {
  MEDICAL: "Consulta médica",
  NUTRITION: "Consulta nutricional",
  ASSESSMENT: "Avaliação física",
  EXAM: "Exame",
  CUSTOM: "Compromisso",
};

export const appointmentInput = z.object({
  kind: z.enum(APPOINTMENT_KINDS),
  title: z.string().trim().min(2).max(120),
  localDate: LOCAL_DATE,
  localTime: LOCAL_TIME.nullable(),
  professionalName: z.string().trim().max(120).nullable(),
  location: z.string().trim().max(160).nullable(),
  notes: z.string().trim().max(1000).nullable(),
  status: z.enum(["SCHEDULED", "DONE", "CANCELED"]).optional(),
});
export type AppointmentInput = z.infer<typeof appointmentInput>;

// ─── Estoque ─────────────────────────────────────────────────────

export const lotInput = z.object({
  treatmentId: z.string().min(1).nullable(),
  medicationName: z.string().trim().min(2).max(120),
  presentation: z.string().trim().max(160).nullable(),
  stockUnit: z.string().trim().min(1).max(30),
  quantityPurchased: decimal(100000),
  boxes: z.number().int().min(0).max(10000).nullable(),
  devices: z.number().int().min(0).max(100000).nullable(),
  lotNumber: z.string().trim().max(60).nullable(),
  expiresOn: LOCAL_DATE.nullable(),
  purchasedOn: LOCAL_DATE.nullable(),
  pricePaid: z.number().min(0).max(1_000_000).nullable(),
  store: z.string().trim().max(120).nullable(),
  notes: z.string().trim().max(1000).nullable(),
});
export type LotInput = z.infer<typeof lotInput>;

export const MOVEMENT_TYPES = ["ENTRY", "CONSUMPTION", "ADJUSTMENT", "DISCARD", "CORRECTION"] as const;
export type MovementType = (typeof MOVEMENT_TYPES)[number];
export const MOVEMENT_LABEL: Record<MovementType, string> = {
  ENTRY: "Entrada",
  CONSUMPTION: "Consumo confirmado",
  ADJUSTMENT: "Ajuste",
  DISCARD: "Descarte",
  CORRECTION: "Correção",
};

export const movementInput = z.object({
  lotId: z.string().min(1),
  type: z.enum(["ADJUSTMENT", "DISCARD", "CORRECTION"]),
  // Positivo entra, negativo sai. DISCARD sempre sai.
  quantity: z.number().min(-100000).max(100000).refine((n) => n !== 0, "Informe uma quantidade."),
  reason: z.string().trim().min(2, "Informe o motivo.").max(300),
});
export type MovementInput = z.infer<typeof movementInput>;

// ─── Notificações e equipe ───────────────────────────────────────

export const NOTIFICATION_CATEGORIES = {
  APPLICATION: "Aplicações",
  APPOINTMENT: "Consultas",
  EXAM: "Exames",
  CHECKIN: "Check-in diário",
  STOCK: "Estoque",
  EXPIRY: "Validade",
  ASSESSMENT: "Avaliações",
  TRAVEL: "Viagens",
  DOCUMENT: "Documentos",
  TEAM: "Equipe (convites, respostas, agenda)",
  DEVICES: "Dispositivos e sincronização",
  REPORTS: "Novos relatórios",
} as const;
export type NotificationCategory = keyof typeof NOTIFICATION_CATEGORIES;
export const NOTIFICATION_CATEGORY_KEYS = Object.keys(NOTIFICATION_CATEGORIES) as [
  NotificationCategory,
  ...NotificationCategory[],
];

export const preferencesInput = z.object({
  enabledCategories: z.array(z.enum(NOTIFICATION_CATEGORY_KEYS)),
  leadMinutes: z.number().int().min(0).max(60 * 24 * 7),
  checkInTime: LOCAL_TIME,
  lowStockThreshold: z.number().int().min(0).max(1000),
  showMedicationOnLock: z.boolean(),
});
export type PreferencesInput = z.infer<typeof preferencesInput>;

/** Lembretes seguem neutros: nunca citam o medicamento, salvo opt-in explícito. */
export const NEUTRAL_REMINDER = {
  title: "Lembrete de saúde",
  message: "Você tem um registro pendente no ApexFit.",
} as const;

export const SHARE_CATEGORY_LABEL = {
  MEDICATION: "Tratamento e aplicações",
  SYMPTOMS: "Sintomas e check-ins",
  NUTRITION: "Alimentação e dificuldades nas refeições",
  SLEEP: "Sono",
  TRAINING: "Treinos",
  WEIGHT: "Peso",
  COMPOSITION: "Composição corporal",
} as const;
export type ShareCategory = keyof typeof SHARE_CATEGORY_LABEL;

/** Categorias que cada papel pode receber. Nenhuma vem habilitada por padrão. */
export const ROLE_SHARE_OPTIONS: Record<string, ShareCategory[]> = {
  TRAINER: ["TRAINING", "WEIGHT", "COMPOSITION", "SLEEP", "SYMPTOMS"],
  NUTRITIONIST: ["NUTRITION", "WEIGHT", "COMPOSITION", "SLEEP", "SYMPTOMS", "MEDICATION"],
};

export const NOT_A_CLINICAL_TOOL =
  "Registros pessoais · conforme prescrição. O app não indica dose, local de aplicação nem muda tratamento.";

// ─── Jornada e nutrição integrada ────────────────────────────────

export const JOURNEY_CATEGORIES = {
  TREATMENT: "Tratamento",
  APPLICATION: "Aplicações",
  APPOINTMENT: "Consultas",
  BODY: "Avaliações e pesagens",
  CHECKIN: "Check-ins",
  SYMPTOM: "Sintomas",
  WORKOUT: "Treinos",
  RUN: "Corridas",
  MEAL: "Alimentação",
} as const;
export type JourneyCategory = keyof typeof JOURNEY_CATEGORIES;

export interface JourneyEvent {
  id: string;
  date: string;
  time: string | null;
  category: JourneyCategory;
  title: string;
  detail: string | null;
  href: string | null;
}

export const MEAL_DIFFICULTY_REASONS = {
  LOW_APPETITE: "Falta de apetite",
  NAUSEA: "Náusea",
  EARLY_SATIETY: "Saciedade percebida",
  DISCOMFORT: "Desconforto",
  NO_TIME: "Falta de tempo",
  FOOD_UNAVAILABLE: "Alimento indisponível",
  OTHER: "Outro motivo",
} as const;

// ─── Fase 3: documentos, exames, despesas, viagem, relatório ─────

export const DOCUMENT_CATEGORIES = {
  PRESCRIPTION: "Receitas médicas",
  EXAM: "Exames",
  ASSESSMENT: "Avaliações físicas",
  REPORT: "Relatórios",
  CONSULTATION: "Documentos de consultas",
  RECEIPT: "Comprovantes",
  OTHER: "Outros",
} as const;
export type DocumentCategory = keyof typeof DOCUMENT_CATEGORIES;
export const DOCUMENT_CATEGORY_KEYS = Object.keys(DOCUMENT_CATEGORIES) as [DocumentCategory, ...DocumentCategory[]];

export const documentUpdateInput = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(500).nullable().optional(),
  category: z.enum(DOCUMENT_CATEGORY_KEYS).optional(),
  documentDate: LOCAL_DATE.nullable().optional(),
  treatmentId: z.string().min(1).nullable().optional(),
  examId: z.string().min(1).nullable().optional(),
});

export const EXAM_CATEGORIES = {
  LAB: "Laboratoriais",
  IMAGING: "Imagem",
  ASSESSMENT: "Avaliações",
  OTHER: "Outros",
} as const;
export type ExamCategory = keyof typeof EXAM_CATEGORIES;

/** Indicadores iniciais. A unidade sugerida é só ponto de partida: vale a do laudo. */
export const EXAM_INDICATORS = {
  GLUCOSE: { name: "Glicemia", unit: "mg/dL" },
  HBA1C: { name: "Hemoglobina glicada", unit: "%" },
  CHOL_TOTAL: { name: "Colesterol total", unit: "mg/dL" },
  HDL: { name: "HDL", unit: "mg/dL" },
  LDL: { name: "LDL", unit: "mg/dL" },
  TRIGLYCERIDES: { name: "Triglicerídeos", unit: "mg/dL" },
  VIT_D: { name: "Vitamina D", unit: "ng/mL" },
  VIT_B12: { name: "Vitamina B12", unit: "pg/mL" },
  CREATININE: { name: "Creatinina", unit: "mg/dL" },
  UREA: { name: "Ureia", unit: "mg/dL" },
  AST: { name: "TGO / AST", unit: "U/L" },
  ALT: { name: "TGP / ALT", unit: "U/L" },
  GGT: { name: "Gama GT", unit: "U/L" },
  CUSTOM: { name: "Outro indicador", unit: "" },
} as const;
export type ExamIndicator = keyof typeof EXAM_INDICATORS;
const indicatorKeys = Object.keys(EXAM_INDICATORS) as [ExamIndicator, ...ExamIndicator[]];

export const examInput = z.object({
  name: z.string().trim().min(2).max(120),
  category: z.enum(Object.keys(EXAM_CATEGORIES) as [ExamCategory, ...ExamCategory[]]),
  performedOn: LOCAL_DATE,
  laboratory: z.string().trim().max(120).nullable(),
  requestedBy: z.string().trim().max(120).nullable(),
  notes: z.string().trim().max(1000).nullable(),
  documentId: z.string().min(1).nullable(),
  results: z
    .array(
      z
        .object({
          indicatorCode: z.enum(indicatorKeys),
          customName: z.string().trim().max(80).nullable(),
          valueNumeric: z.number().finite().nullable(),
          valueText: z.string().trim().max(120).nullable(),
          unit: z.string().trim().max(20).nullable(),
          referenceText: z.string().trim().max(160).nullable(),
        })
        .refine((r) => r.valueNumeric !== null || (r.valueText ?? "") !== "", "Informe o resultado.")
        .refine((r) => r.indicatorCode !== "CUSTOM" || (r.customName ?? "") !== "", "Dê um nome ao indicador."),
    )
    .max(60),
});
export type ExamInput = z.infer<typeof examInput>;

export const EXPENSE_CATEGORIES = {
  MEDICATION: "Medicamentos",
  CONSULTATION: "Consultas",
  EXAM: "Exames",
  GYM: "Academia",
  PERSONAL: "Personal trainer",
  NUTRITIONIST: "Nutricionista",
  RUNNING_COACH: "Assessoria esportiva",
  SUPPLEMENT: "Suplementos",
  EQUIPMENT: "Equipamentos",
  OTHER: "Outros",
} as const;
export type ExpenseCategory = keyof typeof EXPENSE_CATEGORIES;

export const PAYMENT_METHODS = {
  PIX: "Pix",
  CREDIT: "Cartão de crédito",
  DEBIT: "Cartão de débito",
  CASH: "Dinheiro",
  BOLETO: "Boleto",
  OTHER: "Outro",
} as const;

export const expenseInput = z.object({
  description: z.string().trim().min(2).max(160),
  category: z.enum(Object.keys(EXPENSE_CATEGORIES) as [ExpenseCategory, ...ExpenseCategory[]]),
  amount: z.number().positive("Informe um valor maior que zero.").max(10_000_000),
  paidOn: LOCAL_DATE,
  paymentMethod: z.enum(Object.keys(PAYMENT_METHODS) as [keyof typeof PAYMENT_METHODS, ...Array<keyof typeof PAYMENT_METHODS>]).nullable(),
  store: z.string().trim().max(120).nullable(),
  receiptDocumentId: z.string().min(1).nullable(),
  notes: z.string().trim().max(500).nullable(),
});
export type ExpenseInput = z.infer<typeof expenseInput>;

export const TRAVEL_CATEGORIES = {
  PRESCRIPTION: "Receita médica",
  MEDICATION: "Medicamentos",
  DOCUMENTS: "Documentos",
  CONTACTS: "Contatos dos profissionais",
  ACCESSORIES: "Acessórios",
  OTHER: "Outros",
} as const;
export type TravelCategory = keyof typeof TRAVEL_CATEGORIES;

export const DEFAULT_TRAVEL_CHECKLIST: Array<{ category: TravelCategory; label: string }> = [
  { category: "PRESCRIPTION", label: "Receita médica (impressa ou no Cofre)" },
  { category: "MEDICATION", label: "Medicamentos para o período" },
  { category: "DOCUMENTS", label: "Documento de identidade e carteirinha do plano" },
  { category: "CONTACTS", label: "Contatos dos profissionais de saúde" },
  { category: "ACCESSORIES", label: "Acessórios do tratamento" },
];

export const travelInput = z
  .object({
    startDate: LOCAL_DATE,
    endDate: LOCAL_DATE,
    destination: z.string().trim().max(120).nullable(),
    destinationTimezone: z.string().trim().max(60).nullable(),
    notes: z.string().trim().max(1000).nullable(),
  })
  .refine((v) => v.endDate >= v.startDate, { message: "A volta precisa ser depois da ida.", path: ["endDate"] });
export type TravelInput = z.infer<typeof travelInput>;

export const REPORT_CATEGORIES = {
  TREATMENT: "Tratamento e prescrições",
  APPLICATIONS: "Aplicações",
  SYMPTOMS: "Sintomas",
  CHECKINS: "Check-ins",
  BODY: "Evolução corporal",
  TRAINING: "Treinos e corridas",
  NUTRITION: "Alimentação e dificuldades",
  HYDRATION: "Hidratação",
  EXAMS: "Exames",
  APPOINTMENTS: "Consultas",
  PROGRAMS: "Programas de acompanhamento",
  FEMALE_HEALTH: "Saúde feminina (somente se você escolher)",
  QUESTIONS: "Perguntas para a consulta",
} as const;
export type ReportCategory = keyof typeof REPORT_CATEGORIES;
export const REPORT_CATEGORY_KEYS = Object.keys(REPORT_CATEGORIES) as [ReportCategory, ...ReportCategory[]];

// ─── Fase 4: profissionais (constantes seguras para o cliente) ───

export const PRO_CATEGORIES = {
  MEDICATION: "Tratamentos e aplicações",
  SYMPTOMS: "Sintomas",
  CHECKINS: "Check-ins e bem-estar",
  NUTRITION: "Alimentação e dificuldades",
  HYDRATION: "Hidratação",
  TRAINING: "Musculação",
  RUNNING: "Corrida",
  WEIGHT: "Peso",
  COMPOSITION: "Composição corporal",
  SLEEP: "Sono",
  EXAMS: "Exames",
  DOCUMENTS: "Documentos",
  REPORTS: "Relatórios",
  FEMALE_HEALTH: "Saúde feminina",
} as const;
export type ProCategory = keyof typeof PRO_CATEGORIES;
export const PRO_CATEGORY_KEYS = Object.keys(PRO_CATEGORIES) as [ProCategory, ...ProCategory[]];

export const LINK_ROLES = {
  DOCTOR: "Médico",
  RUNNING_COACH: "Assessor de corrida",
  HEALTH_PRO: "Profissional de saúde",
  FAMILY: "Familiar autorizado",
} as const;
export type LinkRole = keyof typeof LINK_ROLES;

/** O que cada papel PODE receber (o paciente ainda escolhe dentro disso). */
export const ROLE_CATEGORY_LIMITS: Record<LinkRole | "TRAINER" | "NUTRITIONIST", ProCategory[]> = {
  DOCTOR: [...PRO_CATEGORY_KEYS],
  HEALTH_PRO: ["SYMPTOMS", "CHECKINS", "NUTRITION", "HYDRATION", "TRAINING", "RUNNING", "WEIGHT", "COMPOSITION", "SLEEP", "EXAMS", "REPORTS"],
  RUNNING_COACH: ["RUNNING", "TRAINING", "CHECKINS", "SLEEP", "WEIGHT"],
  FAMILY: [...PRO_CATEGORY_KEYS],
  TRAINER: ["TRAINING", "RUNNING", "WEIGHT", "COMPOSITION", "SLEEP", "SYMPTOMS", "CHECKINS"],
  NUTRITIONIST: ["NUTRITION", "HYDRATION", "WEIGHT", "COMPOSITION", "SLEEP", "SYMPTOMS", "CHECKINS", "MEDICATION"],
};

export const PROFESSIONAL_KINDS = {
  DOCTOR: { label: "Médico", registry: "CRM" },
  RUNNING_COACH: { label: "Assessor de corrida", registry: "CREF" },
  HEALTH_PRO: { label: "Profissional de saúde", registry: "Conselho profissional" },
} as const;
export type ProfessionalKind = keyof typeof PROFESSIONAL_KINDS;

export const PATIENT_TABS = [
  "overview", "treatments", "applications", "body", "symptoms", "checkins", "nutrition", "hydration",
  "training", "running", "exams", "documents", "appointments", "reports", "history",
] as const;
export type PatientTab = (typeof PATIENT_TABS)[number];

export const PROGRAM_KINDS = {
  MULTIDISCIPLINARY: "Acompanhamento multidisciplinar",
  NUTRITION: "Reeducação alimentar",
  CONDITIONING: "Condicionamento físico",
  WEIGHT_SUPERVISED: "Emagrecimento supervisionado",
  WEIGHT_MAINTENANCE: "Manutenção de peso",
  MEDICATION_FOLLOWUP: "Acompanhamento de tratamento medicamentoso",
  QUALITY_OF_LIFE: "Qualidade de vida",
  SPORTS_PREP: "Preparação esportiva",
  MAINTENANCE: "Programa de manutenção (pós-tratamento)",
  CUSTOM: "Personalizado",
} as const;
export type ProgramKind = keyof typeof PROGRAM_KINDS;

// ─── Fase 6 (constantes seguras para o cliente) ──────────────────

export const FEMALE_SYMPTOMS = {
  CRAMPS: "Cólicas",
  HEADACHE: "Dor de cabeça",
  BLOATING: "Inchaço",
  MOOD_CHANGES: "Alterações de humor",
  FATIGUE: "Cansaço",
  BREAST_TENDERNESS: "Sensibilidade nas mamas",
  BACK_PAIN: "Dor nas costas",
  DISCOMFORT: "Desconforto",
  OTHER: "Outro",
} as const;


export const LIFE_STAGES = {
  CYCLE: "Ciclo menstrual",
  PERIMENOPAUSE: "Perimenopausa",
  MENOPAUSE: "Menopausa",
  OTHER: "Outro acompanhamento",
} as const;

export const END_REASONS = {
  COMPLETED: "Concluído conforme orientação profissional",
  INTERRUPTED_BY_PROFESSIONAL: "Interrompido por orientação profissional",
  OTHER: "Outro motivo",
} as const;

export const HABIT_KINDS = {
  CUSTOM: "Personalizado",
  WALK: "Caminhada",
  REST: "Rotina de descanso",
  SLEEP: "Sono",
  MEALS: "Refeições registradas",
  HYDRATION: "Hidratação",
  ACTIVITY: "Atividade física",
} as const;
