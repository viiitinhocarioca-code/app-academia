import { z } from "zod";
import zlib from "node:zlib";
import { Prisma } from "@/generated/prisma/client";
import { recordAuditLog } from "@/lib/audit";
import { generateOpaqueToken, hashPassword } from "@/lib/crypto";
import { db } from "@/lib/db";
import { assertCanAddActivePatient, assertCanAddActiveStudent } from "@/modules/billing/entitlements";
import { HttpError } from "@/modules/tenant/guard";

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_ROWS = 500;
const MAX_DECOMPRESSED_BYTES = 15 * 1024 * 1024; // Proteção contra zip-bomb

export const IMPORT_TEMPLATES: Record<string, { fileName: string; csv: string }> = {
  MEAL_PLANS: { fileName: "modelo-refeicoes.csv", csv: "studentEmail,planName,title,notes\n" },
  STUDENTS: {
    fileName: "modelo-alunos-apexfit.csv",
    csv: "name,email,goal,heightCm,weightKg\nJoão Exemplo,joao@exemplo.com,Hipertrofia,178,78\n",
  },
  WORKOUTS: {
    fileName: "modelo-fichas-apexfit.csv",
    csv: "studentEmail,planName,dayLabel,exerciseName,sets,repsRange,restSeconds,targetLoadKg\njoao@exemplo.com,Ficha A,A,Supino Reto com Barra,4,8-10,90\n",
  },
  ASSESSMENTS: {
    fileName: "modelo-avaliacoes-apexfit.csv",
    csv: "studentEmail,assessedAt,weightKg,bodyFatPct,notes\njoao@exemplo.com,2026-12-19,78,15.5,Avaliação inicial\n",
  },
};

function sanitizeCsvCell(v: string): string {
  return v.replace(/^[\s]*[=+\-@\t\r|]+/, "").trim();
}

export function parseCsvBuffer(buf: Buffer): Array<Record<string, string>> {
  const text = buf.toString("utf8").replace(/^\uFEFF/, "");
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];

  const delimiter = lines[0].includes(";") && !lines[0].includes(",") ? ";" : ",";
  const splitRow = (line: string): string[] => {
    const out: string[] = [];
    let cur = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === delimiter && !inQuotes) {
        out.push(sanitizeCsvCell(cur));
        cur = "";
      } else {
        cur += ch;
      }
    }
    out.push(sanitizeCsvCell(cur));
    if(inQuotes)throw new HttpError(400,"CSV_QUOTES","Revise as aspas. Use uma linha por registro.");
    return out;
  };

  if (lines.length > MAX_ROWS + 1 || text.includes("\0") || text.includes("\uFFFD")) throw new HttpError(400,"INVALID_CSV","Use CSV UTF-8 com até 500 registros.");
  const headers = splitRow(lines[0]);
  if (new Set(headers).size !== headers.length || headers.some(h=>!h)) throw new HttpError(400,"HEADERS","Revise os cabeçalhos.");
  return lines.slice(1, MAX_ROWS + 1).map((line) => {
    const cols = splitRow(line);
    if (cols.length > headers.length) throw new HttpError(400,"COLUMNS","Há colunas sem cabeçalho.");
    const row: Record<string, string> = {};
    headers.forEach((h, idx) => {
      if (h) row[h] = cols[idx] ?? "";
    });
    return row;
  });
}

/**
 * Parser XLSX mínimo e seguro usando apenas `node:zlib` (zero dependências externas).
 * Protege contra zip-bomb (teto de 15 MB descomprimido) e não expande entidades XML (sem XXE).
 */
