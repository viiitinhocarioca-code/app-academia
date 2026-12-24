# Atividades — registro de qualquer modalidade com dados do relógio

Data: 2026-12-23 · Estado: **Entrega 1 implementada** (aprovado pelo usuário em 2026-12-23; plano `docs/superpowers/plans/2026-12-23-atividades.md`)

Pendente para a entrega 2: Polar (cadastro de desenvolvedor), Garmin (aprovação da Garmin), Apple Watch e Samsung (app nativo; a ponte já alimenta Atividades), calorias estimadas, nutricionista vendo atividades (decisão do usuário) e "Dados do relógio" numa corrida (falta a página de detalhe por sessão de corrida).

## 1. Intenção

Hoje musculação e corrida existem para o aluno **executar o que o personal prescreveu**. Falta um lugar para o aluno registrar **tudo o que faz por conta própria** (bike, Hyrox, natação, caminhada, funcional, esportes...) e para o ApexFit **coletar, organizar e apresentar com mais detalhe** os dados que o relógio já mediu: km, calorias, tempo, frequência cardíaca, voltas etc.

O ApexFit **não cronometra nem substitui o relógio**: ele lê, organiza e mostra.

O personal vê essas atividades para entender a rotina do aluno: o que fez, quantas calorias gastou, o volume da semana.

## 2. Objetivos

1. Aba **Atividades** em Treinos, ao lado de "Meus treinos" e "Histórico".
2. Atividades chegam **sozinhas depois de finalizadas no relógio** (sincronização automática), com botão **"Buscar do relógio"** como reserva.
3. **Registro manual** escolhendo a categoria, para quem treinou sem relógio.
4. Detalhe rico por atividade: métricas principais, zonas de FC, voltas, mapa (com GPS) e campos próprios da modalidade.
5. Dados do relógio feitos durante uma **musculação ou corrida do app** se juntam à sessão existente (FC, calorias), sem criar atividade duplicada.
6. **Personal vinculado** vê as atividades do aluno no painel dele.
7. A mesma atividade vinda de duas fontes aparece **uma vez só**.

## 3. Fora do escopo (não objetivos)

- Acompanhamento **ao vivo** durante o treino (exigiria app próprio dentro do relógio: watchOS / Garmin Connect IQ).
- Prescrição de atividades livres pelo personal (musculação e corrida continuam sendo o lugar da prescrição).
- Alterar o funcionamento da musculação e da corrida que já existem.
- App nativo iOS/Android: é dependência para Apple Watch e Samsung, mas é outro projeto.

## 4. O que seria fracasso (anti-objetivos)

- Mostrar dado inventado ou estimado como se fosse do relógio (ex.: calorias estimadas sem aviso).
- Atividade duplicada (relógio + Strava + manual da mesma pedalada).
- Integração marcada como "conectada" sem conexão real.
- Personal ver atividade de aluno sem vínculo ativo, ou atividade que o aluno ocultou.
- Quebrar musculação ou corrida.

## 5. Restrições

- Stack do projeto: Next 16, Prisma 7 (Postgres), migrações **só aditivas** (`migrate diff` → `migrate deploy` → `generate`; nunca `migrate dev`/`reset`).
- Só APIs oficiais dos fabricantes; nada de APIs privadas ou raspagem.
- Sem custo de API paga sem aprovação.
- Interface em português do Brasil, padrão visual atual (tokens escuros + lima `#CDEF7F`).
- Dados de teste sintéticos.

## 6. Abordagens consideradas

| | Abordagem | Prós | Contras |
| --- | --- | --- | --- |
| **A (escolhida)** | Tabela própria `ActivitySession`, alimentada pela camada de importação existente (`HealthDataRecord`) | Serve a qualquer modalidade; não exige personal; não mexe em musculação/corrida; métricas em colunas e detalhes por modalidade | Mais trabalho: tabela e telas novas |
| B | Usar o `HealthDataRecord` como atividade | Tabela já existe | Um valor por linha (pedalada vira várias linhas); permissões clínicas da Minha Saúde; detalhes improvisados |
| C | Ampliar `RunningSession` | Reaproveita telas de corrida | Modelo todo de corrida e exige `trainerId`; risco de quebrar a corrida |

O usuário escolheu a **A** em 2026-12-23.

## 7. Design

### 7.1 Dados

