import {db} from "@/lib/db";
import {sanitizePhone} from "./links";
export {buildContextualWhatsAppLink,type WhatsAppIntent} from "./links";

export async function getStudentWhatsAppContacts(studentId: string) {
  const [trainerLink, nutriLink] = await Promise.all([
    db.trainerStudent.findFirst({
      where: { studentId, status: "ACTIVE", trainer:{whatsappEnabled:true,whatsappNumber:{not:null},approvalStatus:"APPROVED",user:{isActive:true}} },
      include: {
        trainer: {
          select: {
            whatsappNumber: true,
            whatsappEnabled: true,
            user: { select: { name: true } },
          },
        },
      },
    }),
    db.nutritionistPatient.findFirst({
      where: { studentId, status: "ACTIVE", nutritionist:{whatsappEnabled:true,whatsappNumber:{not:null},approvalStatus:"APPROVED",user:{isActive:true}} },
      include: {
        nutritionist: {
          select: {
            whatsappNumber: true,
            whatsappEnabled: true,
            user: { select: { name: true } },
          },
        },
      },
    }),
  ]);

  const trainerPhone = trainerLink?.trainer.whatsappEnabled
    ? sanitizePhone(trainerLink.trainer.whatsappNumber)
    : null;
  const nutriPhone = nutriLink?.nutritionist.whatsappEnabled
    ? sanitizePhone(nutriLink.nutritionist.whatsappNumber)
    : null;

  return {
    trainer: trainerPhone
      ? { name: trainerLink!.trainer.user.name, phoneDigits: trainerPhone }
      : null,
    nutritionist: nutriPhone
      ? { name: nutriLink!.nutritionist.user.name, phoneDigits: nutriPhone }
      : null,
  };
}
