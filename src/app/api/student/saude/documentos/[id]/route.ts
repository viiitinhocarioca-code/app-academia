import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { readHealthDocument, verifyDocumentToken } from "@/modules/saude/document-storage";
import { getDocumentForServing, logDeniedDocumentAccess } from "@/modules/saude/management";
import { HttpError, getStudentScopeId, requireAuth } from "@/modules/tenant/guard";

/**
 * Entrega um documento do cofre. Exige: sessão do próprio aluno + token temporário
 * (5 min) emitido para esse usuário + documento pertencente a ele. Nada fica em URL pública.
 */
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  let userId: string | null = null;
  try {
    const user = await requireAuth();
    userId = user.id;
    const studentId = getStudentScopeId(user);
    const url = new URL(request.url);
    const token = url.searchParams.get("t") ?? "";
    if (!verifyDocumentToken(token, id, user.id)) {
      throw new HttpError(403, "DOCUMENT_TOKEN_INVALID", "Link expirado. Abra o documento novamente.");
    }
    const download = url.searchParams.get("download") === "1";
    const doc = await getDocumentForServing(studentId, user.id, id, download ? "DOWNLOAD" : "VIEW");
    const buffer = await readHealthDocument(doc.storageKey);
    const ext = doc.mimeType === "application/pdf" ? "pdf" : doc.mimeType.split("/")[1];
    const safeName = doc.title.replace(/[^\p{L}\p{N} _-]/gu, "").slice(0, 60) || "documento";
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": doc.mimeType,
        "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${encodeURIComponent(safeName)}.${ext}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
      },
    });
  } catch (error) {
    if (error instanceof HttpError && (error.status === 403 || error.status === 404)) {
      await logDeniedDocumentAccess(id, userId).catch(() => {});
    }
    return handleApiError(error);
  }
}
