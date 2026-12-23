import crypto from "node:crypto";
import webpush from "web-push";

/** Gera as chaves dos avisos. Copie as linhas para o .env do servidor e guarde a chave privada. */
const { publicKey, privateKey } = webpush.generateVAPIDKeys();
console.log(`NEXT_PUBLIC_VAPID_PUBLIC_KEY="${publicKey}"
VAPID_PRIVATE_KEY="${privateKey}"
VAPID_SUBJECT="mailto:seu-email@seudominio.com.br"
CRON_SECRET="${crypto.randomBytes(32).toString("hex")}"`);
