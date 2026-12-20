import { db } from "@/lib/db";
import { assertOrgMemberAccess } from "@/modules/organizations/service";
import { HttpError } from "@/modules/tenant/guard";

export const GYM_ENVIRONMENT_TYPES = [
  "CONVENTIONAL",
  "HOTEL",
  "CONDO",
  "STUDIO",
  "HOME",
  "OUTDOOR",
] as const;

export async function createGymFacility(
  creatorUserId: string,
  input: {
    name: string;
    unitName?: string | null;
    environmentType: (typeof GYM_ENVIRONMENT_TYPES)[number];
    city?: string | null;
    state?: string | null;
    photoUrls?:string[];
    address?: string | null;
    organizationId?: string | null;
    trainerId?: string | null;
    isPublic?: boolean;
  },
) {
  if (input.organizationId) {
    await assertOrgMemberAccess(creatorUserId, input.organizationId, true);
  }
  return db.gymFacility.create({
    data: {
      name: input.name.trim().slice(0, 120),
      unitName: input.unitName?.trim() || null,
      environmentType: input.environmentType,
      city: input.city?.trim() || null,
      state: input.state?.trim() || null,
      photoUrls: input.photoUrls??[],
      address: input.address?.trim() || null,
      organizationId: input.organizationId ?? null,
      trainerId: input.trainerId ?? null,
      createdByUserId: creatorUserId,
      isPublic: Boolean(input.isPublic),
    },
    include: {
      equipment: { include: { equipment: true } },
    },
  });
}

export async function listGymsForUser(params: {
  userId: string;
  trainerId?: string | null;
  environmentType?: string | null;
}) {
  return db.gymFacility.findMany({
    where: {
      ...(params.environmentType ? { environmentType: params.environmentType } : {}),
      OR: [
        { isPublic: true },
        { createdByUserId: params.userId },
        ...(params.trainerId ? [{ trainerId: params.trainerId }] : []),
        { organization: { members: { some: { userId: params.userId } } } },
        { trainer:{studentLinks:{some:{status:"ACTIVE",student:{userId:params.userId}}}} },
        { organization:{patients:{some:{status:"ACTIVE",student:{userId:params.userId}}}} },
      ],
    },
    include: {
      equipment: { include: { equipment: true } },
      _count: { select: { equipment: true, studentLinks: true } },
    },
    orderBy: [{ name: "asc" }],
  });
}

export async function addEquipmentToGym(
  actorUserId: string,
  gymId: string,
  input: {
    equipmentId: string;
    brand?: string | null;
    modelName?: string | null;
    category?: string | null;
    notes?: string | null;
    quantity?: number;
    associatedExIds?: string[];
  },
) {
  const gym = await db.gymFacility.findUnique({ where: { id: gymId } });
  if (!gym) {
    throw new HttpError(404, "GYM_NOT_FOUND", "Academia ou ambiente não encontrado.");
  }
  const canManage =
    gym.createdByUserId === actorUserId ||
    (gym.organizationId
      ? await assertOrgMemberAccess(actorUserId, gym.organizationId, true)
          .then(() => true)
          .catch(() => false)
      : false);
  if (!canManage) {
    throw new HttpError(403, "FORBIDDEN_GYM", "Sem permissão para gerenciar equipamentos deste local.");
  }

  const eq = await db.equipment.findUnique({ where: { id: input.equipmentId } });
  if (!eq) {
    throw new HttpError(404, "EQUIPMENT_NOT_FOUND", "Equipamento não encontrado.");
  }

  const modelKey = input.modelName?.trim() || "";
  return db.gymEquipmentItem.upsert({
    where: {
      gymId_equipmentId_modelName: {
        gymId,
        equipmentId: input.equipmentId,
        modelName: modelKey,
      },
    },
    update: {
      brand: input.brand?.trim() || null,
      category: input.category?.trim() || null,
      notes: input.notes?.trim() || null,
      quantity: Math.max(1, Math.min(200, input.quantity ?? 1)),
      ...(input.associatedExIds ? {associatedExIds:input.associatedExIds} : {}),
    },
    create: {
      gymId,
      equipmentId: input.equipmentId,
      brand: input.brand?.trim() || null,
      modelName: modelKey,
      category: input.category?.trim() || null,
      notes: input.notes?.trim() || null,
      quantity: Math.max(1, Math.min(200, input.quantity ?? 1)),
      associatedExIds: input.associatedExIds ?? [],
    },
    include: { equipment: true },
  });
}

