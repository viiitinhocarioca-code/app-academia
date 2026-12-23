# Minha Saúde — Revisão de segurança

Revisão do próprio desenvolvimento em 2026-12-23 (não substitui auditoria independente nem avaliação jurídica).

## Controles implementados

| Controle | Onde |
| --- | --- |
| Autenticação obrigatória e escopo do aluno vindo da sessão | `getStudentScopeId`, rotas `/api/student/saude/*` |
| Autorização por recurso (todo acesso filtra `studentId`) | `service.ts`, `management.ts`, `integrated.ts`, `life.ts` |
| Autorização profissional granular, negar por padrão | `access.ts` (vínculo + categoria + registro aprovado) |
| Isolamento multiempresa (membro da clínica sem vínculo próprio não vê) | `access.ts`; teste "mesma clínica não concede acesso" |
| Validação de vínculos profissionais | `HealthProfessionalProfile` aprovado pelo admin; suspensão corta acesso |
| Revogação imediata | `patientRespondLink(REVOKE)`, `setSharing([])`, suspensão de perfil |
| Administrador sem acesso clínico | admin só usa `/api/admin/saude` (contagens técnicas); `/api/pro` exige papel profissional |
| Consentimento granular e histórico | `HealthCareLink.categories`, `HealthDataPermission`, `HealthConsentEvent` |
| Auditoria de leitura de dados de paciente | `AuditLog` `HEALTH_PATIENT_DATA_VIEWED` |
| Auditoria de documentos | `HealthDocumentAccessLog` (upload, visualização, download, renomear, excluir, negado) |
| Documentos privados | Fora de `public/`, arquivo `0600`, nome aleatório, assinatura binária, remoção de metadados de imagem, 10 MB, token HMAC 5 min por usuário, `Cache-Control: no-store`, CSP `sandbox` na resposta |
| Credenciais OAuth protegidas | Tokens Strava criptografados (`encryptSecret`), rotação do refresh a cada renovação, apagados na desconexão |
| State OAuth contra CSRF | HMAC com expiração de 10 min, comparado com o aluno logado no retorno |
| Webhook | Verify token em tempo constante; evento só aceito com `subscription_id` configurado; corpo não é usado como dado; limite por IP |
| Ponte nativa | Token por dispositivo, só hash SHA-256 guardado, revogável, limite 60 req/min |
| Limitação de requisições | `/api/pro/saude` 240/min; webhook 120/min/IP; ponte 60/min/token; IA com limite diário |
| IA | Desligada por padrão; consentimento; só fatos agregados (sem nome); Strava excluído; validação bloqueia dose/diagnóstico/causa; uso registra só metadados |
| Privacidade na tela bloqueada | Textos neutros; nome do medicamento só com opt-in |
| Enumeração de contas | Convites e busca de profissional respondem igual com ou sem conta |
| Validação de entradas | zod em todas as rotas; datas, unidades e limites numéricos |
| Exportação LGPD | `/api/student/privacy/export` inclui o bloco `minhaSaude` |
| Exclusão | Exclusões lógicas com revisão; exclusão da conta apaga em cascata (`onDelete: Cascade`) |
| Dados de teste | Só sintéticos, criados e apagados pelos testes; nenhum dado real usado |

## Riscos e pendências

1. **Rate limit em memória** (`src/lib/rate-limit.ts`): não é compartilhado entre instâncias. Em produção com mais de uma réplica, trocar por Redis.
2. **Sessões e MFA**: controle de sessão existente; MFA não implementado.
3. **Retenção**: não há rotina automática de expurgo; política precisa ser definida juridicamente.
4. **Backups**: seguem a rotina existente; criptografia de backup em repouso depende da infraestrutura (VPS).
5. **Criptografia em repouso dos campos de saúde**: o banco não cifra colunas individualmente; depende de disco/volume cifrado no servidor.
6. **Segredo do state OAuth**: usa `SESSION_SECRET`/`AUTH_SECRET`; se ausentes, recai no segredo do Strava e, em dev, em valor fixo. Definir `SESSION_SECRET` em produção.
7. **Profissionais e documentos**: o painel lista metadados de documentos autorizados, mas não abre arquivos (intencional nesta etapa).
8. **Revisão independente** recomendada antes de produção (o projeto já tem histórico de auditorias em `docs/SECURITY_AUDIT.md`).
