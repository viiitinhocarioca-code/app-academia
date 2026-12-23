import "dotenv/config";
import { spawn, spawnSync } from "node:child_process";

/** Prepara os dados fictícios e abre o app no modo demonstração. */
async function main() {
  const host = new URL(process.env.DATABASE_URL ?? "postgresql://ausente").hostname;
  if (process.env.NODE_ENV === "production" || !["localhost", "127.0.0.1"].includes(host)) {
    console.error(`A demonstração só roda em banco local (host atual: ${host}).`);
    process.exitCode = 1;
    return;
  }
  // Aplica as mudanças do banco antes de carregar o app. Só acrescenta, não apaga dados.
  for (const args of [["generate"], ["migrate", "deploy"]]) {
    const result = spawnSync(process.execPath, ["node_modules/prisma/build/index.js", ...args], {
      encoding: "utf8",
    });
    if (result.status !== 0) {
      const output = `${result.stdout}${result.stderr}`;
      console.error(
        /P1001|reach database/i.test(output)
          ? "O banco não respondeu. Rode antes: docker compose up -d db"
          : output,
      );
      process.exitCode = 1;
      return;
    }
  }
  const { db } = await import("../src/lib/db");
  const { seedDemo } = await import("../src/modules/demo/seed");
  try {
    await seedDemo();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const offline = /ECONNREFUSED|reach database|connect/i.test(message);
    console.error(
      offline
        ? "O banco não respondeu. Rode antes: docker compose up -d db"
        : `Não foi possível preparar a demonstração: ${message}`,
    );
    process.exitCode = 1;
    return;
  } finally {
    await db.$disconnect();
  }
  console.log("\nDemonstração pronta. Abra http://localhost:3000/demo\n");
  const next = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev"], {
    stdio: "inherit",
    env: { ...process.env, NEXT_PUBLIC_DEMO_MODE: "1" },
  });
  next.on("exit", (code) => process.exit(code ?? 0));
}

void main();
