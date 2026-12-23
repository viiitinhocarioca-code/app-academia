# Minha Saúde — Relatório de testes

Execução em 2026-12-23, banco local de desenvolvimento (`localhost:5435`), dados sintéticos criados e apagados pelos próprios testes (e-mails `teste-saude*@teste.local`). Nenhuma chamada real a provedores externos: rede simulada com `fetch` falso ou porta fechada.

## Suítes do módulo

| Suíte | Testes | Resultado | Cobre |
| --- | --- | --- | --- |
| `tests/saude_fase1.test.mts` | 25 | 25/25 | Agenda prescrita e versões, divergência neutra, idempotência, duplicidade, data futura, estoque (consumo/estorno/saldo), revisões, calendário, check-in (dia isolado, "Nenhum" exclusivo), sintomas e aviso de segurança, isolamento entre pacientes, equipe/consentimento, pausa/encerramento, ocultar módulo |
| `tests/saude_fase23.test.mts` | 10 | 10/10 | Evolução sem estimativa, jornada sem cópias, entre aplicações, nutrição, cofre (assinatura binária, token, isolamento, acesso auditado, exclusão), exames por unidade, despesas sem duplicidade, viagem sem ajuste de fuso, relatório/PDF, notificações idempotentes |
| `tests/saude_fase4.test.mts` | 13 | 13/13 | Registro pendente bloqueia; só admin aprova; convite pendente sem acesso; aceite libera só categorias escolhidas; prescrição validada com versão preservada; assessor não prescreve; **isolamento entre colegas da mesma clínica**; admin sem acesso clínico; nota privada não vaza; central de feedback e resposta sem nota interna; agenda no calendário do paciente; programa e permissão de modelo da clínica; familiar e **revogação imediata**; mensagem genérica para e-mail não habilitado; auditoria de leitura |
| `tests/saude_fase56.test.mts` | 12 | 12/12 | Flags e infraestrutura; **IA indisponível** (desligada, sem consentimento, provedor fora do ar) com fallback determinístico; validação de saída da IA; OCR desligado e mapeamento de indicador; central de dados (idempotência, atualização, conflito, estimativa pendente); **Strava**: state assinado/adulterado, mapeamento, **expiração e rotação de token**, falha do provedor, permissões de uso, desconexão; ponte nativa bloqueada e token inválido; balança (estabilidade, tara, unidades); saúde feminina; pós-tratamento; hábitos; relatório longitudinal 365 dias |

**Total do módulo: 60/60.**

## Regressão

Executadas junto: `forca`, `body_evolution`, `health_permissions`, `fase41_b_clinics_multidisciplinary`, `fase2_complete`, `rotina_v2_reminders`, `raio_x`, `fase1_assessments_lgpd` — **110/110** no conjunto (módulo + regressão).

Verificações estáticas: `npx tsc --noEmit -p .` 0 erros · `npx eslint .` 0 · `npx next build` 251/251.

## Navegador (dev local, contas do seed)

- Aluno: 31 rotas de `/app/saude/*` em 320, 360, 375, 390, 414 e 430 px (fases 1–3) e as telas novas em 320/390/430 — sem rolagem horizontal nem erro.
- Fluxos reais: cadastro de tratamento, registro de aplicação, check-in, sintomas, estoque, compromisso, exame, upload/visualização de documento (200 com token; 403 sem token/adulterado; 401 sem sessão), despesa do estoque, viagem, relatório PDF.
- Profissional (personal do seed): `/saude-pro`, feedback, programas, perfil e visão 360 em 320, 390, 768, 1024 e 1366 px. Sem categorias autorizadas, a visão mostra só "—".
- Admin: `/admin/saude` em 390 e 1024 px; API clínica `/api/pro/saude/painel` devolve **403** para o admin.

## Não testado (exige infraestrutura externa)

- Strava real (credenciais, aprovação de app, webhook público HTTPS).
- HealthKit/Apple Watch e Health Connect (apps nativos inexistentes).
- Garmin, Fitbit, Samsung (credenciais/parcerias).
- Balança Bluetooth física (Web Bluetooth só testado nas regras puras).
- Chamada real de IA e OCR (sem chave configurada); só testados caminhos de indisponibilidade e validação.
- Push com app fechado (VAPID + worker) e celular físico.
- `npm test` completo de todas as suítes do projeto não foi rodado nesta sessão (apenas as listadas).
