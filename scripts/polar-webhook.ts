/**
 * Cria o aviso automático (webhook) da Polar — uma vez por aplicativo, pelo administrador.
 * Uso: npx tsx scripts/polar-webhook.ts https://<domínio>/api/integracoes/polar/webhook
 * Requer POLAR_CLIENT_ID e POLAR_CLIENT_SECRET no ambiente. A Polar mostra a chave de assinatura
 * só nesta resposta: copie para POLAR_WEBHOOK_SECRET. O endereço precisa estar no ar (a Polar envia um PING).
 */
import "dotenv/config";

async function main() {
  const url = process.argv[2];
  const id = process.env.POLAR_CLIENT_ID;
  const secret = process.env.POLAR_CLIENT_SECRET;
  if (!url || !/^https:\/\//.test(url)) {
    console.error("Informe a URL pública HTTPS do webhook. Ex.: npx tsx scripts/polar-webhook.ts https://exemplo.com/api/integracoes/polar/webhook");
    process.exit(1);
  }
  if (!id || !secret) {
    console.error("Defina POLAR_CLIENT_ID e POLAR_CLIENT_SECRET antes de rodar.");
    process.exit(1);
  }
  const res = await fetch("https://www.polaraccesslink.com/v3/webhooks", {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({ events: ["EXERCISE"], url }),
  });
  const body = await res.text();
  if (res.status === 409) {
    console.error("Já existe um webhook para este aplicativo (a Polar permite só um). Consulte com GET /v3/webhooks.");
    process.exit(1);
  }
  if (!res.ok) {
    console.error(`A Polar respondeu ${res.status}: ${body}`);
    process.exit(1);
  }
  const data = (JSON.parse(body) as { data?: { id?: string; signature_secret_key?: string } }).data;
  console.log(`Webhook criado (id ${data?.id}).`);
  console.log("Coloque no .env do servidor (a Polar não mostra de novo):");
  console.log(`POLAR_WEBHOOK_SECRET=${data?.signature_secret_key}`);
}

void main();
