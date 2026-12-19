import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { getAdminFinanceDashboard } from "@/modules/billing/service";
import { assertRole, requireAuth } from "@/modules/tenant/guard";

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = String(value ?? "");
  const safe = /^[\s]*[=+\-@\t\r|]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    assertRole(user, ["ADMIN"]);
    const data = await getAdminFinanceDashboard();

    if (request.nextUrl.searchParams.get("format") === "csv") {
      const header = ["InvoiceId", "Cliente", "Email", "Plano", "Modalidade", "Status", "ValorLiquidoBRL", "Vencimento", "PagoEm"];
      const rows = data.invoices.map((i) =>
        [
          i.id,
          i.subscription.user.name,
          i.subscription.user.email,
          i.subscription.plan.name,
          i.subscription.plan.profileType,
          i.status,
          (i.netAmountCents / 100).toFixed(2),
          i.dueDate.toISOString().slice(0, 10),
          i.paidAt ? i.paidAt.toISOString().slice(0, 10) : "",
        ]
          .map(escapeCsvCell)
          .join(","),
      );
      const csv = [header.join(","), ...rows].join("\n");
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="apexfit-faturamento.csv"',
        },
      });
    }

    return NextResponse.json(data);
  } catch (error) {
    return handleApiError(error);
  }
}
