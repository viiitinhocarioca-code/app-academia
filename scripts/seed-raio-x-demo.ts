import "dotenv/config";
import { db } from "../src/lib/db";
import { DEMO_PASSWORD, seedDemo } from "../src/modules/demo/seed";
import { getRaioX } from "../src/modules/raio-x/service";

async function main() {
  const demo = await seedDemo();
  console.log("\nRaio-X visto pelo personal:");
  for (const student of demo.students) {
    const raioX = await getRaioX(demo.trainer, student.id);
    console.log(`\n${student.name}\n  ${raioX.summary}\n  /personal/alunos/${student.id}`);
    for (const r of raioX.rules) console.log(`  - ${r.title}: ${r.status} · ${r.detail}`);
    for (const f of raioX.followUps) console.log(`  - Resultado: ${f.status} · ${f.detail}`);
  }
  console.log(`\nSenha de todas as contas: ${DEMO_PASSWORD}`);
  for (const email of demo.emails) console.log(`  ${email}`);
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