export async function linkStudentToGym(params: {
  studentId: string;
  gymId: string;
  isPrimary?: boolean;
  setActive?: boolean;
}) {
  const [gym, student] = await Promise.all([
    db.gymFacility.findUnique({ where: { id: params.gymId } }),
    db.studentProfile.findUnique({
      where: { id: params.studentId },
      select: { userId: true },
    }),
  ]);
  if (!gym || !student) {
    throw new HttpError(404, "GYM_NOT_FOUND", "Academia não encontrada.");
  }

  // H-02: aluno só pode vincular-se a academia pública, própria, do seu personal ou da sua organização
  if (!gym.isPublic && gym.createdByUserId !== student.userId) {
    const [trainerLink, orgPatient] = await Promise.all([
      gym.trainerId
        ? db.trainerStudent.findFirst({
            where: { trainerId: gym.trainerId, studentId: params.studentId, status: "ACTIVE" },
            select: { id: true },
          })
        : null,
      gym.organizationId
        ? db.organizationPatient.findUnique({
            where: {
              status:"ACTIVE",
              organizationId_studentId: {
                organizationId: gym.organizationId,
                studentId: params.studentId,
              },
            },
            select: { id: true },
          })
        : null,
    ]);
    if (!trainerLink && !orgPatient) {
      throw new HttpError(
        403,
        "FORBIDDEN_GYM",
        "Você não possui autorização para se vincular a este ambiente privado.",
      );
    }
  }

  await db.$transaction(async (tx) => {
    if (params.isPrimary) {
      await tx.studentGymLink.updateMany({
        where: { studentId: params.studentId },
        data: { isPrimary: false },
      });
    }
    await tx.studentGymLink.upsert({
      where: { studentId_gymId: { studentId: params.studentId, gymId: params.gymId } },
      update: { ...(params.isPrimary !== undefined ? { isPrimary: params.isPrimary } : {}) },
      create: { studentId: params.studentId, gymId: params.gymId, isPrimary: Boolean(params.isPrimary) },
    });
    if (params.isPrimary || params.setActive) {
      await tx.studentProfile.update({
        where: { id: params.studentId },
        data: {
          ...(params.isPrimary ? { primaryGymId: params.gymId } : {}),
          ...(params.setActive ? { activeGymId: params.gymId } : {}),
        },
      });
    }
  });

  return getStudentGymContext(params.studentId);
}

export async function getStudentGymContext(studentId: string) {
  const [profile, links] = await Promise.all([
    db.studentProfile.findUnique({
      where: { id: studentId },
      select: {
        primaryGymId: true,
        activeGymId: true,
        travelModeActive: true,
        travelEnvironmentType: true,
      },
    }),
    db.studentGymLink.findMany({
      where: { studentId,gym:{OR:[{isPublic:true},{creator:{studentProfile:{id:studentId}}},
        {trainer:{studentLinks:{some:{studentId,status:"ACTIVE"}}}},
        {organization:{patients:{some:{studentId,status:"ACTIVE"}}}}]} },
      include: {
        gym: {
          include: {
            _count: { select: { equipment: true } },
            equipment: { include: { equipment: { select: { id: true, namePt: true, slug: true } } } },
          },
        },
      },
      orderBy: [{ isPrimary: "desc" }, { createdAt: "desc" }],
    }),
  ]);
  return {
    ...profile,
    alternativePrograms:profile?.travelModeActive?await travelPrograms(studentId,profile.travelEnvironmentType):[],
    gyms: links.map((l) => ({
      ...l.gym,
      isPrimary: l.isPrimary,
      isActive: profile?.activeGymId === l.gymId,
      equipmentCount: l.gym._count.equipment,
    })),
    realtimeAvailabilityNotice:
      "A disponibilidade de aparelhos em tempo real não é presumida — a ocupação é informada pelo próprio aluno.",
  };
}

export async function setStudentTravelMode(params: {
  studentId: string;
  active: boolean;
  environmentType?: (typeof GYM_ENVIRONMENT_TYPES)[number] | null;
}) {
  const updated = await db.studentProfile.update({
    where: { id: params.studentId },
    data: {
      travelModeActive: params.active,
      travelEnvironmentType: params.active
        ? (params.environmentType ?? "HOTEL")
        : null,
    },
    select: {
      travelModeActive: true,
      travelEnvironmentType: true,
    },
  });

  // Sugere apenas programas alternativos previamente validados/autorizados para o ambiente
  // (NUNCA substitui automaticamente o programa principal do aluno)
  const alternativePrograms = params.active?await travelPrograms(params.studentId,updated.travelEnvironmentType):[];

  return {
    ...updated,
    alternativePrograms,
    notice:
      "O modo viagem apenas sugere alternativas compatíveis — sua ficha principal não é substituída sem autorização do personal.",
  };
}

async function travelPrograms(studentId:string,environmentType:string|null){
  if(!environmentType)return [];
  const profile=await db.studentProfile.findUniqueOrThrow({where:{id:studentId},select:{
    activeGymId:true,trainerLinks:{where:{status:"ACTIVE"},select:{trainerId:true}},
    organizationPatients:{where:{status:"ACTIVE"},select:{organizationId:true}}
  }});
  if(!profile.activeGymId)return [];
  const gym=await db.gymFacility.findFirst({where:{id:profile.activeGymId,environmentType,studentLinks:{some:{studentId}}},
    select:{equipment:{select:{equipment:{select:{namePt:true}}}}}});
  if(!gym)return [];
  const plans=await db.workoutPlan.findMany({where:{studentId,trainerId:{in:profile.trainerLinks.map(l=>l.trainerId)},
    status:"PUBLISHED",isActive:true,startsAt:{lte:new Date()},OR:[{endsAt:null},{endsAt:{gte:new Date()}}],programId:{not:null}},
    select:{programId:true,trainer:{select:{userId:true}}}});
  const programs=await db.trainingProgram.findMany({
    where:{id:{in:plans.flatMap(p=>p.programId?[p.programId]:[])},environmentType,isArchived:false,validationStatus:"VALIDATED",
      OR:[{scope:"OFFICIAL"},{scope:"ORGANIZATION",organizationId:{in:profile.organizationPatients.map(p=>p.organizationId)}},
        ...plans.map(p=>({scope:"PRIVATE",id:p.programId!,authorUserId:p.trainer.userId}))]},
    select:{id:true,name:true,category:true,frequencyPerWeek:true,estimatedMinutes:true,environmentType:true,validationStatus:true,requiredEquipment:true}
  });
  const available=new Set(gym.equipment.map(i=>i.equipment.namePt.toLowerCase()));
  return programs.filter(p=>p.requiredEquipment.every(e=>available.has(e.trim().toLowerCase())));
}
