# Redesenho da interface: Início com a carta, jogos resolvidos no cartão — Desenho

Data: 2026-11-24 · Status: aguardando aprovação do usuário
Mockup aprovado (opção B): https://claude.ai/artifact/Ed6cxiV9f8b8bTrCWHswc9

## Intenção

O app gere um futebol semanal ou mensal e precisa ser rápido. Hoje o jogador abre o
app numa lista de jogos sem informação, a carta dele fica escondida na aba Elenco e,
para confirmar presença e pagar, ele entra no jogo e alterna entre as abas
Presença/Pagamento/Times. O usuário quer:

- que **a carta do jogador seja sempre a primeira visão** do app;
- que o jogador **revise os jogos marcados** dali mesmo;
- simplificar componentes que ficaram complicados.

## Objetivos

1. **Nova aba "Início" como tela padrão** (opção B do mockup): faixa com a carta do
   jogador (mini carta, nome, posição, perna ruim, selo "Mensalista"/"Avulso", botão
   "Editar carta") e, abaixo, a lista "Seus jogos".
2. **Cartão de jogo resolvível**: cada jogo agendado mostra título, data/hora, valor
   (ou "grátis"), seus status de presença e de pagamento, contagem de confirmados
   (`8/10` quando houver vagas definidas pela formação: `2 × players_per_team`) e as
   ações diretas:
   - sem resposta → **Vou** / **Não vou**;
   - vou + jogo cobrado + falta pagar → **Pagar R$ X** (abre o Pix numa folha
     inferior com "Já paguei, pedir validação") / **Não vou**;
   - vou + aguardando admin → selo "Aguardando admin";
   - vou + pago → selo "Pago".
     Tocar no cartão (fora dos botões) abre o detalhe do jogo.
3. **Admin no Início**: botão "+ Novo jogo" e aviso "N pagamentos para validar"
   (abre a fila na aba Pagamentos) e "N pedidos de carta" (abre a aba Seção), só
   quando N > 0.
4. **Detalhe do jogo com lista única**: substituir as abas Presença/Pagamento/Times
   por uma tela com:
   - cabeçalho (título, data, local, valor, ações do admin: editar/cancelar/excluir);
   - sua resposta (Vou/Não vou e, se cobrado, pagar);
   - **lista única de jogadores** com dois sinais por linha: presença
     (Vai/Não vai/Pendente) e, em jogo cobrado, pagamento (Pago/Aguardando/Falta
     pagar/Liberado/Mensalista em dia). Ações do admin por linha continuam
     (`AcoesPagamentoAdmin`, marcar presença);
   - filtros simples: Todos · Vão · Falta pagar (o último só em jogo cobrado);
   - botão **"Sortear times"** que abre a visão de times existente (`TeamsStep`).
5. **Menu inferior**: Início · Elenco · Pagamentos · Seção. A aba "Jogos" deixa de
   existir; jogos passados e cancelados ficam no fim do Início, recolhidos.
6. **Elenco em grade**: cartas pequenas (`size="sm"`) em grade de 2 colunas no celular
   (mais colunas em telas largas). A carta do próprio usuário não se repete: aparece
   só no topo do Elenco ou só na grade (escolha do construtor, sem duplicar). Tocar
   numa carta abre a carta grande com as ações (editar, mensalista, excluir).
7. **Textos**: trocar "Jogador de outro usuário" por nada (ou pelo nome curto),
   "Adicionado pelo admin" por "Sem conta no app"; o rótulo do menu volta a
   "Pagamentos" se couber em 320px, senão "Pagar".
8. **Quebrar componentes grandes** (`AbaJogos.tsx` com ~1.400 linhas e
   `routes/index.tsx` com ~900) em arquivos com uma responsabilidade cada.

## Não-objetivos

- Mudar banco, RPCs, regras de pagamento, sorteio ou cálculo de overall.
- Trocar a navegação por rotas separadas (abordagem B descartada).
- Mudar a identidade visual (preto/amarelo, cartas FIFA) ou a tela de login.
- Novas funcionalidades além das listadas (notificações, chat, estatísticas).

