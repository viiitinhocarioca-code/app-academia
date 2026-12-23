import "dotenv/config";
import { setTimeout as delay } from "node:timers/promises";
import { db } from "../../src/lib/db";
import { runNotificationTick } from "../../src/modules/push/tick";

/** Dispara lembretes e avisos a cada minuto, mesmo com o app fechado. Use --once para uma rodada. */
const stop = new AbortController();
process.once("SIGINT", () => stop.abort());
process.once("SIGTERM", () => stop.abort());

async function main() {
  const once = process.argv.includes("--once");
  do {
    try {
      const result = await runNotificationTick();
      console.log(new Date().toISOString(), result);
    } catch (error) {
      console.error("Falha nos avisos:", error instanceof Error ? error.message : error);
      if (once) process.exitCode = 1;
    }
    if (once) return;
    await delay(60_000, undefined, { signal: stop.signal }).catch(() => {});
  } while (!stop.signal.aborted);
}

main().finally(() => db.$disconnect());
