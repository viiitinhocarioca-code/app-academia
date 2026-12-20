import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { getConsultingDashboard } from "@/modules/consulting/service";
import { assertRole, requireAuth } from "@/modules/tenant/guard";

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = String(value ?? "");
  const safe = /^[\s]*[=+\-@\t\r|]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["TRAINER", "NUTRITIONIST", "ADMIN"]);
    const data = await getConsultingDashboard(user.id);

    if (request.nextUrl.searchParams.get("format") === "csv") {
      const header = ["InvoiceId", "Aluno", "Plano", "Status", "Origem", "ValorBRL", "PagoBRL", "Vencimento"];
      const rows = data.invoices.map((i) =>
        [
          i.id,
          i.contract.student.name,
          i.contract.plan.name,
          i.status,
          i.paymentSource,
          (i.amountCents / 100).toFixed(2),
          (i.paidAmountCents / 100).toFixed(2),
          i.dueDate.toISOString().slice(0, 10),
        ]
          .map(escapeCsvCell)
          .join(","),
      );
      return new NextResponse([header.join(","), ...rows].join("\n"), {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="consultoria-financeiro.csv"',
        },
      });
    }

    return NextResponse.json(data);
  } catch (error) {
    return handleApiError(error);
  }
}