## Anti-objetivos

- A carta deixar de ser a primeira coisa visível ao abrir o app.
- Precisar de mais toques que hoje para confirmar presença ou pagar.
- Quebrar links já compartilhados (`?aba=jogos&jogo=…`, `?invite=…`).
- Regressões no sorteio salvo, rascunhos de formulário ou fluxo de convite.

## Restrições

- Manter as regras do `AGENTS.md` (overall só em `players.ts`, sorteio só em
  `team-balancer.ts`, pagamentos em `payments.ts`, elegibilidade do sorteio vinda do
  banco).
- Botões só pelos componentes de `src/components/ui` (lint de botões crus).
- Mobile-first, sem rolagem horizontal de 320px a 1280px (`tests/mobile-smoke.mjs`).
- pt-BR em toda a interface.

## Abordagens

- **A) Reorganizar por dentro mantendo a navegação por parâmetros de URL (escolhida).**
  Nova aba `aba=inicio` como padrão, detalhe do jogo reaproveitando `jogo=<id>`,
  componentes quebrados por responsabilidade. Mantém links e testes de navegação,
  não toca no banco.
- **B) Uma rota por tela (`/`, `/jogo/$id`, `/elenco`…).** Código mais separado, mas
  reescreve toda a navegação e testes, e quebra links antigos.
- **C) Só adicionar a tela Início.** Não resolve os componentes complicados.

O usuário aprovou a opção B do mockup para o Início e as propostas de detalhe do jogo,
menu e Elenco ("Perfeito"); a abordagem A é escolha minha, apresentada ao usuário.

## Compatibilidade de navegação

- `aba` aceita `inicio | elenco | pagamentos | secao`; padrão `inicio`.
- `aba=jogos` (links antigos) é tratado como `inicio`; `?aba=jogos&jogo=<id>` abre o
  detalhe do jogo. `visao=presenca|pagamento` cai no detalhe; `visao=times` abre os
  times.
- Diálogos `novo-jogo`/`editar-jogo` continuam pelos mesmos parâmetros.

## Decisões tomadas por mim (Claude) após a revisão — o usuário pode corrigir

1. **Jogo passado com dívida continua no topo.** "Passado" = `ends_at` < agora. Um
   jogo passado em que você ainda deve (cobrança PENDING/REQUESTED) fica em
   "Seus jogos" com o botão **Pagar** até ser quitado; só vai para "Jogos
   anteriores" (recolhido) quando não houver nada pendente para você.
2. **Mensalista no cartão do jogo cobrado** vê o status da mensalidade do mês do jogo:
   botão "Pagar mensalidade R$ Y" (abre o Pix da mensalidade) quando em aberto, selo
   "Mensalista em dia" quando paga/liberada, "Mensalidade não gerada" quando não
   existir.
3. **Jogos cancelados** continuam visíveis só para o admin (como hoje, sem mudar o
   banco), recolhidos no fim do Início.
4. **Dados dos cartões**: uma consulta agrupada de presença dos jogos listados
   (`event_attendance` com `in(event_id, …)`, já permitida pelo RLS de membros), com a
   mesma atualização periódica e invalidação após Vou/Não vou. Os pagamentos já vêm da
   consulta da seção. Nenhuma mudança no banco.
5. **Pedido de carta pendente**: o topo do Início mostra a carta escolhida em versão
   apagada com "Aguardando o admin confirmar" e "Cancelar pedido". Os jogos aparecem
   só para leitura (sem Vou/Não vou), com o aviso "Você poderá responder quando o
   admin aprovar".
6. **Desistir depois de pagar**: o cartão mantém um "Não vou" discreto. Se houver
   pagamento pago ou aguardando, aparece uma confirmação: "Seu pagamento continua
   registrado; combine a devolução com o admin."

## Deixado para quem constrói

- Nomes e divisão exata dos novos componentes.
- Ordem visual fina dentro do cartão e do detalhe, seguindo o mockup B.
- Onde fica a carta do próprio usuário no Elenco (topo ou grade, sem repetir).
