# Minha Saúde — Acompanhamento da implementação

> Estados: **Implementado e testado** · **Implementado, aguardando teste externo** · **Infraestrutura implementada** · **Bloqueado por dependência externa** · **Aguardando validação clínica ou jurídica**.
> "Testado" = teste automatizado executado e, quando há tela, verificação no navegador (banco local, dados sintéticos).
> Última atualização: 2026-12-23. Nada foi commitado nem publicado.

Projeto: `C:\Users\vitor\app-academia`. Documentos relacionados: `MINHA_SAUDE_ARCHITECTURE.md`, `MINHA_SAUDE_TEST_REPORT.md`, `MINHA_SAUDE_EXTERNAL_DEPENDENCIES.md`, `MINHA_SAUDE_SECURITY_REVIEW.md`, `MINHA_SAUDE_DEPLOYMENT_GUIDE.md`.

## 1. Resumo por fase

| Fase | Itens | Implementado e testado | Aguardando teste externo | Bloqueado externo | Conclusão de código |
| --- | --- | --- | --- | --- | --- |
| 1 — Núcleo (tratamento, aplicação, calendário, check-in, sintomas, estoque, equipe) | 9 telas | 9 | 0 | 0 | 100% |
| 2 — Integração (evolução, jornada, mapa, entre aplicações, nutrição) | 5 telas | 5 | 0 | 0 | 100% |
| 3 — Gestão (exames, cofre, relatório, despesas, viagem) | 5 telas | 5 | 0 | 0 | 100% |
| 4 — Profissionais e clínicas | 11 | 11 | 0 | 0 | 100% (2 limitações, §4) |
| 5 — Dispositivos, dados, IA, OCR, 3D | 14 | 5 | 4 | 5 | 64% |
| 6 — Saúde feminina, pós-tratamento, hábitos, longitudinal | 9 | 9 | 0 | 0 | 100% |
| Transversal (flags, admin, segurança, testes, documentos) | 5 | 5 | 0 | 0 | 100% |
| **Total** | **58** | **49 (84%)** | **4 (7%)** | **5 (9%)** | **91% implementado** |

As fases 1–3 contam 19 itens (18 telas + perfil do módulo). Os itens bloqueados dependem de credenciais, parcerias, apps nativos ou arte oficial; o código não os simula.

## 2. Telas do paciente (mockups 01–18)

Mockups **08 e 13–18 validados pelo usuário em 2026-12-23** (antes estavam "para validar"). 01–07 e 09–12 já eram referência aprovada.

| # | Tela | Rota | Estado |
| --- | --- | --- | --- |
| 01 | Minha saúde | `/app/saude` | Implementado e testado |
| 02 | Registrar aplicação | `/app/saude/aplicacao` | Implementado e testado |
| 03 | Calendário (inclui compromissos de clínica e de profissional) | `/app/saude/calendario` | Implementado e testado |
| 04 | Check-in diário | `/app/saude/checkin` | Implementado e testado |
| 05 | Minha evolução | `/app/saude/evolucao` | Implementado e testado |
| 06 | Minha jornada | `/app/saude/jornada` | Implementado e testado |
| 07 | Mapa corporal | `/app/saude/mapa` | Implementado e testado (costas e 3D: bloqueado por arte oficial) |
| 08 | Meu estoque | `/app/saude/estoque` | Implementado e testado · mockup validado |
| 09 | Meus exames | `/app/saude/exames` | Implementado e testado |
| 10 | Cofre de saúde | `/app/saude/cofre` | Implementado e testado |
| 11 | Relatório para consulta (30/90/180/365 dias) | `/app/saude/relatorio` | Implementado e testado |
| 12 | Despesas de saúde | `/app/saude/despesas` | Implementado e testado |
| 13 | Meu tratamento | `/app/saude/tratamento` | Implementado e testado · mockup validado |
| 14 | Diário de sintomas | `/app/saude/sintomas` | Implementado e testado · mockup validado · textos de alerta aguardando validação clínica |
| 15 | Entre aplicações | `/app/saude/entre-aplicacoes` | Implementado e testado · mockup validado |
| 16 | Nutrição integrada | `/app/saude/nutricao` | Implementado e testado · mockup validado |
| 17 | Modo viagem | `/app/saude/viagem` | Implementado e testado · mockup validado |
| 18 | Minha equipe (médico, clínica, assessor, familiar agora com vínculo real) | `/app/saude/equipe` | Implementado e testado · mockup validado |
| — | Perfil do módulo, lembretes, consentimento de IA | `/app/saude/perfil` | Implementado e testado |

Telas novas do paciente (fases 4–6), sem mockup próprio — seguem o padrão visual das 18:

| Tela | Rota | Estado |
| --- | --- | --- |
| Retornos dos profissionais | `/app/saude/retornos` | Implementado e testado |
| Programas | `/app/saude/programas` | Implementado e testado |
| Central de dispositivos e dados | `/app/saude/dispositivos` | Implementado e testado (conexões reais: ver §5) |
| Balança nutricional | `/app/saude/balanca` | Implementado, aguardando teste externo (balança física) |
| Assistente | `/app/saude/assistente` | Implementado e testado (modo determinístico); IA aguardando teste externo |
| Leitura de documento (OCR) | `/app/saude/ocr` | Implementado, aguardando teste externo |
| Saúde feminina | `/app/saude/feminino` | Implementado e testado |
| Pós-tratamento | `/app/saude/pos-tratamento` | Implementado e testado |
| Hábitos | `/app/saude/habitos` | Implementado e testado |

Profissional: `/saude-pro`, `/saude-pro/paciente/[id]`, `/saude-pro/feedback`, `/saude-pro/programas`, `/saude-pro/perfil`. Admin: `/admin/saude`. **Total: 28 telas do paciente + 5 do profissional + 1 do admin = 34.**

## 3. Fases 1–3 (mantidas)

Decisões e detalhes em `MINHA_SAUDE_ARCHITECTURE.md`. Pontos principais: reuso de `MedicationTreatment`/`MedicationApplication`; prescrição versionada em `HealthPrescriptionVersion`; auditoria em `HealthRecordRevision`; documentos privados com token HMAC; PDF nativo; notificações idempotentes com texto neutro na tela bloqueada.

## 4. Fase 4 — Profissionais e clínicas

| Recurso | Estado | Observação |
| --- | --- | --- |
| Painel profissional (`/saude-pro`) | Implementado e testado | Pacientes vinculados, adesão, alertas, pendências; só categorias autorizadas ("—" nas demais) |
| Painel médico | Implementado e testado | Mesmo painel com prescrição liberada para médico aprovado |
| Clínicas multidisciplinares | Implementado e testado | Reuso de `Organization`; pertencer à clínica **não** dá acesso; modelos da clínica só OWNER/MANAGER |
| Gestão de pacientes | Implementado e testado | Convite por e-mail (resposta genérica). **Limitação:** só convida contas existentes; não cadastra paciente novo |
| Visão 360° (15 abas) | Implementado e testado | Resumo, tratamento, aplicações, sintomas, check-ins, nutrição, hidratação, treino, corrida, peso, composição, sono, exames, documentos, histórico. **Limitação:** documentos aparecem como lista; o profissional não abre o arquivo |
| Prescrição profissional | Implementado e testado | Só médico com registro aprovado, vínculo de médico e categoria de tratamento; cria versão `PROFESSIONAL_VALIDATED`; versões antigas preservadas. Não é receita eletrônica |
| Acompanhamento mensal | Implementado e testado | Comparação mês atual × anterior, sem interpretação clínica |
| Central de feedback | Implementado e testado | Check-ins/sintomas autorizados; resposta ao paciente separada da anotação interna |
| Programas | Implementado e testado | Modelos (emagrecimento, manutenção, pós-tratamento, hábitos etc.) pessoais ou da clínica; paciente também cria |
| Agenda profissional | Implementado e testado | Aparece no calendário do paciente, que confirma; aviso por evento sem dado clínico |
| Permissões profissionais | Implementado e testado | 14 categorias, limites por papel, revogação imediata, auditoria de leitura |

## 5. Fase 5 — Dispositivos, dados e IA

| Recurso | Estado |
| --- | --- |
| Central de dispositivos (estados reais: não conectado, conectado, sincronizando, erro, permissão necessária, dependência externa, indisponível) | Implementado e testado |
| Camada de dados normalizados (`HealthDataRecord`: origem, validação, deduplicação, conflito, revisão do paciente) | Implementado e testado |
| Strava (OAuth, refresh com rotação, sincronização, webhook, desconexão) | Implementado, aguardando teste externo (credenciais e aprovação) |
| Apple Saúde / Apple Watch | Bloqueado por dependência externa (app iOS nativo). Ponte de recepção: infraestrutura implementada e testada |
| Google Health Connect / Samsung | Bloqueado por dependência externa (app Android nativo). Ponte: infraestrutura implementada |
| Garmin | Bloqueado por dependência externa (programa de parceiros; adaptador não escrito) |
| Fitbit | Bloqueado por dependência externa (credenciais; adaptador não escrito) |
| Balança corporal inteligente (Withings/BLE do módulo corporal) | Implementado e testado (já existente, reaproveitado) |
| Balança nutricional Bluetooth (0x181D) | Implementado, aguardando teste externo (aparelho físico) |
| Camada de IA independente de provedor | Implementado, aguardando teste externo (adaptador Anthropic pronto; OpenAI/Gemini/local não implementados) |
| Assistente do paciente e do profissional | Implementado e testado no modo determinístico; IA aguardando teste externo |
| OCR de exames e receitas com revisão obrigatória | Implementado, aguardando teste externo |
| Modelos 3D | Bloqueado por dependência externa (GLB oficiais); 2D oficial mantido |
| Automações por evento (convite, aceite, retorno, agenda, falha de sincronização, relatório) | Implementado e testado |

## 6. Fase 6 — Ciclo de vida