export function parseXlsxBuffer(buf: Buffer): Array<Record<string, string>> {
  const entries = new Map<string, Buffer>();
  let offset = 0;
  let totalUncompressed = 0;

  while (offset + 30 <= buf.length) {
    const sig = buf.readUInt32LE(offset);
    if (sig !== 0x04034b50) break; // Local file header
    const compressionMethod = buf.readUInt16LE(offset + 8);
    const compressedSize = buf.readUInt32LE(offset + 18);
    const nameLen = buf.readUInt16LE(offset + 26);
    const extraLen = buf.readUInt16LE(offset + 28);
    const nameStart = offset + 30;
    const dataStart = nameStart + nameLen + extraLen;
    if (dataStart + compressedSize > buf.length) break;

    const fileName = buf.subarray(nameStart, nameStart + nameLen).toString("utf8");
    if(/vbaProject|externalLinks|embeddings/i.test(fileName))throw new HttpError(400,"UNSAFE_XLSX","Remova macros e objetos externos.");
    const rawSlice = buf.subarray(dataStart, dataStart + compressedSize);
    offset = dataStart + compressedSize;

    if (fileName === "xl/sharedStrings.xml" || fileName === "xl/worksheets/sheet1.xml") {
      let inflated: Buffer;
      if (compressionMethod === 0) {
        inflated = rawSlice;
      } else if (compressionMethod === 8) {
        try{inflated = zlib.inflateRawSync(rawSlice,{maxOutputLength:MAX_DECOMPRESSED_BYTES-totalUncompressed});}
        catch{throw new HttpError(400,"INVALID_XLSX","Arquivo inválido ou muito grande após descompressão.");}
      } else {
        continue;
      }
      totalUncompressed += inflated.length;
      if (totalUncompressed > MAX_DECOMPRESSED_BYTES) {
        throw new HttpError(400, "FILE_TOO_LARGE_EXPANDED", "Arquivo XLSX excede o limite seguro após descompressão.");
      }
      entries.set(fileName, inflated);
    }
  }

  const sheetXml = entries.get("xl/worksheets/sheet1.xml")?.toString("utf8");
  if (!sheetXml) {
    throw new HttpError(400, "INVALID_XLSX", "Planilha XLSX inválida ou sem sheet1.");
  }

  if(/<!DOCTYPE|<!ENTITY|<f\b/i.test(sheetXml)) throw new HttpError(400,"INVALID_XLSX","Use somente células de valores.");
  const sharedStrings: string[] = [];
  const ssXml = entries.get("xl/sharedStrings.xml")?.toString("utf8") ?? "";
  for (const si of ssXml.matchAll(/<si>([\s\S]*?)<\/si>/g)) {
    const tMatches = Array.from(si[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)).map((m) => m[1]);
    sharedStrings.push(tMatches.join(""));
  }

  const rows: string[][] = [];
  for (const rMatch of sheetXml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
    const cells: string[] = [];
    for (const cMatch of rMatch[1].matchAll(/<c([^>]*)>([\s\S]*?)<\/c>/g)) {
      const attrs = cMatch[1];
      const body = cMatch[2];
      const vMatch = body.match(/<v>([\s\S]*?)<\/v>/);
      const isMatch = body.match(/<t[^>]*>([\s\S]*?)<\/t>/);
      let val = "";
      if (attrs.includes('t="s"') && vMatch) {
        val = sharedStrings[Number(vMatch[1])] ?? "";
      } else if (vMatch) {
        val = vMatch[1];
      } else if (isMatch) {
        val = isMatch[1];
      }
      if (/<f\b/.test(body)) throw new HttpError(400,"FORMULA","Use somente valores na planilha.");
      const ref = attrs.match(/\br="([A-Z]+)\d+"/)?.[1];
      const col = ref ? [...ref].reduce((n,c)=>26*n+c.charCodeAt(0)-64,0)-1 : cells.length;
      if(col>100) throw new HttpError(400,"COLUMNS","Planilha muito larga.");
      cells[col] = sanitizeCsvCell(val);
    }
    if (cells.some((c) => c.length > 0)) rows.push(cells);
    if (rows.length > MAX_ROWS + 1) throw new HttpError(400,"ROWS","Máximo de 500 registros.");
  }

  if (rows.length < 2) return [];
  const headers = rows[0];
  if(new Set(headers).size!==headers.length||Array.from(headers).some(h=>!h)) throw new HttpError(400,"HEADERS","Revise os cabeçalhos da planilha.");
  return rows.slice(1).map((cols) => {
    if(cols.length>headers.length)throw new HttpError(400,"COLUMNS","Há colunas sem título.");
    const obj: Record<string, string> = {};
    headers.forEach((h, i) => {
      if (h) obj[h] = cols[i] ?? "";
    });
    return obj;
  });
}

export function extractTextFromPdfBuffer(buf: Buffer): string {
  if (!buf.subarray(0,5).equals(Buffer.from("%PDF-"))) throw new HttpError(400,"INVALID_PDF","PDF inválido.");
  const latin = buf.toString("latin1");
  const chunks: string[] = [];
  for (const m of latin.matchAll(/\(([^()\\]{2,200})\)\s*Tj/g)) {
    chunks.push(m[1]);
  }
  const text = chunks.join("\n").trim();
  if (!text) {
    throw new HttpError(
      400,
      "PDF_TEXT_UNAVAILABLE",
      "Não foi possível extrair texto selecionável deste PDF. Envie CSV, XLSX ou um PDF com texto pesquisável.",
    );
  }
  return text;
}

