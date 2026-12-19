import {
  Prisma,
  type ChallengeMetricType,
  type ChallengePeriod,
  type EventParticipationStatus,
  type SportEventType,
} from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { createNotification } from "@/modules/notifications/service";
import { assertOrgMemberAccess } from "@/modules/organizations/service";
import { HttpError } from "@/modules/tenant/guard";

const UNSAFE_CHALLENGE_TERMS = [
  "perda rapida de peso",
  "perder 10kg",
  "emagrecer rapido",
  "jejum extremo",
  "nao comer",
  "restricao alimentar",
  "beber 10 litros",
  "excesso de agua",
  "treinar ate desmaiar",
  "dieta zero",
];

function assertSafeChallengeText(title: string, description: string) {
  const haystack = `${title} ${description}`
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  for (const term of UNSAFE_CHALLENGE_TERMS) {
    if (haystack.includes(term)) {
      throw new HttpError(
        400,
        "UNSAFE_CHALLENGE_BLOCKED",
        `Desafios não podem incentivar práticas inseguras ("${term}").`,
      );
    }
  }
}

export async function createSportEvent(
  creatorUserId: string,
  input: {
    title: string;
    description: string;
    eventType: SportEventType;
    eventDate: string;
    eventTime?: string | null;
    location?: string | null;
    city?: string | null;
    organizerName: string;
    organizationId?: string | null;
    maxParticipants?: number | null;
    rules?: string | null;
    externalUrl?: string | null;
  },
) {
  if (input.externalUrl) {
    try {
      const u = new URL(input.externalUrl);
      if (u.protocol !== "https:") throw new Error("invalid");
    } catch {
      throw new HttpError(400, "INVALID_URL", "Use uma URL HTTPS válida.");
    }
  }
  if (input.organizationId) {
    await assertOrgMemberAccess(creatorUserId, input.organizationId, true);
  }
  return db.sportEvent.create({
    data: {
      title: input.title.trim().slice(0, 140),
      description: input.description.trim().slice(0, 1500),
      eventType: input.eventType,
      eventDate: input.eventDate,
      eventTime: input.eventTime?.trim() || null,
      location: input.location?.trim() || null,
      city: input.city?.trim() || null,
      organizerName: input.organizerName.trim().slice(0, 120),
      createdByUserId: creatorUserId,
      organizationId: input.organizationId ?? null,
      maxParticipants: input.maxParticipants ?? null,
      rules: input.rules?.trim() || null,
      externalUrl: input.externalUrl?.trim() || null,
      status: "PUBLISHED",
    },
  });
}

export async function listSportEvents(userId?: string | null, city?: string) {
  const events = await db.sportEvent.findMany({
    where: {
      status: "PUBLISHED",
      ...(city ? { city: { contains: city.trim(), mode: "insensitive" } } : {}),
    },
    orderBy: [{ eventDate: "asc" }, { eventTime: "asc" }],
    take: 60,
    include: {
      _count: { select: { participations: { where: { status: "CONFIRMED" } } } },
      participations: userId
        ? { where: { userId }, select: { status: true } }
        : false,
    },
  });

  return events.map((e) => ({
    id: e.id,
    title: e.title,
    description: e.description,
    eventType: e.eventType,
    eventDate: e.eventDate,
    eventTime: e.eventTime,
    location: e.location,
    city: e.city,
    organizerName: e.organizerName,
    maxParticipants: e.maxParticipants,
    confirmedCount: e._count.participations,
    externalUrl: e.externalUrl,
    rules: e.rules,
    myStatus:
      Array.isArray(e.participations) && e.participations[0]
        ? e.participations[0].status
        : null,
  }));
}

