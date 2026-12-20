# Classificação Biomecânica dos Exercícios — ApexFit (Etapa 4.1-A)

## 1. Objetivo
Ampliar a biblioteca de exercícios além do grupo muscular genérico, permitindo substituições biomecanicamente coerentes e preservação de ênfase muscular.

## 2. Campos Adicionados ao Modelo `Exercise`
- `muscleRegion`: região enfatizada (ex.: `PECTORAL_CLAVICULAR_UPPER`, `PECTORAL_STERNOCOSTAL_MID`, `PECTORAL_ABDOMINAL_LOWER`, `DELTOID_ANTERIOR`, `DELTOID_LATERAL`, `DELTOID_POSTERIOR`, `LATS_VERTICAL_WIDTH`, `MID_UPPER_BACK_THICKNESS`, `QUADRICEPS_ISOLATED`, `QUADRICEPS_GLUTES_COMPOUND`, `HAMSTRINGS_KNEE_FLEXION`, `HAMSTRINGS_HIP_HINGE`, `GLUTES_HIP_EXTENSION`, `TRICEPS_LONG_HEAD`, `TRICEPS_LATERAL_MEDIAL`, `CORE_ANTI_EXTENSION`, etc.).
- `movementPattern`: padrão motor (`PUSH_INCLINED`, `PUSH_HORIZONTAL`, `PUSH_DECLINED`, `PULL_VERTICAL`, `PULL_HORIZONTAL`, `HIP_HINGE`, `SQUAT_KNEE_DOMINANT`, `LUNGE_UNILATERAL`, `KNEE_EXTENSION`, `KNEE_FLEXION`, `SHOULDER_ABDUCTION`, `HORIZONTAL_ABDUCTION`, `ELBOW_FLEXION`, `ELBOW_EXTENSION`, etc.).
- `jointsInvolved`: articulações envolvidas (`SHOULDER`, `ELBOW`, `HIP`, `KNEE`, `ANKLE`, `SPINE`, `SCAPULA`).
- `executionAngle`, `gripType`, `executionModality`, `laterality`, `resistanceType`, `stabilityProfile`.
- `relatedExerciseIds`, `technicalReferences`.
- `classificationStatus`: `UNCLASSIFIED` | `AUTO_CLASSIFIED_PENDING_REVIEW` | `VALIDATED`.
- Exercícios personalizados: `isCustom`, `organizationId`, `globalSubmissionStatus`, `globalReviewNote`.

## 3. Resultado da Migração Não Destrutiva
Script idempotente: [classify-exercises-biomechanics.ts](file:///C:/Users/vitor/app-academia/scripts/classify-exercises-biomechanics.ts)  
Classificador determinístico: [classifier.ts](file:///C:/Users/vitor/app-academia/src/modules/biomechanics/classifier.ts)

Levantamento local de 19/12/2026. Filtro usado em Exercise com isActive verdadeiro, isCustom falso e trainerId e organizationId nulos. Total de 1.339 exercícios oficiais ativos. Há 676 com região, ângulo e movimento em AUTO_CLASSIFIED_PENDING_REVIEW e 663 em UNCLASSIFIED. Nenhum possui validação profissional no conjunto auditado. A contagem anterior incluía registros fora deste filtro.

## 4. Pendência Profissional Obrigatória
Toda classificação automática requer revisão por profissional de Educação Física habilitado (CREF) para promoção ao status `VALIDATED`.

## Revisão do motor
As contagens acima são do levantamento anterior. Rascunhos automáticos permanecem excluídos mesmo quando a alternativa foi vinculada à ficha. A fila do script prioriza exercícios por quantidade de sessões e preserva registros validados.

## Fila de revisão

Acesse /admin/biomecanica. A fila ordena por número de sessões, frequência nas fichas e identificador. A validação exige administrador com perfil de personal aprovado, CREF cadastrado, confirmação da revisão, dados biomecânicos e referências. O cadastro de CREF não consulta um conselho externo. O responsável pela plataforma deve verificar a habilitação e a confiabilidade das fontes. O servidor recusa versões desatualizadas e registra a decisão no AuditLog. Uma submissão particular revisada permanece privada.