const studentEmail = z.email();
const planName = z.string().trim().min(1).max(120);
const workoutRow = z.object({studentEmail,planName,dayLabel:planName,sets:z.coerce.number().int().min(1).max(50),repsRange:planName,
  restSeconds:z.string().min(1).pipe(z.coerce.number<string>().int().min(0).max(3600)),
  targetLoadKg:z.preprocess(v=>v===""?undefined:v,z.coerce.number().min(0).max(1500).optional())});
const assessmentRow = z.object({studentEmail,assessedAt:z.iso.date(),weightKg:z.coerce.number().positive().max(1000),
  bodyFatPct:z.preprocess(v=>v===""?undefined:v,z.coerce.number().min(0).max(100).optional())});
const mealRow = z.object({studentEmail,planName,title:planName,notes:z.string().min(1).max(3000)});

export async function createImportPreviewJob(params: {
  actorUserId: string;
  fileName: string;
  fileFormat: "CSV" | "XLSX" | "PDF";
  targetType: "STUDENTS" | "WORKOUTS" | "ASSESSMENTS" | "MEAL_PLANS";
  contentBase64: string;
  professionalRole?:"TRAINER"|"NUTRITIONIST";
}) {
  const buf = Buffer.from(params.contentBase64, "base64");
  if (buf.length === 0 || buf.length > MAX_FILE_BYTES) {
    throw new HttpError(400, "INVALID_FILE_SIZE", "Arquivo vazio ou acima do limite de 5 MB.");
  }

  let parsedRows: Array<Record<string, string>> = [];
  if (params.fileFormat === "CSV") {
    parsedRows = parseCsvBuffer(buf);
  } else if (params.fileFormat === "XLSX") {
    parsedRows = parseXlsxBuffer(buf);
  } else {
    const text = extractTextFromPdfBuffer(buf);
    parsedRows = parseCsvBuffer(Buffer.from(text));
    if(!parsedRows.length) parsedRows = [{ rawText: text.slice(0,1500) }];
  }

  if (parsedRows.length === 0) {
    throw new HttpError(400, "EMPTY_IMPORT", "Nenhum registro encontrado no arquivo enviado.");
  }

  // Checa correspondências exatas de exercício (nunca mapeia correspondência incerta automaticamente)
  const existingEmails = new Set(
    params.targetType === "STUDENTS"
      ? (
          await db.user.findMany({
            where: {
              email: {
                in: parsedRows
                  .map((r) => (r.email ?? "").toLowerCase().trim())
                  .filter(Boolean),
              },
            },
            select: { email: true },
          })
        ).map((u) => u.email.toLowerCase())
      : [],
  );

  let validCount = 0;
  let dupCount = 0;
  let errCount = 0;
  const seenEmailsInFile = new Set<string>();

  const rowCreates = await Promise.all(
    parsedRows.map(async (raw, idx) => {
      let status = "VALID";
      let errorMsg: string | null = null;
      let mapped: Record<string, unknown> = { ...raw };
      delete mapped.matchedExerciseName; delete mapped.exerciseId;

      if (params.targetType === "STUDENTS") {
        const email = (raw.email ?? "").toLowerCase().trim();
        const name = (raw.name ?? "").trim();
        if (!name || !email || !z.email().safeParse(email).success || [raw.heightCm,raw.weightKg].some(v=>v && !(Number(v)>0 && Number(v)<1000))) {
          status = "ERROR";
          errorMsg = "Nome e e-mail válido são obrigatórios.";
          errCount++;
        } else if (existingEmails.has(email) || seenEmailsInFile.has(email)) {
          status = "DUPLICATE";
          errorMsg = existingEmails.has(email)
            ? "E-mail já cadastrado na plataforma."
            : "E-mail duplicado dentro do próprio arquivo.";
          dupCount++;
        } else {
          seenEmailsInFile.add(email);
          validCount++;
        }
      } else if (params.targetType === "WORKOUTS") {
        const exName = (raw.exerciseName ?? "").trim();
        if (!exName) {
          status = "ERROR";
          errorMsg = "Nome do exercício ausente.";
          errCount++;
        } else {
          const matches = await db.exercise.findMany({
            take: 2,
            where: {
              isActive: true, isCustom: false, trainerId: null, organizationId: null,
              ...(exName.startsWith("id:")?{id:exName.slice(3)}:{OR: [
                { namePt: { equals: exName, mode: "insensitive" } },
                { nameEn: { equals: exName, mode: "insensitive" } },
                { aliases: { has: exName } },
              ]}),
            },
            select: { id: true, namePt: true },
          });
          const match = matches.length === 1 ? matches[0] : null;
          if (!match) {
            status = "NEEDS_REVIEW";
            errorMsg = `Exercício "${exName}" sem correspondência exata — selecione manualmente antes de importar.`;
            errCount++;
          } else if (!workoutRow.safeParse(raw).success) {
            status="ERROR"; errorMsg="Confira aluno, ficha, dia, séries, repetições, descanso e carga."; errCount++;
          } else {
            mapped = { ...raw, exerciseId: match.id, matchedExerciseName: match.namePt };
            validCount++;
          }
        }
      } else if (!(params.targetType==="ASSESSMENTS"? assessmentRow : mealRow).safeParse(raw).success) {
        status="ERROR"; errorMsg="Revise os campos conforme o modelo."; errCount++;
      } else {
        validCount++;
      }

      return {
        rowIndex: idx + 1,
        rawDataJson: raw as Prisma.InputJsonValue,
        mappedJson: mapped as Prisma.InputJsonValue,
        status,
        errorMsg,
      };
    }),
  );

  // Uma ficha ou plano incompleto nunca deve ser gravado como se estivesse íntegro.
  if(["WORKOUTS","MEAL_PLANS"].includes(params.targetType)){
    const key=(r:Record<string,string>)=>JSON.stringify([r.studentEmail?.toLowerCase(),r.planName]);
    const incomplete=new Set(parsedRows.filter((_,i)=>rowCreates[i].status!=="VALID").map(key));
    rowCreates.forEach((row,i)=>{
      if(row.status==="VALID"&&incomplete.has(key(parsedRows[i]))){
        row.status="NEEDS_REVIEW";row.errorMsg="Corrija as outras linhas deste plano e gere uma nova prévia.";
        validCount--;errCount++;
      }
    });
  }
  const job = await db.dataImportJob.create({
    data: {
      createdByUserId: params.actorUserId,
      mappingJson:{professionalRole:params.professionalRole??null},
      fileName: params.fileName.trim().slice(0, 120),
      fileFormat: params.fileFormat,
      targetType: params.targetType,
      status: "PREVIEW",
      totalRows: parsedRows.length,
      validRows: validCount,
      duplicateRows: dupCount,
      errorRows: errCount,
      rows: { create: rowCreates },
    },
    include: { rows: { orderBy: { rowIndex: "asc" } } },
  });

  return job;
}

