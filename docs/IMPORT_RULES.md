# Importação no ApexFit

Em /personal/importar, use os modelos de alunos, fichas e avaliações. Em /nutri/importar, use pacientes e planos alimentares. O profissional precisa ter autorização para tratar os dados. Os arquivos são analisados pelo servidor local. O histórico inclui dados das linhas no banco e deve ter acesso restrito ao responsável.

## Procedimento

1. Baixe o modelo no módulo correspondente. Use UTF-8 e até 500 linhas, com cabeçalhos únicos e arquivo de até 5 MiB.
2. Confira campos e associações. Remapeie as colunas e ajuste registros. Qualquer edição exige gerar outra prévia. O nome ou apelido do exercício deve corresponder a um único exercício global ativo. O exercício ambíguo permanece em revisão.
3. Confirme a gravação das linhas válidas. A conta e o vínculo são criados juntos. Os limites do plano são consultados. Uma conta existente não é apropriada por outro profissional.
4. O personal pode criar rascunhos de fichas agrupados por e-mail e nome, com dias e exercícios em ordem de arquivo. Use valores explícitos para séries, repetições e descanso. A carga é opcional. A avaliação usa data ISO e peso. O nutricionista pode criar rascunhos com título e orientações por refeição.
5. Um vínculo ativo é necessário na gravação de cada rascunho. Confira o resultado e selecione apenas as linhas com erro para outra prévia. Para fichas incompletas, revise o rascunho existente antes de reenviar. O mesmo nome para a mesma pessoa e profissional bloqueia outra criação. Avaliações repetidas no mesmo dia também são bloqueadas.
6. Desfazer uma importação de alunos arquiva vínculos do lote. As contas permanecem disponíveis. Rascunhos devem ser revisados no módulo de origem.

## Limitações

CSV aceita vírgula ou ponto e vírgula, uma linha física por registro. XLSX lê a primeira folha com XML simples, compactação comum e limite de 15 MiB para entradas processadas. Fórmulas e alguns objetos incorporados são recusados. PDF só aceita texto literal em operadores Tj sem compressão com estrutura tabular. Não há OCR nem suporte geral a documentos de layout arbitrário. Para esses casos, exporte os dados autorizados no modelo CSV. Não se presume equivalência nutricional de texto livre.

Testes em tests/fase41_integracao.test.mts e tests/fase41_c_productivity_consulting.test.mts. Falta homologar amostras reais anonimizadas de diferentes fornecedores, arquivos corrompidos e retenção de linhas sensíveis.
