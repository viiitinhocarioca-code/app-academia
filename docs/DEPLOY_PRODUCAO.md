# Guia de Implantação em Produção — ApexFit

Este guia cobre as duas opções prontas no repositório para colocar o aplicativo no ar com HTTPS, e-mails transacionais reais (Resend), PWA instalável no celular e backup automatizado do PostgreSQL.

---

## Pré-requisitos Obrigatórios (Antes do Go-Live)

1. Gere um `SESSION_SECRET` forte (mínimo 32 caracteres aleatórios):
   ```bash
   openssl rand -hex 32
   ```
2. Configure um domínio/subdomínio real apontado para o servidor (ex.: `app.seudominio.com.br`).
3. Em produção com e-mail real: crie uma chave no Resend e configure `RESEND_API_KEY` + `MAIL_FROM` verificado no `.env`.
4. **Limpeza de contas demo:** após subir o banco de produção e aplicar as migrations (`npx prisma migrate deploy`), troque as senhas padrão ou remova usuários de desenvolvimento (`admin@academia.dev`, `personal1@academia.dev`, `aluno1@academia.dev`).

---

## Opção A — VPS Linux com Docker Compose + HTTPS Automático (Caddy)

Arquivos prontos na raiz do projeto: [docker-compose.yml](file:///C:/Users/vitor/app-academia/docker-compose.yml), [docker-compose.prod.yml](file:///C:/Users/vitor/app-academia/docker-compose.prod.yml) e [Caddyfile](file:///C:/Users/vitor/app-academia/Caddyfile).

### 1. Variáveis no `.env` do servidor

```env
POSTGRES_USER=academia
POSTGRES_PASSWORD=SENHA_FORTE_AQUI
POSTGRES_DB=app_academia
DATABASE_URL=postgresql://academia:SENHA_FORTE_AQUI@db:5432/app_academia?schema=public

APP_DOMAIN=app.seudominio.com.br
ACME_EMAIL=infra@seudominio.com.br
APP_URL=https://app.seudominio.com.br
SESSION_SECRET=CHAVE_RANDOMICA_DE_64_HEX
RESEND_API_KEY=re_xxxxxxxxx
MAIL_FROM="ApexFit <no-reply@seudominio.com.br>"
NODE_ENV=production
```

### 2. Subir banco, aplicar migrations e iniciar App + Caddy HTTPS

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d db
docker compose -f docker-compose.yml -f docker-compose.prod.yml run --rm app npx prisma migrate deploy
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```

Verifique saúde em `https://app.seudominio.com.br/api/health` (deve retornar HTTP `200`).

### 3. Agendar backup diário (`cron`)

- Backup manual/cron: `bash scripts/ops/backup-db.sh` (salva em `backups/` e remove arquivos com mais de `RETENTION_DAYS=14` dias).
- No Windows local: `powershell -ExecutionPolicy Bypass -File scripts/ops/backup-db.ps1`.
- Restauração segura (exige `--confirm-restore`):
  ```bash
  bash scripts/ops/restore-db.sh backups/app_academia_YYYYMMDD_HHMMSS.dump --confirm-restore
  ```

---

## Opção B — Vercel + PostgreSQL Gerenciado (Neon / Supabase / RDS)

1. Provisione um PostgreSQL gerenciado com SSL e execute `npx prisma migrate deploy` contra a `DATABASE_URL` de produção.
2. Cadastre na Vercel as variáveis de ambiente: `DATABASE_URL`, `APP_URL`, `SESSION_SECRET`, `RESEND_API_KEY`, `MAIL_FROM` e `NODE_ENV=production`.
3. Configure os mesmos scripts de backup ou snapshots automáticos do provedor PostgreSQL.

---

## Checklist PWA e Celular (Android Chrome & iOS Safari)

- Manifest configurado em `/manifest.webmanifest` com `start_url: "/app"` e ícones PNG reais (`/icons/icon-192.png`, `/icons/icon-512.png`, `/icons/apple-touch-icon.png`).
- Service Worker (`apexfit-shell-v2`) realiza cache sob demanda de páginas estáticas e dos ativos `/media/exercises/*` sem armazenar respostas de `/api/*`.
- **Android (Chrome):** abrir em HTTPS → menu **⋮ → Instalar aplicativo / Adicionar à tela inicial**.
- **iPhone (Safari):** abrir em HTTPS → ícone **Compartilhar → Adicionar à Tela de Início**.
