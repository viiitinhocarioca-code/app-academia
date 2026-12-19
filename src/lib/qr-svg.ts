import crypto from "node:crypto";

/**
 * Gerador leve e determinístico de matriz SVG estilo QR para exibição offline
 * do Passaporte Digital do Clube de Benefícios (zero dependências pesadas).
 *
 * IMPORTANTE: o valor real de segurança é o token criptográfico exibido/copiado
 * e validado atomicamente no backend (nunca contém dados de saúde).
 */
export function buildPassportCodeSvgData(value: string, size: number = 21): string[] {
  const hash = crypto.createHash("sha256").update(value).digest();
  const grid: boolean[][] = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => false),
  );

  const drawFinder = (ox: number, oy: number) => {
    for (let y = 0; y < 7; y++) {
      for (let x = 0; x < 7; x++) {
        const border = x === 0 || x === 6 || y === 0 || y === 6;
        const inner = x >= 2 && x <= 4 && y >= 2 && y <= 4;
        grid[oy + y][ox + x] = border || inner;
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(size - 7, 0);
  drawFinder(0, size - 7);

  let bitIdx = 0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const inTopLeft = x < 8 && y < 8;
      const inTopRight = x >= size - 8 && y < 8;
      const inBottomLeft = x < 8 && y >= size - 8;
      if (inTopLeft || inTopRight || inBottomLeft) continue;

      const byte = hash[Math.floor(bitIdx / 8) % hash.length];
      const bit = (byte >> (bitIdx % 8)) & 1;
      grid[y][x] = bit === 1 || ((x + y) % 5 === 0 && (x * y) % 3 === 0);
      bitIdx += 1;
    }
  }

  const paths: string[] = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (grid[y][x]) {
        paths.push(`M${x} ${y}h1v1h-1z`);
      }
    }
  }
  return paths;
}
