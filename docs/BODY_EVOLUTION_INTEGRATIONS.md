# Evolução Corporal — Matriz de Integrações, Bluetooth & LGPD

> Última atualização: 2026-12-21 · Projeto: **ApexFit**

## 1. Matriz de Compatibilidade

| Fabricante / Ecossistema | Conexão | Status Real | Credenciais / Requisitos | Limitações |
|---|---|---|---|---|
| **Balanças genéricas BLE (GATT `0x181D`/`0x181B`)** | Web Bluetooth (BLE) | Parser implementado (`src/modules/body-evolution/ble/parser.ts`) — pendente homologação em balança física | Nenhuma | iOS Safari/PWA e Firefox não suportam Web Bluetooth nativo. |
| **Withings** | Cloud API (OAuth 2.0 + Webhook) | Conector implementado (`src/modules/body-evolution/connectors/withings.ts`) | `WITHINGS_CLIENT_ID` e `WITHINGS_CLIENT_SECRET` no servidor | Permanece em `PERMISSION_PENDING` até configuração das credenciais oficiais. |
| **Apple HealthKit** | Ponte nativa iOS | Contrato backend pronto (`/api/student/body-evolution/integrations/health-platform`) | Empacotamento nativo iOS (Capacitor) + aprovação Apple | PWA no Safari não acessa HealthKit diretamente. |
| **Android Health Connect** | Ponte nativa Android | Contrato backend pronto (`/api/student/body-evolution/integrations/health-platform`) | Empacotamento nativo Android (Capacitor) + permissões Google Play | PWA não acessa Health Connect diretamente. |
| **Xiaomi / Zepp Life** | Ponte nativa | `NOT_COMPATIBLE` (direto) | Usar Zepp Life → Health Connect / Apple Health | Sem API pública de nuvem aberta; protocolo BLE proprietário. |
| **RENPHO** | Ponte nativa | `NOT_COMPATIBLE` (direto) | Usar Health Connect / Apple Health ou manual | Sem API REST pública aberta. |
| **Fitdays** | Ponte nativa | `NOT_COMPATIBLE` (direto) | Usar Health Connect / Apple Health ou manual | Protocolo proprietário. |
| **Garmin (Index S2)** | Cloud API | `IN_DEVELOPMENT` | Parceria comercial Garmin Health | API exige aprovação empresarial formal. |
| **Eufy** | Ponte nativa | `NOT_COMPATIBLE` (direto) | Usar Health Connect / Apple Health ou manual | Sem OAuth público aberto. |
| **Samsung Health** | Ponte nativa | `IN_DEVELOPMENT` | Via Android Health Connect ou SDK Samsung | Requer camada nativa Android. |

## 2. Variáveis de Ambiente (Servidor)

- `INTEGRATION_ENCRYPTION_KEY`: chave usada para derivar AES-256-GCM dos tokens OAuth (`encryptSecret`/`decryptSecret` em `src/lib/crypto.ts`). Recomendado configurar em produção (32+ bytes aleatórios).
- `WITHINGS_CLIENT_ID`: ID do aplicativo no portal Withings Developer.
- `WITHINGS_CLIENT_SECRET`: segredo OAuth do aplicativo Withings.

> **Segurança:** Nenhum token OAuth ou chave secreta é exposto ao frontend.

## 3. Avaliação de Camada Nativa (Capacitor — sem migração obrigatória)

Como o ApexFit atual é um PWA Next.js 16, o acesso a **Apple HealthKit** e **Android Health Connect** não é permitido diretamente pelo navegador.

- **Recomendação futura (não executada):** envolver o build web/PWA com **Capacitor** mantendo 100% do backend Next.js/Prisma atual.
- **Plugin iOS/Android:** adicionar bridge de leitura pontual que envia os registros normalizados para `POST /api/student/body-evolution/integrations/health-platform`.
- **Impacto:** zero reescrita de UI ou banco de dados; exige contas Apple Developer / Google Play Console e revisão de permissões de saúde.

## 4. Regras de Integridade e LGPD

- **Massa magra (`lean_mass_kg`) ≠ Massa muscular (`muscle_mass_kg`)**: armazenadas e exibidas como métricas distintas.
- **Índices proprietários** (`visceral_fat_index`, `metabolic_age_years`): bloqueados para comparação direta entre fabricantes diferentes.
- **Deduplicação multi-origem**: `externalMeasurementId` + hash determinístico (`studentId` + bucket de 5 min + peso arredondado em `0,1 kg`).
- **Balanças compartilhadas**: medições automáticas ficam com `needsUserConfirmation: true` até confirmação explícita do aluno.
- **LGPD**: tabela `HealthDataPermission` permite revogar acesso de personal ou nutricionista a qualquer momento (`403 HEALTH_DATA_ACCESS_REVOKED`), auditoria completa em `BodyAssessmentAuditLog` e exportação JSON em `GET /api/student/body-evolution/permissions?export=lgpd`.
- **Relatórios PDF**: gerados sem dependências pesadas (`src/modules/body-evolution/pdf-generator.ts`), preservando a origem real de cada medição.

## 5. Separação: Pronto vs Pendente

- **Pronto e testável agora:** Banco de dados (9 novas tabelas + migration aditiva), motor de cálculo/comparação, registro manual simples e completo, histórico permanente, edição/exclusão auditada, card na Home, integração com Minha Rotina, notificações neutras, permissões LGPD, exportação JSON e PDF, portais Personal e Nutricionista, parser BLE GATT (`0x181D`/`0x181B`) e conector Withings OAuth 2.0.
- **Pendente de credenciais / hardware / nativo:** Credenciais OAuth Withings em produção, teste em balança física BLE compatível, empacotamento nativo Capacitor para HealthKit e Health Connect, e parceria comercial Garmin Health.
