# Auditoria Final, Segurança e Operação em Produção (Fase 08)

## 1. Fluxo Funcional Completo Auditado (13 Etapas)

Validado de ponta a ponta contra PostgreSQL real na suíte `tests/fase08_e2e_audit.test.mts`:
1. Administrador cria personal trainer (`createTrainerByAdmin` / `POST /api/admin/trainers`).
2. Personal gera convite exclusivo para aluno (`createStudentInvite`).
3. Aluno ativa conta com consentimento LGPD explícito (`activateStudentAccount`).
4. Personal cria ficha em rascunho validando acesso aos exercícios (`createTrainerPlan`).
5. Personal publica ficha (`publishTrainerPlan`).
6. Aluno visualiza a ficha publicada e suas divisões (`getStudentPlansData`).
7. Aluno inicia sessão gerando snapshot imutável da versão da ficha (`startOrResumeStudentSession`).
8. Aluno consulta instruções detalhadas sem sair da sessão (`instructionStepsPt` preservadas no snapshot).
9. Aluno registra séries, cargas e repetições (`COMPLETE_SET`, `UPDATE_SET`, `UNDO_LAST_SET`).
10. Cronômetro circular inicia automaticamente com base em timestamps (`endsAtMs - nowMs`).
11. Aluno finaliza o treino (completo ou encerrado parcialmente, preservando exercícios pulados).
12. Histórico, evolução estrita por equipamento e feedback pós-treino (`TOO_EASY` / `ADEQUATE` / `TOO_HARD`) são persistidos.
13. Personal consulta resultados, frequência semanal, histórico completo e feedbacks do seu aluno.

## 2. Auditoria Independente de Segurança, Multitenancy e Licenciamento

Auditoria independente realizada via agente de pesquisa (`Security & QA Auditor`) + análise `npm audit --omit=dev`:

### Correções Críticas, Altas e Médias Aplicadas Nesta Fase
- **[Crítico Corrigido] Sequestro cross-tenant de vínculo aluno-personal**: `createTrainerStudentDirect` (`src/modules/trainer/service.ts`) foi corrigido para proibir vinculação direta de e-mail de aluno já existente sem convite aceito (`EXISTING_STUDENT_REQUIRES_INVITE`), e `updateTrainerStudentAndLink` impede reativação unilateral de vínculos `ARCHIVED`.
- **[Alto Corrigido] Vazamento de URLs `Gym visual` não licenciadas**: `getExerciseDetail` (`src/modules/exercises/service.ts`) agora sobrescreve `media: distributableMedia`, garantindo zero exposição de URLs com `isDistributable: false` em `GET /api/exercises/[id]`.
- **[Alto Corrigido] Isolamento offline e logout no cliente**: `src/app/app/perfil/page.tsx` limpa o `localStorage` offline (`clearAllOfflineExecutionData()`) e solicita limpeza de cache do Service Worker ao fazer logout; `executar/page.tsx` e `descanso/page.tsx` agora exigem autenticação imediata em HTTP `401`/`403` mesmo se existir snapshot local.
- **[Alto Corrigido] Credenciais seed em UI**: `StudentAuthGate.tsx`, `TrainerAuthGate.tsx` e `src/app/login/page.tsx` agora exibem atalhos de preenchimento demo apenas quando `NODE_ENV !== "production"`.
- **[Médio Corrigido] Validação de `exerciseId` por tenant nas fichas**: `assertExercisesAccessibleToTrainer` valida na criação/edição de fichas (`trainer/service.ts`) que os exercícios pertencem à biblioteca global (`trainerId: null`) ou ao próprio personal.
- **[Médio Corrigido] Fila offline / loop de rejeição, mutex de sync e `nowMs` bounded**: `offline-store.ts` remove comandos rejeitados retornados em `rejectedIds`; `executar/page.tsx` serializa `syncWithServer` via mutex `syncInFlightRef`; `applyServerExecutionBatch` limita desvios extremos de `nowMs` e protege `evolution/route.ts` contra `periodDays` fora de faixa.
- **[Médio Corrigido] Validação de URLs de mídia e cache PWA**: `src/modules/exercises/media.ts` restringe anexos externos a HTTPS ou caminhos locais `/uploads/` e `/media/`; `public/sw.js` armazena em `navigate` apenas rotas estáticas de `SHELL_ASSETS` e nunca armazena `/api/*`.

### Pendências / Melhorias Recomendadas para Escala Multi-Réplica
- **Rate limiter distribuído & proxy confiável**: substituir o `Map` em memória (`src/lib/rate-limit.ts`) por Redis caso a aplicação rode em múltiplas instâncias e extrair IP apenas de proxy reverso confiável.
- **Cabeçalhos CSP/HSTS**: configurar `Strict-Transport-Security` e `Content-Security-Policy` no proxy reverso HTTPS em produção.
- **Tabela de idempotência dedicada para mutações sem `SetLog`**: expandir idempotência de banco para comandos de estado sem série (`UNDO_LAST_SET`, `ADJUST_REST`, `SKIP_EXERCISE`) se houver operação em múltiplos dispositivos simultâneos na mesma sessão.

