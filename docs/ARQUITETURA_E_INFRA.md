# Fase 02 — Arquitetura, Segurança, Multitenancy e Infraestrutura

## 1. Stack e Modelo de Dados (`prisma/schema.prisma`)

- **Banco**: PostgreSQL 16 + Prisma ORM 7 (`@prisma/adapter-pg` + `pg`) + `prisma.config.ts`.
- **17 Entidades principais** (+ suporte de sessão/tokens):
  - Identidade e Acesso: `User`, `Session`, `PasswordResetToken`, `TrainerProfile`, `StudentProfile`, `TrainerStudent`, `StudentInvite`.
  - Biblioteca de Exercícios: `MuscleGroup`, `Equipment`, `Exercise`, `ExerciseMedia`.
  - Treino Prescrito: `WorkoutTemplate`, `WorkoutPlan` (`version`), `WorkoutDay`, `WorkoutExercise`.
  - Treino Executado (Imutável): `WorkoutSession` (`planVersion`, `prescriptionSnapshot`), `ExerciseSession` (snapshots de nome/músculo/equipamento/séries), `SetLog`, `WorkoutFeedback`.
  - Auditoria: `AuditLog`.

## 2. Separação Prescrição vs. Execução

Ao iniciar uma sessão (`startWorkoutSessionFromDay`), o backend congela:
1. `WorkoutSession.planVersion` com a versão vigente do `WorkoutPlan`.
2. `WorkoutSession.prescriptionSnapshot` (JSON completo da ficha naquele momento).
3. `ExerciseSession` com `exerciseNameSnapshot`, `muscleGroupSnapshot`, `equipmentSnapshot`, `prescribedSets`, `prescribedReps`, `prescribedTargetLoadKg` e `prescribedRestSeconds`.

Qualquer alteração futura pelo personal em `WorkoutExercise` incrementa `WorkoutPlan.version` e registra `WORKOUT_PLAN_VERSION_BUMPED` no `AuditLog`, sem jamais alterar retroativamente sessões já iniciadas ou concluídas.

## 3. Autenticação, Multitenancy e Segurança

- **Senhas**: `crypto.scrypt` com salt aleatório de 16 bytes e comparação em tempo constante (`crypto.timingSafeEqual`).
- **Sessões**: token opaco de 32 bytes; apenas o hash SHA-256 é gravado na tabela `Session`. Cookie `academia_session` com `httpOnly`, `sameSite: "lax"`, `secure` em produção.
- **Cadastro restrito**: `POST /api/auth/register` retorna `403 PUBLIC_REGISTRATION_DISABLED`. Alunos ativam a conta exclusivamente por convite emitido por um Personal Trainer (`POST /api/auth/activate`) com aceite obrigatório de consentimento LGPD (`lgpdConsentAt`).
- **Rate Limiting**: janela deslizante em `src/lib/rate-limit.ts` nas rotas de login, recuperação, redefinição e ativação.
- **Isolamento Multitenant**: todas as operações de `src/modules/tenant/guard.ts` validam `trainerId` / `studentId` no backend e bloqueiam acessos cruzados com HTTP `403`, gravando `CROSS_TENANT_ACCESS_BLOCKED` no `AuditLog`.
- **Headers HTTP**: `src/proxy.ts` aplica `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy` e `Permissions-Policy`.

## 4. Instalação Local

```bash
# 1. Copie o exemplo de variáveis
cp .env.example .env

# 2. Suba o PostgreSQL
docker compose up -d db

# 3. Instale dependências e rode migrations + seed
npm install
npx prisma migrate dev
npm run db:seed

# 4. Inicie o servidor de desenvolvimento
npm run dev
```

## 5. Backup e Restauração do Banco de Dados

### Criar Backup (Dump compacto em formato custom)

```bash
docker exec -t app-academia-db pg_dump -U academia -d app_academia -Fc -f /tmp/backup_academia.dump
docker cp app-academia-db:/tmp/backup_academia.dump ./backup_academia_$(date +%Y%m%d_%H%M%S).dump
```

### Restaurar Backup

```bash
docker cp ./backup_academia.dump app-academia-db:/tmp/backup_academia.dump
docker exec -t app-academia-db pg_restore -U academia -d app_academia --clean --if-exists /tmp/backup_academia.dump
```