**`ActivitySession`** (nova):
- `studentId`, `modality` (lista fixa, §7.2), `title` opcional, `source` (`MANUAL | FILE_IMPORT | GARMIN | POLAR | APPLE_HEALTH | HEALTH_CONNECT | STRAVA | ...`), `externalId` (único por aluno + fonte).
- Horários: `startedAt`, `endedAt`, `localDate` (fuso do aluno).
- Métricas em colunas, todas opcionais: `durationSeconds`, `movingSeconds`, `distanceM`, `calories`, `avgHr`, `maxHr`, `elevationGainM`, `avgSpeedKmh`, `avgPaceSecPerKm`, `avgCadence`, `avgPowerW`.
- Detalhes em JSON: `lapsJson` (voltas), `hrZonesJson` (tempo por zona), `routeJson` (pontos; privado por padrão), `extraJson` (campos da modalidade, ex.: piscinas/braçadas).
- `caloriesSource`: `DEVICE | MANUAL` (nunca estimado sem marcar).
- `hiddenFromProfessional` (aluno oculta do personal), `notes`, `rpe` (esforço percebido opcional).
- Vínculo com sessão existente: `linkedWorkoutSessionId` / `linkedRunningSessionId` (quando a atividade do relógio é a mesma de uma musculação/corrida do app).
- `status`: `ACTIVE | DUPLICATE | DELETED` (duplicadas ficam guardadas, mas ocultas).

Reuso:
- `IntegrationConnection` / `IntegrationSyncLog` para conexões, tokens criptografados e logs de sincronização.
- `HealthDataRecord` continua como entrada bruta. Cada atividade importada gera ou atualiza uma `ActivitySession` (`linkedEntityType = "ACTIVITY"`).
- Ponte nativa (`/api/integracoes/ponte/ingest`) já existente para Apple Saúde e Health Connect.

### 7.2 Modalidades (lista inicial)

Bike (estrada, indoor/ergométrica, mountain bike), Hyrox, natação (piscina, águas abertas), caminhada, trilha, funcional/cross, HIIT, remo, elíptico, pilates, yoga, lutas, dança, futebol, beach tennis/tênis, vôlei, basquete, escalada, outro.

Musculação e corrida **também** aparecem como modalidades: atividade do relógio desse tipo sem sessão correspondente no app entra como atividade livre. Se houver sessão correspondente, junta-se a ela (§7.4).

Mapeamento: cada fonte traz o tipo dela (ex.: Garmin `cycling`, Apple `HKWorkoutActivityTypeCycling`). Uma tabela de tradução converte para a modalidade do ApexFit; tipo desconhecido vira "Outro", e o aluno pode corrigir.

### 7.3 Fontes de dados e ordem

| Ordem | Fonte | Como chega | Dependência |
| --- | --- | --- | --- |
| 1 | Registro manual | Formulário por categoria | Nenhuma |
| 2 | Arquivo .FIT / .GPX / .TCX | Upload do arquivo exportado do app do relógio | Biblioteca de leitura de FIT (a escolher pelo construtor; licença livre) |
| 3 | Polar | AccessLink API (OAuth2 + aviso automático de treino novo) | Cadastro gratuito de desenvolvedor Polar |
| 4 | Garmin | Garmin Connect Activity API (aviso automático) | **Aprovação da Garmin** (programa de parceiros) |
| 5 | Apple Watch / Apple Saúde | Ponte nativa já pronta no servidor | **App iOS nativo** |
| 6 | Samsung / Wear OS / Pixel | Health Connect pela ponte | **App Android nativo** |
| — | Strava | Já implementado na Minha Saúde (aguardando credenciais); passa a alimentar Atividades | Credenciais Strava; termos de uso proíbem mostrar ao personal (§7.6) |
| — | Coros, Suunto, Fitbit | Depois, conforme aprovação de cada marca | Parcerias |

Integração só é marcada "conectada" com conexão real; sem credenciais, o card mostra "Disponível em breve" ou "Depende de aprovação".

### 7.4 Regras de deduplicação e vínculo

1. Mesma fonte + mesmo `externalId` → atualiza, não duplica.
2. Fontes diferentes, mesma modalidade, início a até 5 min um do outro e duração a ±10% → é a mesma atividade. Fica a de maior prioridade (relógio direto > arquivo > Strava > manual); a outra vira `DUPLICATE` e completa campos vazios da principal.
3. Atividade de relógio do tipo musculação ou corrida cujo horário cruza uma `WorkoutSession`/`RunningSession` do app → **junta-se à sessão** (`linked...Id`): a sessão ganha FC média e máxima, calorias e zonas. Não aparece como atividade separada.
4. O aluno pode desfazer um vínculo ou uma deduplicação errada.