export async function commitImportJob(params: {
  actorUserId: string;
  trainerId: string | null;
  jobId: string;
}) {
  const job = await db.dataImportJob.findUnique({
    where: { id: params.jobId },
    include: { rows: { orderBy: { rowIndex: "asc" } } },
  });
  if (!job || job.createdByUserId !== params.actorUserId) {
    throw new HttpError(403, "FORBIDDEN_IMPORT", "Importação não encontrada.");
  }
  if (job.status === "COMMITTED" || job.status === "ROLLED_BACK") {
    throw new HttpError(400, "IMPORT_ALREADY_PROCESSED", "Esta importação já foi processada.");
  }

  // H-05: reivindicação atômica impede corrida de commit duplicado
  const claimedJob = await db.dataImportJob.updateMany({
    where: { id: job.id, createdByUserId: params.actorUserId, status: "PREVIEW" },
    data: { status: "PROCESSING" },
  });
  if (claimedJob.count !== 1) {
    throw new HttpError(409, "IMPORT_ALREADY_PROCESSING", "Esta importação já está sendo processada ou já foi finalizada.");
  }

  const owner = await db.user.findUniqueOrThrow({where:{id:params.actorUserId},select:{
    role:true, trainerProfile:{select:{id:true,approvalStatus:true}},nutritionistProfile:{select:{id:true,approvalStatus:true}}
  }});
  const role=(job.mappingJson as {professionalRole?:string}|null)?.professionalRole??owner.role;
  const trainerId=role==="TRAINER"&&owner.trainerProfile?.approvalStatus==="APPROVED"?owner.trainerProfile.id:undefined;
  const nutritionistId=role==="NUTRITIONIST"&&owner.nutritionistProfile?.approvalStatus==="APPROVED"?owner.nutritionistProfile.id:undefined;
  let imported=0,errors=0,duplicates=0;
  const createdEntityIds: Array<{type:string;id:string}>=[];
  const groups = new Map<string,typeof job.rows>();
  for(const row of job.rows){
    if(row.status!=="VALID") continue;
    const d=row.mappedJson as Record<string,string>;
    const key=["WORKOUTS","MEAL_PLANS"].includes(job.targetType)?JSON.stringify([d.studentEmail?.toLowerCase(),d.planName]):row.id;
    groups.set(key,[...(groups.get(key)??[]),row]);
  }
  for(const group of groups.values()){
    const rows=group.map(r=>r.mappedJson as Record<string,string>);
    const d=rows[0];
    const ids=group.map(r=>r.id);
    try{
      if(!trainerId&&!nutritionistId) throw new HttpError(403,"ROLE","Perfil profissional necessário.");
      let passwordHash="";
      if(job.targetType==="STUDENTS"){
        if(trainerId) await assertCanAddActiveStudent(trainerId);
        if(nutritionistId) await assertCanAddActivePatient(nutritionistId);
        passwordHash=await hashPassword(generateOpaqueToken(24));
      }
      const entity=await db.$transaction(async tx=>{
        const duplicate=()=>new HttpError(409,"DUPLICATE","Registro já existente.");
        let id:string;
        if(job.targetType==="STUDENTS"){
          const email=z.email().parse(d.email.trim().toLowerCase());
          if(await tx.user.findUnique({where:{email}})) throw duplicate();
          const user=await tx.user.create({data:{name:d.name.trim(),email,passwordHash,role:"STUDENT",studentProfile:{create:{
            goal:d.goal||null,heightCm:Number(d.heightCm)||null,weightKg:Number(d.weightKg)||null,
            ...(trainerId?{trainerLinks:{create:{trainerId,status:"ACTIVE"}}}:{nutritionistLinks:{create:{nutritionistId:nutritionistId!,status:"ACTIVE"}}})
          }}}});
          id=user.id;
        }else{
          const student=await tx.studentProfile.findFirst({where:{
            user:{email:d.studentEmail.trim().toLowerCase(),isActive:true},
            ...(trainerId?{trainerLinks:{some:{trainerId,status:"ACTIVE"}}}:{nutritionistLinks:{some:{nutritionistId,status:"ACTIVE"}}})
          },select:{id:true}});
          if(!student) throw new HttpError(403,"LINK","Vínculo ativo necessário.");
          const studentId=student.id;
          if(job.targetType==="WORKOUTS"&&trainerId){
            const name=planName.parse(d.planName);
            if(await tx.workoutPlan.findFirst({where:{trainerId,studentId,name}})) throw duplicate();
            const items=rows.map(r=>({...workoutRow.parse(r),exerciseId:z.string().min(1).parse(r.exerciseId)}));
            const exercises=[...new Set(items.map(i=>i.exerciseId))];
            if(await tx.exercise.count({where:{id:{in:exercises},isActive:true,isCustom:false,trainerId:null,organizationId:null}})!==exercises.length) throw new HttpError(409,"EXERCISE","Revise os exercícios.");
            const labels=[...new Set(items.map(i=>i.dayLabel))];
            id=(await tx.workoutPlan.create({data:{trainerId,studentId,name,status:"DRAFT",isActive:false,
              days:{create:labels.map((label,orderIndex)=>({label,name:label,orderIndex,exercises:{create:items.filter(i=>i.dayLabel===label).map(({exerciseId,sets,repsRange,restSeconds,targetLoadKg},index)=>({
                exerciseId,sets,repsRange,restSeconds,targetLoadKg,orderIndex:index,allowSubstitution:false,allowReorder:false
              }))}}))}
            }})).id;
          }else if(job.targetType==="ASSESSMENTS"&&trainerId){
            const {assessedAt:assessmentDate,weightKg,bodyFatPct}=assessmentRow.parse(d);
            if(await tx.physicalAssessment.findFirst({where:{studentId,trainerId,assessmentDate}})) throw duplicate();
            id=(await tx.physicalAssessment.create({data:{studentId,trainerId,assessmentDate,weightKg,notes:d.notes||null,compositionJson:bodyFatPct==null?{}:{bodyFatPct}}})).id;
          }else if(job.targetType==="MEAL_PLANS"&&nutritionistId){
            const name=planName.parse(d.planName);
            if(await tx.mealPlan.findFirst({where:{nutritionistId,studentId,name}})) throw duplicate();
            id=(await tx.mealPlan.create({data:{studentId,nutritionistId,name,meals:{create:rows.map((r,orderIndex)=>{
              const {title,notes}=mealRow.parse(r);
              return {title,notes,orderIndex,slotType:"CUSTOM" as const};
            })}}})).id;
          }else throw new HttpError(403,"ROLE","Modalidade fora do perfil profissional.");
        }
        await tx.dataImportRow.updateMany({where:{id:{in:ids}},data:{status:"IMPORTED",errorMsg:null}});
        return {type:job.targetType==="STUDENTS"?"USER":job.targetType,id};
      },{isolationLevel:"Serializable"});
      createdEntityIds.push(entity);
      imported+=ids.length;
    }catch(err){
      const duplicate=err instanceof HttpError&&err.code==="DUPLICATE";
      if(duplicate) duplicates+=ids.length;
      else errors+=ids.length;
      await db.dataImportRow.updateMany({where:{id:{in:ids}},data:{status:duplicate?"DUPLICATE":"ERROR",errorMsg:err instanceof HttpError?err.message:"Revise os dados e tente novamente."}});
    }
  }

  const finalStatus =
    imported === 0 && errors > 0
      ? "FAILED"
      : errors > 0 || job.errorRows > 0
        ? "PARTIAL"
        : "COMMITTED";

  const updated = await db.dataImportJob.update({
    where: { id: job.id },
    data: {
      status: finalStatus,
      importedRows: job.importedRows + imported,
      errorRows: errors + job.errorRows, duplicateRows:job.duplicateRows+duplicates,
      createdEntityIds: createdEntityIds as unknown as Prisma.InputJsonValue,
      committedAt: new Date(),
    },
    include: { rows: { orderBy: { rowIndex: "asc" } } },
  });

  await recordAuditLog({
    actorUserId: params.actorUserId,
    action: "DATA_IMPORT_COMMITTED",
    entityType: "DataImportJob",
    entityId: job.id,
    metadata: { imported, errors, status: finalStatus },
  });

  return updated;
}

