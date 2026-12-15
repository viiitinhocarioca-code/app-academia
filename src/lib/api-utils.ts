import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { HttpError } from "@/modules/tenant/guard";

export function handleApiError(error: unknown) {
  if (error instanceof HttpError) {
    return NextResponse.json(
      { error: error.message, code: error.code },
      { status: error.status },
    );
  }

  if (error instanceof ZodError) {
    return NextResponse.json(
      {
        error: "Dados inválidos na requisição.",
        code: "VALIDATION_ERROR",
        issues: error.issues.map((i) => ({
          path: i.path.join("."),
          message: i.message,
        })),
      },
      { status: 400 },
    );
  }

  console.error("[API_ERROR]", error);
  return NextResponse.json(
    { error: "Erro interno no servidor.", code: "INTERNAL_ERROR" },
    { status: 500 },
  );
}