### 7.5 Telas

**Treinos → aba "Atividades"**:
```
[ Meus treinos ] [ Histórico ] [ Atividades ]

Esta semana: 4 atividades · 3h40 · 2.150 kcal      [ Buscar do relógio ]
┌──────────────────────────────────────────┐
│ Bike · hoje 07:10 · Garmin               │
│ 42,3 km · 1h28 · 812 kcal · FC 148       │
└──────────────────────────────────────────┘
┌──────────────────────────────────────────┐
│ Hyrox · ontem · Apple Watch              │
│ 1h06 · 980 kcal · 16 voltas              │
└──────────────────────────────────────────┘
[ + Registrar manualmente ]   [ Importar arquivo ]
```

**Detalhe da atividade:** cabeçalho (modalidade, data, fonte), métricas principais, gráfico de FC e zonas, voltas, mapa (se houver GPS e o aluno permitir), campos da modalidade, observação e esforço, opções "ocultar do personal", "corrigir modalidade" e "excluir".

**Registrar manualmente:** escolhe a categoria (grade de ícones) e preenche data, duração, distância (quando fizer sentido), calorias e FC opcionais, e observação.

**Dispositivos:** a central da Minha Saúde (`/app/saude/dispositivos`) ganha os cards Polar, Garmin e "Importar arquivo", com o estado real de cada um. Pela aba Atividades, um atalho "Conectar relógio" leva até lá.

**Home:** "Atividade recente" passa a incluir atividades livres junto dos treinos concluídos.

**Personal:** no painel do aluno, uma seção "Atividades": lista e resumo semanal (sessões, tempo, distância, calorias, por modalidade). Só com vínculo ativo, sem as atividades ocultadas.

### 7.6 Permissões e privacidade

- O personal com vínculo `TrainerStudent` ACTIVE vê as atividades. Isto foi decidido pelo usuário e não depende das categorias clínicas da Minha Saúde.
- O aluno pode ocultar atividades uma a uma.
- A rota GPS é privada por padrão: o personal vê a rota só se o aluno permitir.
- Dados vindos do **Strava** não aparecem para o personal (termos da API do Strava) e ficam marcados `OWNER_ONLY`.
- Tokens criptografados (`encryptSecret`), estado OAuth assinado, avisos automáticos (webhooks) validados, limite de requisições: mesmo padrão do Strava já implementado.
- Exportação LGPD inclui as atividades. A exclusão da conta apaga em cascata.

## 8. O que ficou para o construtor (decisões dele)

- Biblioteca de leitura de .FIT e de .GPX/.TCX (licença livre, mantida).
- Formato exato dos JSONs de voltas, zonas e rota.
- Tabela de tradução de tipos de cada fonte para as modalidades.
- Ícones por modalidade (lucide).
- Tamanho máximo do arquivo importado (sugestão: 20 MB) e onde guardar o original (sugestão: não guardar, só os dados extraídos).

## 9. Minhas decisões (para o usuário conferir)

1. **Calorias:** a v1 **não estima** calorias. Aparecem só as do relógio ou as digitadas, marcadas pela origem. Estimar por tabela de esforço pode vir depois, sempre identificado como "estimado".
2. **Ordem das integrações:** manual → arquivo → Polar → Garmin → Apple/Samsung (com app nativo). A Garmin entra assim que a aprovação sair.
3. **Musculação e corrida do relógio sem sessão no app** viram atividade livre, sem criar sessão de musculação ou corrida.
4. **Strava** alimenta Atividades, mas não é mostrado ao personal.
5. A **rota GPS** fica oculta para o personal por padrão.
6. Primeira entrega: tabela + aba + detalhe + manual + importação de arquivo + painel do personal + deduplicação. Polar na segunda entrega; Garmin quando houver aprovação.

## 10. Testes esperados

- Deduplicação (mesma fonte, fontes diferentes, prioridade, desfazer).
- Vínculo com musculação/corrida existente.
- Leitura de arquivos .FIT/.GPX sintéticos.
- Permissões: personal com/sem vínculo, atividade oculta, Strava oculto ao personal, rota oculta.
- Isolamento entre alunos.
- Webhooks: assinatura inválida rejeitada.
- Telas em 320–430 px sem rolagem horizontal; painel do personal em desktop.
