import {handleApiError} from "@/lib/api-utils";
import {readPrivateExerciseMedia} from "@/modules/exercises/media";
import {requireAuth} from "@/modules/tenant/guard";

export async function GET(request:Request,{params}:{params:Promise<{mediaId:string}>}) {
  try {
    const {mediaId}=await params;
    const {data,mimeType}=await readPrivateExerciseMedia(mediaId,await requireAuth());
    const headers = new Headers({
      "Content-Type":mimeType,
      "X-Content-Type-Options":"nosniff",
      "Cross-Origin-Resource-Policy":"same-origin",
      "Cache-Control":"private, no-store",
      "Accept-Ranges":"bytes",
    });
    const range=request.headers.get("range");
    if (range) {
      const match=/^bytes=(\d*)-(\d*)$/.exec(range);
      const start=match?.[1]?Number(match[1]):Math.max(0,data.length-Number(match?.[2]));
      const end=match?.[1]&&match[2]?Math.min(data.length-1,Number(match[2])):data.length-1;
      if (!match || !Number.isSafeInteger(start) || start>end) {
        headers.set("Content-Range","bytes */"+data.length);
        return new Response(null,{status:416,headers});
      }
      headers.set("Content-Range","bytes "+start+"-"+end+"/"+data.length);
      headers.set("Content-Length",String(end-start+1));
      return new Response(new Uint8Array(data.subarray(start,end+1)),{status:206,headers});
    }
    headers.set("Content-Length",String(data.length));
    return new Response(new Uint8Array(data),{headers});
  } catch(error) {
    return handleApiError(error);
  }
}
