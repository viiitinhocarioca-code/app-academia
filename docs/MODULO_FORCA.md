# Módulo Força

Para quem está emagrecendo, com ou sem medicamento, manter a força.

> **Rascunho.** Os treinos, os limites e os textos de segurança ainda precisam da validação de um
> profissional com CREF e de um médico. Não divulgar como pronto antes disso.

## O que faz

| Parte | Onde fica |
| --- | --- |
| Perguntas iniciais (18+ e 5 perguntas de saúde) | `/app/forca` |
| "Como você está hoje?": normal, curto, descansar ou atendimento médico | `/app/forca`, antes de cada treino |
| Check-in da semana | `/app/forca` |
| Aplicações, com lembrete e troca de local | `/app/forca` |
| Teste da cadeira de 30 segundos | `/app/forca` e página do aluno |
| Proteína fácil, montada pelo nutricionista | página do paciente e `/app/forca` |
| Relatório em PDF para a consulta | `/app/forca` |
| Três modelos de treino: começando, mantendo e em casa | página do aluno, para o personal |
| Alarme de força: peso e força caindo juntos | Raio-X e notificações |

## Limites

- Não sugere, calcula nem muda dose. A dose é um texto copiado da receita.
- Só registra medicamento com receita e registro na Anvisa. Alguns nomes irregulares são bloqueados,
  mas a lista (`isBlockedProduct`) não é completa.
- Aplicação semanal fora do dia: o app não indica a próxima data e não envia lembrete por 4 dias.
  Orienta confirmar com o médico ou farmacêutico.
- Sinal de alerta no dia bloqueia o treino e mostra o SAMU (192).
- Respostas iniciais não aparecem para os profissionais. Eles veem só se falta liberação médica.
- Sintomas e medicamento dependem da autorização do aluno, em Privacidade. A dose não é mostrada.
- Quem relata transtorno alimentar não vê peso nem gramas no módulo.
- Modelo de treino vira uma ficha em rascunho. Só chega ao aluno quando o personal publica.
- O texto do lembrete é neutro, porque aparece na tela bloqueada.

Regras em `src/modules/forca/engine.ts`; treinos em `programs.ts`.

## Instalar

```bash
npm install
npx prisma generate
npx prisma migrate deploy
```

A migração `20261222230000_strength_care_module` só acrescenta tabelas e colunas.

## Avisos com o app fechado

1. `npm run push:keys` mostra quatro linhas. Copie para o `.env` do servidor.
2. Gere a versão de produção (`npm run build`), porque a chave pública entra na compilação.
3. Deixe rodando `npm run worker:notify`, ou faça um agendador chamar a cada minuto
   `POST /api/cron/notifications` com `Authorization: Bearer <CRON_SECRET>`. Use só um dos dois.
4. Cada pessoa ativa em Notificações. No iPhone, o app precisa estar na Tela de Início.

Não funciona com `npm run dev`, que remove o service worker de propósito.

## Testes

```bash
npx tsx --test tests/forca.test.mts
```
