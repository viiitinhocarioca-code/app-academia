import { NextResponse } from "next/server";
import { processWithingsWebhook } from "@/modules/body-evolution/service";

export async function HEAD() {
  return new NextResponse(null, { status: 200 });
}

export async function POST(req: Request) {
  try {
    const contentType = req.headers.get("content-type") ?? "";
    let externalUserId = "";
    if (contentType.includes("application/x-www-form-urlencoded")) {
      const form = await req.formData();
      externalUserId = String(form.get("userid") ?? "");
    } else {
      const body = (await req.json().catch(() => ({}))) as { userid?: string | number };
      externalUserId = String(body.userid ?? "");
    }

    if (!externalUserId) {
      return NextResponse.json({ ok: true, ignored: true });
    }
    const result = await processWithingsWebhook(externalUserId);
    return NextResponse.json({ ok: true, ...result });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