### Análise de Dependências (`npm audit --omit=dev`)
- Reportado: `effect <= 3.22.0` (severidade High, `GHSA-7589-6fvf-x4pw`), dependência transitiva de `@prisma/config` / CLI `prisma` (não executar `--force` para não fazer downgrade quebrado para Prisma 6; acompanhar atualização upstream do pacote `prisma`).

## 3. Infraestrutura, HTTPS, Backup, Restauração e Rollback

### Variáveis de Ambiente Obrigatórias (`.env`)
Consulte `.env.example` — **nunca** comitar credenciais reais no repositório:
- `DATABASE_URL`: string de conexão PostgreSQL com TLS em produção.
- `SESSION_SECRET`: segredo criptográfico aleatório (>= 32 bytes).
- `APP_URL`: URL pública HTTPS (ex.: `https://app.seudominio.com.br`).
- `NODE_ENV=production`

### HTTPS (Proxy Reverso Recomendado)
Em produção com `docker-compose.yml`, manter PostgreSQL em rede privada (`127.0.0.1` ou rede Docker interna) e publicar a aplicação atrás de **Caddy** ou **Nginx + Certbot** terminando TLS 1.3 na porta `443` e encaminhando para `http://127.0.0.1:3000` com cabeçalhos `X-Forwarded-Proto: https` e `Strict-Transport-Security`.

### Health Check & Logs
- Health check HTTP: `GET /api/health` (retorna HTTP `200` quando Next.js e conexão PostgreSQL respondem).
- Auditoria persistida: ações sensíveis (login, falhas, criação de admin/personal, convites, ativação, bloqueios cross-tenant, início/conclusão de sessão e feedback) são gravadas na tabela `AuditLog`.

### Backup e Restauração do PostgreSQL
- **Backup diário automatizado**:
  ```bash
  pg_dump "$DATABASE_URL" --format=custom --no-owner --no-acl -f "backup_$(date +%F_%H%M).dump"
  ```
- **Restauração testada**:
  ```bash
  pg_restore --clean --if-exists --no-owner --no-acl -d "$DATABASE_URL" backup_YYYY-MM-DD_HHMM.dump
  ```

### Procedimento de Atualização e Rollback
1. Gerar backup pré-deploy (`pg_dump`).
2. Baixar nova tag/commit, rodar `npm ci`, `npx prisma migrate deploy`, `npm run build` e reiniciar o serviço com validação em `GET /api/health`.
3. **Rollback**: restaurar tag Git anterior (`git checkout <tag-anterior>`), rebuildar/resubir imagem anterior; caso uma migration tenha sido destrutiva (evitadas por política aditiva), restaurar snapshot do `pg_dump` antes de subir a versão anterior.

## 4. Checklist Pré-Liberação aos Primeiros Usuários
- [x] Cabeçalhos `Content-Security-Policy`, `HSTS` (em produção), `X-Frame-Options: DENY` e `Cache-Control: no-store` aplicados em `src/proxy.ts`.
- [x] Painel administrativo `/admin` implementado (gestão de personais, revisão de traduções e aprovação de mídias) e remoção do segredo padrão de `docker-compose.yml`.
- [x] Camada de e-mail transacional (`src/lib/mailer.ts` via Resend API) integrada a convites de aluno e recuperação de senha (`RESEND_API_KEY` + `MAIL_FROM`).
- [ ] Definir `SESSION_SECRET` e `RESEND_API_KEY` no `.env` de produção e alterar/remover usuários seed antes do go-live.
- [ ] Configurar proxy reverso com certificado HTTPS válido.
- [ ] Agendar `pg_dump` diário com retenção externa testada.
- [x] **12 exercícios com animações 3D aprovadas e liberadas** (5 do Piloto + 5 do Lote 02 + 2 equivalentes base); demais lotes seguem fluxo controlado via `/admin`.
- [x] **Pacote de Deploy HTTPS, PWA e Backup pronto no repositório:** `Caddyfile`, `docker-compose.prod.yml`, healthcheck no `docker-compose.yml`, scripts `scripts/ops/backup-db.ps1` / `backup-db.sh` / `restore-db.sh`, ícones PNG PWA (`192`, `512`, `apple-touch-icon`) e guia [DEPLOY_PRODUCAO.md](file:///C:/Users/vitor/app-academia/docs/DEPLOY_PRODUCAO.md).
- [ ] Validar instalação PWA em Android Chrome e iOS Safari ("Adicionar à Tela de Início") após publicar em HTTPS real.
