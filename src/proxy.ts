import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

/**
 * Proxy do Next.js 16: aplica cabeçalhos de segurança HTTP padrão
 * em todas as respostas da plataforma.
 */
export function proxy(request: NextRequest) {
  const response = NextResponse.next();

  const isProd = process.env.NODE_ENV === "production";

  response.headers.set("X-Content-Type-Options", "nosniff");
  if (isProd) {
    response.headers.set("X-Frame-Options", "DENY");
  }
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=(self)",
  );
  const frameAncestors = isProd
    ? "frame-ancestors 'none'"
    : "frame-ancestors 'self' http://localhost:* http://127.0.0.1:* http://192.168.*:* https://*.googleusercontent.com file: null";
  response.headers.set(
    "Content-Security-Policy",
    `default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; font-src 'self' data:; connect-src 'self'; worker-src 'self'; frame-src 'self'; ${frameAncestors}; base-uri 'self'; form-action 'self'`,
  );
  if (isProd) {
    response.headers.set(
      "Strict-Transport-Security",
      "max-age=31536000; includeSubDomains",
    );
  }

  // Evita cache de endpoints e rotas privadas autenticadas
  const p = request.nextUrl.pathname;
  if (
    p.startsWith("/api/") ||
    p.startsWith("/app") ||
    p.startsWith("/personal") ||
    p.startsWith("/clinica") ||
    p.startsWith("/nutri") ||
    p.startsWith("/admin")
  ) {
    response.headers.set("Cache-Control", "no-store");
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