| Recurso | Estado |
| --- | --- |
| Saúde feminina com ativação voluntária | Implementado e testado |
| Calendário menstrual (estimativa só com 3+ ciclos regulares, sem estimativa na menopausa) | Implementado e testado · texto informativo aguardando validação clínica |
| Diário feminino integrado ao check-in | Implementado e testado |
| Integração com treino e nutrição (linha do tempo combinada, sem alteração automática de plano) | Implementado e testado |
| Fases da vida | Implementado e testado |
| Pós-tratamento (motivo do encerramento, acompanhamento) | Implementado e testado |
| Programas de manutenção | Implementado e testado (via Programas) |
| Hábitos (marcação automática por hidratação, refeições, atividade e sono; mensagens positivas) | Implementado e testado |
| Relatório longitudinal 30/90/180/365 dias | Implementado e testado |

## 7. Transversal

| Recurso | Estado |
| --- | --- |
| Feature flags (SaaS) | Implementado e testado; flag só vale com infraestrutura pronta |
| Admin da plataforma sem acesso clínico | Implementado e testado (403 nas APIs clínicas) |
| Segurança ampliada | Implementado e testado (ver `MINHA_SAUDE_SECURITY_REVIEW.md`) |
| Testes adicionais | 25 novos (fase 4: 13; fases 5/6: 12) |
| Cobrança | Não ativada; preços não definidos |
| LGPD, textos clínicos, regulatório | Aguardando validação clínica ou jurídica |

## 8. Migrações (todas aditivas, zero DROP)

1. `20261223130000_minha_saude_fase1`
2. `20261223150000_minha_saude_fase2`
3. `20261223170000_minha_saude_fase3`
4. `20261223190000_minha_saude_fases456` — 12 tabelas novas, colunas em `HealthProfile` e `MedicationTreatment`, enum + STRAVA/FITBIT
5. `20261223193000_minha_saude_agenda_profissional` — `HealthAppointment.createdByUserId`, `confirmedAt`

Aplicadas **somente no banco local** (`localhost:5435`). Nova dependência: `@anthropic-ai/sdk`.

## 9. Testes

Módulo 60/60 · regressão junto 110/110 · `tsc` 0 · `eslint` 0 · `next build` 251/251. Detalhes e o que não foi testado: `MINHA_SAUDE_TEST_REPORT.md`.

## 10. Roteiro de homologação

Use contas de teste em ambiente de homologação, nunca dados reais.

**Paciente**
1. Ative "Minha saúde" no perfil. Cadastre um tratamento e confira a agenda prescrita no calendário.
2. Registre uma aplicação com dose diferente da prescrita: deve aparecer divergência neutra, sem sugestão.
3. Faça o check-in do dia e registre um sintoma intenso: deve aparecer o aviso de segurança.
4. Lance entrada e consumo no estoque. Confira o saldo e a despesa gerada.
5. Envie um PDF ao cofre, abra pela URL temporária e confira o registro de acesso.
6. Cadastre um exame e gere o relatório de 90 dias em PDF.

**Profissional**
7. Com conta de nutricionista ou personal, peça registro em `/saude-pro/perfil`. Confirme que não há acesso enquanto pendente.
8. Como admin, aprove o registro em `/admin/saude`. Confirme que o admin recebe 403 em `/api/pro/saude/painel`.
9. Como profissional, convide o paciente. Como paciente, aceite em "Minha equipe" liberando só 2 categorias.
10. Abra a visão 360: só as 2 categorias aparecem; as demais mostram "—".
11. Crie anotação privada e anotação para o paciente. Confirme que o paciente vê só a segunda em "Retornos".
12. Marque uma consulta. Confirme que aparece no calendário do paciente e que ele consegue confirmar.
13. Com médico aprovado e categoria de tratamento, crie nova versão da prescrição. Confirme que a versão anterior fica preservada.
14. Revogue o vínculo como paciente. Recarregue o painel: o paciente some do profissional.

**Dispositivos e IA (só com credenciais)**
15. Ligue a flag Strava, conecte uma conta de teste, sincronize, confira as atividades e depois desconecte.
16. Com `ANTHROPIC_API_KEY`, dê o consentimento de IA e gere o resumo. Confirme que o texto não traz dose nem diagnóstico.
17. Leia um exame sintético pelo OCR. Confirme que nada é salvo sem revisão.
18. Em Chrome Android, conecte uma balança nutricional padrão 0x181D e pese um alimento.

**Ciclo de vida**
19. Ative saúde feminina, lance 3 inícios de ciclo e confira a estimativa. Mude a fase para menopausa: a estimativa some.
20. Encerre um tratamento com motivo e confira o pós-tratamento. Crie um hábito e confira a marcação automática.
21. Gere o relatório de 365 dias. Confirme que saúde feminina só entra quando marcada.

## 11. Próximas ações

1. Validação clínica dos textos de alerta, do OCR e do assistente; validação jurídica (RIPD, consentimentos, retenção).
2. Credenciais Strava e chave de IA em homologação; base legal para IA.
3. Apps nativos para HealthKit e Health Connect.
4. Arte oficial de costas e modelos GLB.
5. `npm test` completo, rate limit distribuído e autorização para commit e publicação.
