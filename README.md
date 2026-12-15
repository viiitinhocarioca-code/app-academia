# ApexFit — App de Academia (Fases 01 e 02)

Plataforma PWA para prescrição de treinos por Personal Trainers e execução guiada para alunos, construída com **Next.js 16**, **React 19**, **Tailwind CSS 4**, **PostgreSQL 16** e **Prisma ORM 7**.

## Credenciais de Desenvolvimento (`npm run db:seed`)

- **Personal Trainer 1:** `personal1@academia.dev` / `Personal@123456`
- **Personal Trainer 2:** `personal2@academia.dev` / `Personal@123456`
- **Aluno 1 (Personal 1):** `aluno1@academia.dev` / `Aluno@123456`
- **Aluno 2 (Personal 1):** `aluno2@academia.dev` / `Aluno@123456`
- **Aluno 3 (Personal 2):** `aluno3@academia.dev` / `Aluno@123456`
- **Admin:** `admin@academia.dev` / `Admin@123456`

## Comandos Principais

```bash
docker compose up -d db   # Sobe PostgreSQL local na porta 5435
npm run db:migrate        # Aplica migrations
npm run db:seed           # Popula dados de desenvolvimento (idempotente)
npm run dev               # Inicia servidor Next.js (http://localhost:3000)
npm test                  # Executa testes de auth, multitenancy e snapshots
npm run typecheck         # Verifica TypeScript
npm run lint              # Verifica ESLint
npm run build             # Build de produção
```

## Publicar no GitHub

```bash
gh repo create app-academia --private --source=. --remote=origin --push
```
