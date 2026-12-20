/**
 * Catálogo oficial dos 15 métodos de treinamento avançados (Etapa 4.1-A)
 * e gerador de instruções passo a passo em linguagem simples para o aluno.
 */

export type TrainingMethodCode =
  | "TRADITIONAL"
  | "WARMUP"
  | "PREPARATORY"
  | "DROP_SET"
  | "BI_SET"
  | "TRI_SET"
  | "SUPER_SET"
  | "REST_PAUSE"
  | "PYRAMID_ASC"
  | "PYRAMID_DESC"
  | "CIRCUIT"
  | "ISOMETRIC"
  | "CADENCE"
  | "TIME_BASED"
  | "RPE_RIR";

export interface TrainingMethodDefinition {
  code: TrainingMethodCode;
  labelPt: string;
  shortDesc: string;
  lockBlockOrder: boolean;
  requiresSubSets: boolean;
}

export const TRAINING_METHODS: TrainingMethodDefinition[] = [
  { code: "TRADITIONAL", labelPt: "Séries Tradicionais", shortDesc: "Execução padrão com intervalo fixo entre séries.", lockBlockOrder: false, requiresSubSets: false },
  { code: "WARMUP", labelPt: "Aquecimento", shortDesc: "Séries leves para preparar articulações e sistema nervoso.", lockBlockOrder: true, requiresSubSets: false },
  { code: "PREPARATORY", labelPt: "Preparatória (Feeder)", shortDesc: "Séries progressivas até a carga de trabalho.", lockBlockOrder: true, requiresSubSets: false },
  { code: "DROP_SET", labelPt: "Drop Set", shortDesc: "Reduza a carga sem descanso logo após concluir a etapa principal.", lockBlockOrder: false, requiresSubSets: true },
  { code: "BI_SET", labelPt: "Bi-Set", shortDesc: "Dois exercícios em sequência sem pausa; descanse ao finalizar o par.", lockBlockOrder: true, requiresSubSets: false },
  { code: "TRI_SET", labelPt: "Tri-Set", shortDesc: "Três exercícios em sequência antes do intervalo.", lockBlockOrder: true, requiresSubSets: false },
  { code: "SUPER_SET", labelPt: "Supersérie", shortDesc: "Dois exercícios agonista/antagonista executados sem pausa.", lockBlockOrder: true, requiresSubSets: false },
  { code: "REST_PAUSE", labelPt: "Rest-Pause", shortDesc: "Pausa curta (10-20s) e retomada imediata com a mesma carga.", lockBlockOrder: false, requiresSubSets: true },
  { code: "PYRAMID_ASC", labelPt: "Pirâmide Crescente", shortDesc: "Aumente a carga e reduza as repetições a cada série.", lockBlockOrder: false, requiresSubSets: false },
  { code: "PYRAMID_DESC", labelPt: "Pirâmide Decrescente", shortDesc: "Comece mais pesado e reduza a carga aumentando as repetições.", lockBlockOrder: false, requiresSubSets: false },
  { code: "CIRCUIT", labelPt: "Circuito", shortDesc: "Estações em sequência contínua com descanso ao fim da volta.", lockBlockOrder: true, requiresSubSets: false },
  { code: "ISOMETRIC", labelPt: "Isometria", shortDesc: "Mantenha a posição pelo tempo prescrito sem movimento.", lockBlockOrder: false, requiresSubSets: false },
  { code: "CADENCE", labelPt: "Cadência Controlada", shortDesc: "Controle o tempo de descida, pausa e subida (ex.: 3-1-2).", lockBlockOrder: false, requiresSubSets: false },
  { code: "TIME_BASED", labelPt: "Por Duração", shortDesc: "Execute continuamente durante o tempo estipulado.", lockBlockOrder: false, requiresSubSets: false },
  { code: "RPE_RIR", labelPt: "RPE / RIR", shortDesc: "Ajuste o esforço pela escala de percepção ou repetições na reserva.", lockBlockOrder: false, requiresSubSets: false },
];

export const PROTECTED_BLOCK_METHODS = new Set<string>([
  "WARMUP",
  "PREPARATORY",
  "BI_SET",
  "TRI_SET",
  "SUPER_SET",
  "CIRCUIT",
]);

export function getTrainingMethodDefinition(code: string | null | undefined): TrainingMethodDefinition {
  return (
    TRAINING_METHODS.find((m) => m.code === code) ?? TRAINING_METHODS[0]
  );
}

export interface MethodStepGuidance {
  stepNumber: number;
  label: string;
  instruction: string;
}

