import {
  formatDeltaPt,
  formatSourceLabelPt,
  type BodyComparisonResult,
  type BodyDataSourceType,
} from "./contracts";

export interface BodyReportPayload {
  studentName: string;
  studentEmail?: string | null;
  periodLabel: string;
  issuedAtIso: string;
  initialWeightKg: number | null;
  currentWeightKg: number | null;
  weightDeltaKg: number | null;
  latestSourceLabel: string | null;
  professionalNotes: string | null;
  weightSeries: Array<{ date: string; weightKg: number; source: BodyDataSourceType }>;
  comparison: BodyComparisonResult | null;
}

/**
 * Converte string UTF-8 para literal seguro em PDF WinAnsiEncoding (Latin-1).
 */
function pdfEscape(text: string): string {
  const sanitized = text
    .replaceAll("−", "-")
    .replaceAll("–", "-")
    .replaceAll("—", "-")
    .replaceAll("·", ".")
    .replaceAll("•", "-")
    .replaceAll("²", "2")
    .replaceAll("≤", "<=")
    .replaceAll("≥", ">=");

  let out = "";
  for (let i = 0; i < sanitized.length; i++) {
    const code = sanitized.charCodeAt(i);
    if (code === 0x28 || code === 0x29 || code === 0x5c) {
      out += "\\" + sanitized[i];
    } else if (code >= 0x20 && code <= 0x7e) {
      out += sanitized[i];
    } else if (code >= 0xa0 && code <= 0xff) {
      out += "\\" + code.toString(8).padStart(3, "0");
    } else {
      out += " ";
    }
  }
  return out;
}