export async function updateEventParticipation(params: {
  eventId: string;
  userId: string;
  studentId?: string | null;
  status: EventParticipationStatus;
}) {
  const event = await db.sportEvent.findUnique({ where: { id: params.eventId } });
  if (!event || event.status !== "PUBLISHED") {
    throw new HttpError(404, "EVENT_NOT_FOUND", "Evento esportivo não encontrado.");
  }

  const participation = await db.$transaction(
    async (tx) => {
      if (params.status === "CONFIRMED" && event.maxParticipants !== null) {
        const currentConfirmed = await tx.sportEventParticipation.count({
          where: { eventId: event.id, status: "CONFIRMED", userId: { not: params.userId } },
        });
        if (currentConfirmed >= event.maxParticipants) {
          throw new HttpError(409, "EVENT_FULL", "Limite de participantes atingido.");
        }
      }

      const row = await tx.sportEventParticipation.upsert({
        where: { eventId_userId: { eventId: event.id, userId: params.userId } },
        update: { status: params.status },
        create: { eventId: event.id, userId: params.userId, status: params.status },
      });

      // Sincroniza automaticamente eventos confirmados com a Minha Rotina do aluno
      if (params.studentId) {
        const existingItem = await tx.routineScheduledItem.findFirst({
          where: {
            studentId: params.studentId,
            title: event.title,
            scheduledDate: event.eventDate,
          },
        });
        if (params.status === "CONFIRMED") {
          if (!existingItem) {
            await tx.routineScheduledItem.create({
              data: {
                studentId: params.studentId,
                type: "HABIT",
                title: event.title,
                description: `Evento esportivo • ${event.organizerName}${event.location ? ` (${event.location})` : ""}`,
                scheduledDate: event.eventDate,
                scheduledTime: event.eventTime,
                status: "PENDING",
                metadataJson: { source: "SPORT_EVENT", eventId: event.id },
              },
            });
          } else if (existingItem.status === "CANCELLED") {
            await tx.routineScheduledItem.update({
              where: { id: existingItem.id },
              data: { status: "PENDING" },
            });
          }
        } else if (params.status === "CANCELLED" && existingItem) {
          await tx.routineScheduledItem.update({
            where: { id: existingItem.id },
            data: { status: "CANCELLED" },
          });
        }
      }

      return row;
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );

  if (params.status === "CONFIRMED") {
    await createNotification({
      userId: params.userId,
      type: "SPORT_EVENT_REMINDER",
      title: `Presença confirmada: ${event.title}`,
      body: `Agendado para ${event.eventDate}${event.eventTime ? ` às ${event.eventTime}` : ""} — adicionado à sua Rotina.`,
      linkUrl: "/app/rotina",
      dedupeKey: `event-confirm:${event.id}:${params.userId}`,
    }).catch(() => {});
  }

  return participation;
}

// ─── Desafios Coletivos Seguros (reaproveita StudentChallenge) ──

export async function createCollectiveChallenge(
  creatorUserId: string,
  studentIds: string[],
  input: {
    code: string;
    title: string;
    description: string;
    period: ChallengePeriod;
    metricType: ChallengeMetricType;
    targetValue: number;
    startDate: string;
    endDate: string;
    organizationId?: string | null;
    trainerId?: string | null;
    showRanking?: boolean;
  },
) {
  assertSafeChallengeText(input.title, input.description);

  if (input.endDate < input.startDate) {
    throw new HttpError(
      400,
      "INVALID_DATE_RANGE",
      "A data final do desafio deve ser igual ou posterior à data inicial.",
    );
  }
  if (input.organizationId) {
    await assertOrgMemberAccess(creatorUserId, input.organizationId, true);
  }

  // L-01: limites seguros por tipo de métrica para evitar metas extremas
  if (input.metricType === "HYDRATION_DAYS" && input.targetValue > 31) {
    throw new HttpError(400, "UNSAFE_CHALLENGE_BLOCKED", "Meta de dias de hidratação inválida.");
  }
  if (input.metricType === "WORKOUTS" && input.targetValue > 60) {
    throw new HttpError(400, "UNSAFE_CHALLENGE_BLOCKED", "Meta de treinos excede o limite seguro.");
  }
  if (input.metricType === "RUNNING_KM" && input.targetValue > 400) {
    throw new HttpError(400, "UNSAFE_CHALLENGE_BLOCKED", "Meta de corrida excede o limite seguro.");
  }
  if (input.metricType === "ROUTINE_DAYS" && input.targetValue > 31) {
    throw new HttpError(400, "UNSAFE_CHALLENGE_BLOCKED", "Meta de dias de rotina inválida.");
  }

  const created = [];
  for (const studentId of Array.from(new Set(studentIds))) {
    const row = await db.studentChallenge.upsert({
      where: {
        studentId_code_startDate: {
          studentId,
          code: input.code.trim().toUpperCase(),
          startDate: input.startDate,
        },
      },
      update: {},
      create: {
        studentId,
        trainerId: input.trainerId ?? null,
        organizationId: input.organizationId ?? null,
        createdByUserId: creatorUserId,
        scope: "COLLECTIVE_FUTURE",
        isCollective: true,
        showRanking: Boolean(input.showRanking),
        period: input.period,
        code: input.code.trim().toUpperCase(),
        title: input.title.trim().slice(0, 120),
        description: input.description.trim().slice(0, 600),
        metricType: input.metricType,
        targetValue: Math.max(1, input.targetValue),
        startDate: input.startDate,
        endDate: input.endDate,
        xpReward: 150,
      },
    });
    created.push(row);
  }
  return created;
}

export async function listCollectiveChallengesForStudent(studentId: string) {
  return db.studentChallenge.findMany({
    where: { studentId, isCollective: true },
    orderBy: [{ status: "asc" }, { endDate: "asc" }],
  });
}