export function buildMethodStepGuidance(
  methodCode: string | null | undefined,
  config?: {
    drops?: number;
    dropReductionPct?: number;
    restPauseSeconds?: number;
    cadence?: string;
    holdSeconds?: number;
    rpeTarget?: number;
    rirTarget?: number;
    partnerLabel?: string;
  } | null,
): MethodStepGuidance[] {
  const code = (methodCode ?? "TRADITIONAL").toUpperCase();
  switch (code) {
    case "DROP_SET": {
      const drops = config?.drops ?? 1;
      const pct = config?.dropReductionPct ?? 20;
      const steps: MethodStepGuidance[] = [
        {
          stepNumber: 1,
          label: "Etapa principal",
          instruction: "Execute as repetições prescritas com controle até a meta do personal.",
        },
      ];
      for (let i = 1; i <= drops; i++) {
        steps.push({
          stepNumber: i + 1,
          label: `Drop ${i}`,
          instruction: `Reduza cerca de ${pct}% da carga e siga imediatamente sem descansar.`,
        });
      }
      steps.push({
        stepNumber: drops + 2,
        label: "Descanso",
        instruction: "Finalize o bloco e inicie o cronômetro de descanso programado.",
      });
      return steps;
    }
    case "REST_PAUSE":
      return [
        { stepNumber: 1, label: "Série inicial", instruction: "Execute até a faixa prescrita mantendo boa técnica." },
        { stepNumber: 2, label: "Pausa curta", instruction: `Descanse ${config?.restPauseSeconds ?? 15}s sem trocar a carga.` },
        { stepNumber: 3, label: "Retomada", instruction: "Execute as repetições extras prescritas e depois inicie o descanso completo." },
      ];
    case "BI_SET":
    case "SUPER_SET":
      return [
        { stepNumber: 1, label: "Exercício A", instruction: "Execute o primeiro exercício do bloco." },
        { stepNumber: 2, label: "Exercício B", instruction: `Passe sem pausa para ${config?.partnerLabel ?? "o próximo exercício do bloco"}.` },
        { stepNumber: 3, label: "Descanso", instruction: "Após concluir o par, inicie o descanso e repita a sequência." },
      ];
    case "TRI_SET":
    case "CIRCUIT":
      return [
        { stepNumber: 1, label: "Sequência do bloco", instruction: "Execute todos os exercícios agrupados em ordem, sem pausas longas." },
        { stepNumber: 2, label: "Descanso da volta", instruction: "Ao concluir o último exercício do grupo, faça o intervalo programado." },
      ];
    case "ISOMETRIC":
      return [
        { stepNumber: 1, label: "Posição estática", instruction: `Sustente a contração com respiração controlada por ${config?.holdSeconds ?? 30}s.` },
        { stepNumber: 2, label: "Descanso", instruction: "Retorne com cuidado e inicie o intervalo." },
      ];
    case "CADENCE":
      return [
        { stepNumber: 1, label: "Ritmo prescrito", instruction: `Siga a cadência ${config?.cadence ?? "3-1-2"} (descida - pausa - subida).` },
        { stepNumber: 2, label: "Descanso", instruction: "Conclua a série e aguarde o cronômetro." },
      ];
    case "RPE_RIR":
      return [
        {
          stepNumber: 1,
          label: "Controle de esforço",
          instruction: config?.rirTarget !== undefined
            ? `Pare restando cerca de ${config.rirTarget} repetição(ões) na reserva (RIR).`
            : `Mantenha o esforço próximo de RPE ${config?.rpeTarget ?? 8}/10.`,
        },
      ];
    default:
      return [
        { stepNumber: 1, label: "Execução", instruction: "Execute com postura firme e amplitude confortável." },
        { stepNumber: 2, label: "Descanso", instruction: "Ao tocar em Concluir série, o cronômetro inicia automaticamente." },
      ];
  }
}

/** A sessão usa um número sequencial por registro para edição e desfazer. */
export function stageInfo(method:string | undefined, config:Record<string,unknown> | null | undefined, index:number){
  const count = Number(config?.subSets);
  if ((method!=="DROP_SET" && method!=="REST_PAUSE") || !Number.isInteger(count) || count<1 || count>4) return null;
  const subSetIndex=index%(count+1);
  const round=Math.floor(index/(count+1))+1;
  const step = subSetIndex===0?"principal":(method==="DROP_SET"?"redução ":"retomada ")+subSetIndex;
  return {
    subSetIndex,
    stageLabel:"Série "+round+" · "+step,
    restSeconds:subSetIndex===count?null:method==="DROP_SET"?0:Number(config?.shortPauseSeconds),
  };
}