export async function rollbackImportJob(actorUserId: string, jobId: string) {
  const job = await db.dataImportJob.findUnique({ where: { id: jobId } });
  if (!job || job.createdByUserId !== actorUserId) {
    throw new HttpError(403, "FORBIDDEN_IMPORT", "Importação não encontrada.");
  }
  if(job.targetType!=="STUDENTS") throw new HttpError(409,"REVIEW","Revise os rascunhos no módulo de origem.");
  const removed=await db.$transaction(async tx=>{
  const claimedRollback = await tx.dataImportJob.updateMany({
    where: { id: job.id, createdByUserId: actorUserId, status: { in: ["COMMITTED", "PARTIAL"] } },
    data: { status: "ROLLED_BACK", rolledBackAt: new Date() },
  });
  if (claimedRollback.count !== 1) {
    throw new HttpError(409, "IMPORT_ALREADY_ROLLED_BACK", "Esta importação já foi desfeita ou não pode sofrer rollback.");
  }
  const entities = (Array.isArray(job.createdEntityIds) ? job.createdEntityIds : []) as Array<{
    type: string;
    id: string;
  }>;
  let removed = 0;
  for (const ent of entities) {
    if (ent.type === "USER") {
      // Revoga somente o vínculo criado pela importação. Preserva a conta e os históricos.
      const [trainer, nutri]=await Promise.all([
        tx.trainerStudent.updateMany({where:{trainer:{userId:actorUserId},student:{userId:ent.id},status:"ACTIVE",createdAt:{lte:job.committedAt!}},data:{status:"ARCHIVED"}}),
        tx.nutritionistPatient.updateMany({where:{nutritionist:{userId:actorUserId},student:{userId:ent.id},status:"ACTIVE",createdAt:{lte:job.committedAt!}},data:{status:"ARCHIVED"}})
      ]);
      removed+=trainer.count+nutri.count;
    }
  }
  return removed;
  },{timeout:30000});
  const updated = await db.dataImportJob.findUniqueOrThrow({ where: { id: job.id } });
  await recordAuditLog({
    actorUserId,
    action: "DATA_IMPORT_ROLLED_BACK",
    entityType: "DataImportJob",
    entityId: job.id,
    metadata: { removed },
  });
  return { job: updated, removedCount: removed };
}

export async function listImportJobs(actorUserId: string) {
  return db.dataImportJob.findMany({
    where: { createdByUserId: actorUserId },
    orderBy: { createdAt: "desc" },
    take: 30,
  });
}
