# Fase 04 — Portal Administrativo do Personal Trainer

## 1. Dashboard Real (`/personal` · `GET /api/trainer/dashboard`)

Indicadores calculados diretamente do PostgreSQL com escopo estrito do `trainerId`:
- Total de alunos ativos (e pausados).
- Total de fichas ativas publicadas (e rascunhos).
- Treinos realizados (total e últimos 7 dias).
- Atividades recentes (sessões concluídas, feedbacks e convites).
- Alunos que precisam de acompanhamento (relato de dor no feedback, RPE >= 9 ou ausência de treinos nos últimos 7 dias com ficha ativa).

## 2. Gerenciamento de Alunos (`/personal/alunos` e `/personal/alunos/[studentId]`)

- Cadastro direto (`POST /api/trainer/students`) e envio de convite com token LGPD (`POST /api/trainer/invites`).
- Busca por nome/e-mail e filtro de status (`ACTIVE`, `PAUSED`, `ARCHIVED`).
- Edição de perfil, ativação/pausa de vínculo (`PATCH /api/trainer/students/[studentId]`).
- Consulta da ficha ativa, rascunhos, histórico de sessões, feedbacks e evolução real de cargas calculada a partir dos `SetLog`.

## 3. Construtor de Fichas (`/personal/fichas/nova` e `/personal/fichas/[id]/editar`)

- Definição de nome, objetivo, aluno, validade opcional e divisões livres (A, B, C, D ou personalizadas).
- Busca instantânea na biblioteca global (1.324+ exercícios) + particulares do profissional, com prévia sob demanda da mídia/instruções.
- Reordenação por **drag and drop** (com controles acessíveis para cima/baixo).
- Configuração de séries, repetições fixas ou intervalos, carga recomendada opcional, descanso em segundos e observações técnicas.
- Fluxo de **Rascunho** (`DRAFT`) e **Publicação** (`PUBLISHED` com `publishedAt` e versionamento). Republicar ou editar preserva integralmente `WorkoutSession.prescriptionSnapshot` e `ExerciseSession` das sessões já realizadas.

## 4. Modelos Reutilizáveis e Duplicação (`/personal/modelos`)

- Criação e gestão de `WorkoutTemplate`, aplicação em 1 clique para gerar ficha de qualquer aluno do personal, e duplicação de fichas existentes (`POST /api/trainer/plans/[planId]/duplicate`).
- Alterações em modelos nunca modificam fichas já publicadas.
