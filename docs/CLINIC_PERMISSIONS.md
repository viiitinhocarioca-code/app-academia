# Permissões de clínicas • Fase 4.1-B

Em revisão. Acesso em /academia → Abrir clínica e agenda. São usadas as organizações, unidades, contas, vínculos e auditoria já existentes.

| Perfil | Operações |
| --- | --- |
| Proprietário e gestor | Configuração institucional, unidades, equipe, agenda e indicadores. Categorias clínicas exigem perfil aprovado e vínculo ativo com o aluno. |
| Recepção | Cadastro pelo ID do aluno, agenda, presença, indicadores agregados e criação de notas administrativas. Prontuário e linha do tempo retornam 403. |
| Personal ou nutricionista aprovado | Categorias da própria área quando vinculado, autorizações recebidas e anotações destinadas ao profissional. |
| STAFF | Sem acesso ao painel clínico. |

O cadastro administrativo omite metas e perfil de saúde. Notas privadas ficam com o autor. Compartilhar uma nota exige finalidade e destinatário aprovado da clínica. A visibilidade PATIENT não libera a nota para toda a equipe. Leituras do prontuário registram as categorias e IDs de notas consultados. Somente o paciente ou o concedente revoga permissões. Autorizações recebidas não podem ser redelegadas.

O desligamento encerra a associação, revoga autorizações enviadas e recebidas e retira o usuário dos destinatários selecionados. Preserva anotações e agendamentos. O histórico é auditado. As tarefas exigem domínio permitido e responsabilidade. O reagendamento exige início e fim novos e verifica interseção por profissional ou paciente, sem expor registros de outra clínica.

## Homologação

Em uma base de teste, executar `npx tsx --test tests/fase41_b_clinics_multidisciplinary.test.mts`. Verificar também o painel com perfis separados, filtro de período e unidade, confirmação, reagendamento e desligamento simultâneo. Requer validação jurídica antes da produção.

## Compartilhamento de registros pessoais

Em Perfil → Permissões → Compartilhamento com clínicas, o paciente escolhe a organização e confirma cada registro. A lista oferece os 30 registros recentes de cada módulo e permite revogar todas as autorizações ativas, inclusive de itens antigos. A tabela ClinicRecordConsent guarda a referência por organização-paciente, tipo de origem e identificador. A migração inicia sem autorizações. O profissional ainda precisa de acesso à categoria. Uma autorização de categoria sozinha nunca inclui o histórico global.

O servidor valida titularidade, vínculo ativo, autoria elegível, publicação quando aplicável e opção de privacidade do check-in. O paciente autoriza o uso de um registro na organização, sem atestar onde ele foi originalmente produzido. O registro pode ser consultado com suas atualizações até a revogação. Testar com duas clínicas, mesmo aluno e mesmo profissional. Autorizar um único registro na primeira e conferir que a segunda não recebe o conteúdo. Revogar e consultar novamente.

## Anotações e histórico

No mesmo seletor de clínica, Orientações da equipe exibe apenas notas PATIENT do próprio aluno com vínculo ativo. A abertura gera evento de leitura. O autor autorizado pode editar o texto e mantém a categoria, visibilidade e destinatários originais. A edição exige a versão atual, registra o evento sem reproduzir o conteúdo e recusa uma gravação desatualizada com 409. O histórico das tarefas lista criação e mudanças de situação a partir da auditoria, limitado às tarefas do plano visível. A alteração de situação e o evento são gravados na mesma transação.

## Agenda

Selecione a data e o profissional, informe a janela de atendimento e a duração de 15 a 180 minutos. A busca mostra intervalos sem conflito nas agendas clínica e nutricional, sem divulgar detalhes dos outros compromissos. O horário escolhido preenche o formulário. A busca não reserva o intervalo nem garante expediente. Agendar e reagendar validam conflitos pelo paciente ou profissional nos dois módulos. As consultas nutricionais preexistentes usam data e hora civil interpretadas em UTC−03, enquanto as datas clínicas são instantes absolutos. Homologar outros fusos antes de expandir. A agenda não replica notas nutricionais nem cria cópias das consultas.

## Pendências

Faltam expediente recorrente por profissional, visão única de compromissos com proveniência organizacional confirmada no módulo nutricional, aceite de convites, limites SaaS por clínica e homologação completa no navegador.

