import { NextResponse } from "next/server";
import { handleWithingsCallback } from "@/modules/body-evolution/service";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const origin = url.origin;
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const oauthError = url.searchParams.get("error");

  if (oauthError || !code || !state) {
    return NextResponse.redirect(
      `${origin}/app/evolucao-corporal?tab=dispositivos&withings=error`,
    );
  }

  try {
    await handleWithingsCallback(code, state, origin);
    return NextResponse.redirect(
      `${origin}/app/evolucao-corporal?tab=dispositivos&withings=connected`,
    );
  } catch {
    return NextResponse.redirect(
      `${origin}/app/evolucao-corporal?tab=dispositivos&withings=error`,
    );
  }
}
