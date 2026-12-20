
import {z} from "zod";
import {TRAINING_METHODS} from "./training-methods";

export const alternative = z.object({
  exerciseId:z.string().min(1),
  sets:z.number().int().min(1).max(20),
  repsRange:z.string().trim().min(1).max(60),
  restSeconds:z.number().int().min(0).max(600),
  targetLoadKg:z.number().min(0).max(2000).nullable(),
  restrictionsReviewed:z.boolean().optional(),
  notes:z.string().trim().max(300).optional(),
}).refine(a=>a.targetLoadKg!=null || !!a.notes,"Defina a carga ou indique como escolhê-la.");
export const advancedFields = {
  methodConfigJson:z.object({
    subSets:z.number().int().min(1).max(4),
    shortPauseSeconds:z.number().int().min(0).max(180),
  }).nullable().optional(),
  trainingMethod:z.enum(TRAINING_METHODS.map(m=>m.code)).optional(),
  allowReorder:z.boolean().optional(),
  allowSubstitution:z.boolean().optional(),
  blockId:z.string().trim().min(1).max(60).nullable().optional(),
  blockedAlternativeIds:z.array(z.string().min(1)).max(20).optional(),
  alternativeConfigsJson:z.array(alternative).max(5).optional(),
};
export type AdvancedPrescription = z.infer<z.ZodObject<typeof advancedFields>>;