export function buildPdfFromStreams(pageStreams: string[]): Buffer {
  const objects: string[] = [];
  const addObj = (body: string) => {
    objects.push(body);
    return objects.length;
  };

  // 1: Catalog, 2: Pages (placeholder), 3: Font Regular, 4: Font Bold
  const catalogId = addObj("");
  const pagesId = addObj("");
  const fontRegularId = addObj(
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
  );
  const fontBoldId = addObj(
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
  );

  const pageIds: number[] = [];
  for (const streamContent of pageStreams) {
    const streamBytes = Buffer.from(streamContent, "latin1");
    const contentId = addObj(
      `<< /Length ${streamBytes.length} >>\nstream\n${streamContent}\nendstream`,
    );
    const pageId = addObj(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${fontRegularId} 0 R /F2 ${fontBoldId} 0 R >> >> /Contents ${contentId} 0 R >>`,
    );
    pageIds.push(pageId);
  }

  objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId - 1] =
    `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`;

  let pdf = "%PDF-1.4\n%\xE2\xE3\xCF\xD3\n";
  const offsets: number[] = [0];

  for (let i = 0; i < objects.length; i++) {
    offsets.push(Buffer.byteLength(pdf, "latin1"));
    pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }

  const xrefOffset = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(pdf, "latin1");
}

export function drawText(
  x: number,
  y: number,
  text: string,
  size: number,
  bold = false,
  gray = 0.1,
): string {
  const font = bold ? "F2" : "F1";
  return `${gray} g BT /${font} ${size} Tf 1 0 0 1 ${x} ${y} Tm (${pdfEscape(text)}) Tj ET\n`;
}

/**
 * Gera relatório PDF 1.4 profissional sem dependências externas pesadas.
 * Inclui identificação, resumo, gráfico vetorial de evolução, tabela comparativa
 * e transparência sobre a origem dos dados (profissional, manual ou balança doméstica).
 */
export function generateBodyEvolutionPdf(payload: BodyReportPayload): Buffer {
  const pages: string[] = [];
  let s = "";

  // Cabeçalho escuro estilo ApexFit
  s += "0.05 0.06 0.06 rg 0 762 595 80 re f\n";
  s += "0.80 0.92 0.47 rg 0 758 595 4 re f\n";
  s += "0.80 0.92 0.47 rg BT /F2 11 Tf 1 0 0 1 40 812 Tm (APEXFIT - EVOLUCAO CORPORAL) Tj ET\n";
  s += "0.96 0.96 0.96 rg BT /F2 18 Tf 1 0 0 1 40 788 Tm (Relatorio de Composicao Corporal) Tj ET\n";
  const issuedDate = new Date(payload.issuedAtIso).toLocaleString("pt-BR");
  s += `0.72 0.72 0.75 rg BT /F1 9 Tf 1 0 0 1 40 772 Tm (${pdfEscape(`Emitido em: ${issuedDate}`)}) Tj ET\n`;

  let y = 732;
  s += drawText(40, y, `Aluno(a): ${payload.studentName}`, 12, true, 0.08);
  y -= 16;
  s += drawText(40, y, `Periodo analisado: ${payload.periodLabel}`, 10, false, 0.25);
  if (payload.latestSourceLabel) {
    s += drawText(330, y, `Ultima origem: ${payload.latestSourceLabel}`, 10, false, 0.25);
  }
  y -= 24;

  // Cartões de resumo
  const cards = [
    {
      label: "PESO INICIAL",
      val:
        payload.initialWeightKg !== null
          ? `${payload.initialWeightKg.toFixed(1).replace(".", ",")} kg`
          : "-",
    },
    {
      label: "PESO ATUAL",
      val:
        payload.currentWeightKg !== null
          ? `${payload.currentWeightKg.toFixed(1).replace(".", ",")} kg`
          : "-",
    },
    {
      label: "VARIACAO",
      val:
        payload.weightDeltaKg !== null
          ? formatDeltaPt(payload.weightDeltaKg, "kg")
          : "-",
    },
  ];
  cards.forEach((c, idx) => {
    const cx = 40 + idx * 175;
    s += `0.95 0.96 0.95 rg ${cx} ${y - 42} 165 48 re f\n`;
    s += `0.82 0.84 0.82 RG 0.75 w ${cx} ${y - 42} 165 48 re S\n`;
    s += drawText(cx + 12, y - 14, c.label, 8, true, 0.38);
    s += drawText(cx + 12, y - 32, c.val, 14, true, 0.06);
  });
  y -= 66;

  // Gráfico vetorial de evolução de peso (se >= 2 pontos reais)
  s += drawText(40, y, "Evolucao do peso corporal (registros reais)", 11, true, 0.08);
  y -= 10;
  const chartX = 40;
  const chartW = 515;
  const chartH = 120;
  const chartBottom = y - chartH;
  s += `0.97 0.97 0.97 rg ${chartX} ${chartBottom} ${chartW} ${chartH} re f\n`;
  s += `0.84 0.84 0.86 RG 0.7 w ${chartX} ${chartBottom} ${chartW} ${chartH} re S\n`;

  if (payload.weightSeries.length >= 2) {
    const vals = payload.weightSeries.map((p) => p.weightKg);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const span = Math.max(0.5, max - min);
    const padX = 28;
    const padY = 22;

    const coords = payload.weightSeries.map((p, idx) => {
      const px =
        chartX +
        padX +
        (idx / Math.max(1, payload.weightSeries.length - 1)) * (chartW - padX * 2);
      const py =
        chartBottom +
        padY +
        ((p.weightKg - min) / span) * (chartH - padY * 2);
      return { x: px, y: py, weight: p.weightKg, date: p.date };
    });

    s += "0.38 0.56 0.10 RG 2 w\n";
    coords.forEach((pt, idx) => {
      s += `${pt.x.toFixed(1)} ${pt.y.toFixed(1)} ${idx === 0 ? "m" : "l"} `;
    });
    s += "S\n";

    for (const pt of coords) {
      s += `0.38 0.56 0.10 rg ${(pt.x - 2.5).toFixed(1)} ${(pt.y - 2.5).toFixed(1)} 5 5 re f\n`;
    }
    s += drawText(chartX + 8, chartBottom + chartH - 12, `Max: ${max.toFixed(1)} kg`, 8, false, 0.3);
    s += drawText(chartX + 8, chartBottom + 6, `Min: ${min.toFixed(1)} kg`, 8, false, 0.3);
    const firstDate = coords[0].date;
    const lastDate = coords[coords.length - 1].date;
    s += drawText(chartX + chartW - 115, chartBottom + 6, `${firstDate} a ${lastDate}`, 8, false, 0.3);
  } else {
    s += drawText(
      chartX + 18,
      chartBottom + chartH / 2 - 4,
      "Registros insuficientes para curva de evolucao (minimo de 2 pesagens reais).",
      9,
      false,
      0.4,
    );
  }
  y = chartBottom - 26;

  // Tabela Comparativa
  if (payload.comparison && payload.comparison.rows.length > 0) {
    s += drawText(
      40,
      y,
      `Comparativo: ${payload.comparison.baselineDate} vs ${payload.comparison.currentDate}`,
      11,
      true,
      0.08,
    );
    y -= 16;

    s += `0.11 0.12 0.12 rg 40 ${y - 4} 515 18 re f\n`;
    s += "0.96 0.96 0.96 rg BT /F2 8.5 Tf 1 0 0 1 48 " + (y + 2) + " Tm (Indicador) Tj ET\n";
    s += "0.96 0.96 0.96 rg BT /F2 8.5 Tf 1 0 0 1 255 " + (y + 2) + " Tm (Inicial) Tj ET\n";
    s += "0.96 0.96 0.96 rg BT /F2 8.5 Tf 1 0 0 1 345 " + (y + 2) + " Tm (Atual) Tj ET\n";
    s += "0.96 0.96 0.96 rg BT /F2 8.5 Tf 1 0 0 1 435 " + (y + 2) + " Tm (Diferenca) Tj ET\n";
    y -= 20;

    for (let i = 0; i < payload.comparison.rows.length; i++) {
      if (y < 90) {
        pages.push(s);
        s = "";
        y = 780;
      }
      const r = payload.comparison.rows[i];
      if (i % 2 === 1) {
        s += `0.96 0.96 0.96 rg 40 ${y - 4} 515 17 re f\n`;
      }
      const baseStr = r.baselineValue !== null ? `${r.baselineValue} ${r.unit}` : "-";
      const currStr = r.currentValue !== null ? `${r.currentValue} ${r.unit}` : "-";
      const deltaStr = r.comparable ? formatDeltaPt(r.delta, r.deltaUnit) : "Nao comparavel";

      s += drawText(48, y + 1, r.namePt, 8.5, false, 0.12);
      s += drawText(255, y + 1, baseStr, 8.5, false, 0.18);
      s += drawText(345, y + 1, currStr, 8.5, false, 0.18);
      s += drawText(435, y + 1, deltaStr, 8.5, true, 0.12);
      y -= 17;
    }
    y -= 12;
  }

  // Histórico resumido com origem
  if (payload.weightSeries.length > 0 && y > 150) {
    s += drawText(40, y, "Historico recente e origem dos registros", 11, true, 0.08);
    y -= 16;
    const recent = [...payload.weightSeries].slice(-8).reverse();
    for (const row of recent) {
      if (y < 80) break;
      s += drawText(
        48,
        y,
        `${row.date}  -  ${row.weightKg.toFixed(1).replace(".", ",")} kg  -  ${formatSourceLabelPt(row.source)}`,
        8.5,
        false,
        0.22,
      );
      y -= 14;
    }
    y -= 10;
  }

  // Observações profissionais
  if (payload.professionalNotes && y > 90) {
    s += drawText(40, y, "Observacoes", 10, true, 0.08);
    y -= 14;
    s += drawText(48, y, payload.professionalNotes.slice(0, 110), 8.5, false, 0.25);
  }

  // Rodapé legal / transparência
  s += "0.85 0.85 0.86 RG 0.6 w 40 52 m 555 52 l S\n";
  s += drawText(
    40,
    38,
    "Dados de bioimpedancia sao estimativas e nao constituem diagnostico clinico. Indices proprietarios de fabricantes diferentes nao sao comparados entre si.",
    7.5,
    false,
    0.42,
  );
  s += drawText(
    40,
    26,
    "Preserva distincao entre avaliacoes profissionais, registros manuais e balancas domesticas. Tratamento compativel com LGPD.",
    7.5,
    false,
    0.42,
  );

  pages.push(s);
  return buildPdfFromStreams(pages);
}
