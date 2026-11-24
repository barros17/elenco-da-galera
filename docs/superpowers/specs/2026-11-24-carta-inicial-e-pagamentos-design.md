# Carta no primeiro acesso, aluguel da quadra e pagamentos via Pix — Desenho

Data: 2026-11-24 · Status: aguardando aprovação do usuário

## Intenção

O Elenco da Galera serve para gerir um futebol semanal ou mensal de forma rápida,
dinâmica e personalizada. Hoje o app cuida de seção, elenco, jogos, presença e
sorteio, mas não cuida do dinheiro. O admin precisa:

- cobrar o jogo (avulsos) e a mensalidade (mensalistas) para pagar o aluguel da quadra;
- informar a chave Pix da seção para os jogadores pagarem;
- saber com segurança quem pagou, porque só deve ser sorteado quem pagou.

Além disso, o jogador novo deve começar configurando a própria carta, já que a carta
é a identidade dele no app.

## Objetivos

1. **Carta no primeiro acesso:** depois de entrar/criar uma seção, quem ainda não tem
   carta própria naquela seção vê uma tela obrigatória para criar a carta (nome,
   posição, skills, foto), e só depois vai para Jogos.
2. **Configuração financeira da seção (só admin):** chave Pix, nome do recebedor,
   valor do aluguel mensal da quadra, mensalidade e valor avulso padrão por jogo.
3. **Mensalistas:** o admin marca quais cartas são mensalistas.
4. **Jogo cobrado ou não:** ao criar/editar um jogo, o admin escolhe se ele é cobrado
   e qual o valor avulso (preenchido com o padrão da seção, editável).
5. **Lista de pagamento (segunda lista de presença):** em jogo cobrado, cada
   confirmado precisa estar com pagamento validado para entrar no sorteio.
6. **Validação em duas etapas:** o jogador paga pelo Pix e toca em "Pedir validação";
   o admin aceita (ficou Pago) ou recusa (volta a Pendente, com motivo opcional).
7. **Mensalidade:** o admin gera as cobranças do mês para os mensalistas com um toque.
   Mensalidade do mês paga = liberado em todos os jogos cobrados daquele mês.
8. **Liberação manual:** o admin pode marcar como pago direto (recebeu em dinheiro) ou
   liberar alguém para o sorteio sem pagamento ("paga depois"), com registro de quem fez.
9. **Resumo do admin:** no mês, total validado × aluguel (sobra/falta), e a fila de
   validações pendentes.

## Não-objetivos

- Integração com gateway (Mercado Pago, Asaas etc.) ou confirmação automática do Pix.
- Cobranças extras com itens (churrasco, uniforme). Fora do escopo.
- Reembolso, multas, juros, parcelamento.
- Notificações push/e-mail.

## Anti-objetivos (seria fracasso mesmo funcionando)

- A trava "pago para sortear" existir só na UI — precisa ser garantida no banco.
- Jogador conseguir se marcar como pago ou alterar valores.
- Deixar o fluxo do jogo mais lento para quem não cobra: jogo não cobrado funciona
  exatamente como hoje.
- Expor a chave Pix ou pagamentos de uma seção para quem não é membro.

## Restrições (do projeto)

- Supabase Auth + RLS; validações sensíveis no banco (`AGENTS.md`).
- Novas migrations em `supabase/migrations` com timestamp após
  `20261107040000_google_maps_country_domains.sql`.
- Regras de overall/skills continuam em `src/lib/players.ts`; o sorteio continua em
  `src/lib/team-balancer.ts` (só muda a lista de entrada).
- UI em pt-BR, mobile-first, visual preto/amarelo/cinza/branco, componentes de
  `src/components/ui` (o lint proíbe `<button>` cru).
- Testes SQL em `supabase/tests` rodam na CI; testes de unidade com Vitest.

## Abordagens consideradas

- **A) Tabela única `payments` (escolhida).** Cobrança de jogo e mensalidade na mesma
  tabela, com um status único. Uma fila só para o admin, histórico preservado mesmo
  se o jogador desconfirmar, trava do sorteio centralizada numa função.
- **B) Status de pagamento como coluna em `event_attendance` + tabela de
  mensalidades.** Menos código no jogo, mas dois modelos, duas filas e o histórico se
  perde ao desconfirmar.
- **C) Sistema genérico de cobranças com itens.** Mais do que foi pedido e deixa o
  fluxo mais lento.

O usuário escolheu **A**.

## Decisões do usuário

- Modelo **misto**: mensalistas pagam fixo mensal, avulsos pagam por jogo.
- O **admin** gere tudo: valores, mensalistas e se cada jogo é cobrado.
- Valor do jogo é configurado pelo admin (padrão da seção, ajustável por jogo).
- Pagamento é uma **segunda lista de presença**: sem pagamento validado, não é sorteado.
- Validação em **duas etapas**: jogador pede, admin aceita ou recusa.
- Primeiro acesso começa pela **configuração da carta**.
- **Reivindicar carta existente:** se o admin já criou uma carta sem dono para a
  pessoa, ela pode escolher "Essa carta sou eu" no primeiro acesso, e o admin aprova
  o vínculo. A carta (overall, foto, presenças, pagamentos) passa a ser dela.

## Desenho

### Banco (uma migration nova)

**`sections`** ganha:
`pix_key text`, `pix_receiver_name text`, `pix_city text`,
`court_rent_cents integer`, `monthly_fee_cents integer`,
`default_game_fee_cents integer` (todos nulos/≥ 0). Valores em centavos.
Atualização só via RPC `update_section_finance(...)` restrita ao admin.
Validação da chave Pix no banco: formato de CPF/CNPJ (só dígitos), e-mail, telefone
`+55…` ou chave aleatória (UUID).

**`section_players`** ganha `is_monthly boolean not null default false`
(alterado só pelo admin, via RPC `set_player_monthly`).

**`events`** ganha `is_charged boolean not null default false` e
`game_fee_cents integer` (obrigatório e > 0 quando `is_charged`).
`create_section_event` / `update_section_event` aceitam os dois novos parâmetros.

**`payments`** (nova):

| coluna | tipo |
|---|---|
| id | uuid pk |
| section_id | uuid → sections |
| player_id | uuid → section_players (cascade) |
| kind | `'game'` \| `'monthly'` |
| event_id | uuid → events, obrigatório se `game` |
| reference_month | date (1º dia do mês), obrigatório se `monthly` |
| amount_cents | integer > 0 (cópia do valor na criação) |
| status | `'PENDING'` \| `'REQUESTED'` \| `'PAID'` \| `'WAIVED'` |
| requested_at, reviewed_at | timestamptz |
| reviewed_by | uuid → auth.users |
| rejection_reason | text (≤ 140) |
| created_at | timestamptz |

Únicos: `(event_id, player_id)` para `game`; `(section_id, player_id, reference_month)`
para `monthly`.

`WAIVED` = admin liberou sem pagamento. Recusa volta para `PENDING` com
`rejection_reason` preenchido.

**Escrita só por RPC (security definer):**

- `request_payment_validation(payment_id)` — dono da carta; `PENDING → REQUESTED`.
- `review_payment(payment_id, approve boolean, reason text)` — admin;
  `REQUESTED → PAID` ou `→ PENDING`.
- `admin_set_payment_status(payment_id, status)` — admin; marcar pago direto,
  liberar (`WAIVED`) ou reabrir (`PENDING`).
- `generate_monthly_payments(section_id, month)` — admin; cria uma cobrança por
  mensalista que ainda não tem a do mês; idempotente.
- `set_player_monthly(player_id, boolean)` — admin.

**Criação automática das cobranças de jogo:** trigger em `event_attendance` — ao
virar `CONFIRMED` em jogo cobrado, cria `payments(kind='game')` em `PENDING` se o
jogador **não** for mensalista com mensalidade do mês do jogo em `PAID`/`WAIVED`.
Ao desconfirmar, uma cobrança ainda `PENDING` é apagada; `REQUESTED`/`PAID` são
mantidas (histórico). Ao ligar a cobrança num jogo já existente, as cobranças dos
confirmados são criadas; ao mudar o valor, só as `PENDING` são atualizadas.

**RLS de `payments`:** membros da seção podem **ler** (a lista de quem pagou é
pública na seção, para transparência); `insert/update/delete` diretos negados —
só RPC.

**Quem pode ser sorteado:** função `get_event_draw_eligible(event_id)` (e a view
`event_draw_eligible` atualizada) devolve os confirmados e, se o jogo é cobrado,
apenas os que têm cobrança de jogo `PAID`/`WAIVED` **ou** são mensalistas com a
mensalidade do mês do jogo `PAID`/`WAIVED`.

**Reivindicação de carta:** tabela `card_claims` (`id`, `section_id`, `player_id` →
section_players sem dono, `user_id`, `status` `'PENDING' | 'APPROVED' | 'REJECTED'`,
`created_at`, `reviewed_by`, `reviewed_at`). Único: um pedido `PENDING` por usuário
por seção e um por carta. RPCs: `claim_section_card(player_id)` (membro sem carta
própria; carta sem dono), `review_card_claim(claim_id, approve)` (admin; ao aprovar,
define `section_players.user_id` — liberando essa troca no `section_players_guard`
só dentro da RPC — e rejeita outros pedidos pendentes para a mesma carta),
`cancel_card_claim(claim_id)` (o próprio). RLS: o usuário lê os próprios pedidos;
o admin lê os da seção.

### Frontend

- **`src/lib/payments.ts`** — regras puras (status, rótulos, elegibilidade para o
  sorteio espelhando o banco, formatação de valores em R$, montagem do payload Pix
  BR Code/EMV com CRC16) + testes Vitest.
- **`src/lib/payment-queries.ts`** — chamadas Supabase/RPC.
- **Carta no primeiro acesso** (`src/routes/index.tsx`): com seção carregada e sem
  carta própria (`section_players.user_id = auth.uid()`), renderiza uma tela
  `OnboardingCarta` com o `PlayerForm` existente, em tela cheia, sem abas. Ao salvar,
  segue para Jogos. A tela tem duas opções: **"Criar minha carta"** e, se existirem
  cartas sem dono na seção, **"Já tem uma carta sua aqui? Escolha"**. Ao escolher,
  a tela mostra "Aguardando o admin aprovar" (com opção de cancelar e criar uma
  nova). Enquanto espera, o membro pode navegar no app normalmente. Admin vê os
  pedidos na aba Seção (Aprovar / Recusar).
- **Aba Seção:** card "Financeiro" (admin) com Pix e valores; para membros, só
  visualização da chave Pix.
- **Elenco:** admin pode marcar/desmarcar "Mensalista" na carta (selo visível a todos).
- **Formulário de jogo:** interruptor "Cobrar este jogo" + valor (padrão da seção).
- **Jogo (detalhe):** nova visão "Pagamento" ao lado de Presença/Times, com as três
  listas (Pago / Aguardando admin / Falta pagar). Para o jogador: valor, QR Code e
  botão copiar Pix copia-e-cola, botão "Pedir validação". Para o admin: Aceitar /
  Recusar (motivo opcional), Marcar pago, Liberar.
- **Sorteio (`TeamsStep`):** recebe só os elegíveis; mostra aviso "Falta pagar (N)"
  com os nomes quando o jogo é cobrado.
- **Nova aba "Pagamentos":** jogador vê as próprias cobranças; admin vê fila de
  validação, botão "Gerar mensalidades de <mês>", mensalistas do mês e resumo
  arrecadado × aluguel.
- QR Code gerado no navegador com a biblioteca `qrcode` (sem serviço externo).

### Testes

- SQL (`supabase/tests/payments.sql`): jogador não consegue se marcar pago; só admin
  revisa; trigger cria/remove cobranças; mensalista pago é elegível; jogo não cobrado
  não trava; não-membro não lê pagamentos nem a chave Pix.
- Vitest: payload Pix (CRC conhecido), elegibilidade, formatação de valores.
- Smoke mobile existente continua passando.

## Decisões tomadas por mim (Claude) após a revisão — o usuário pode corrigir

1. **Trava do sorteio:** o sorteio continua rodando no navegador. A lista de entrada
   do `TeamsStep` passa a vir da função do banco `get_event_draw_eligible`, e não mais
   do filtro de confirmados no cliente. Sorteios não são salvos no servidor (fora do
   escopo). A garantia no banco é: só o admin muda status de pagamento, e a lista de
   elegíveis é calculada no banco.
2. **Mensalistas nunca recebem cobrança de jogo.** Em jogo cobrado, o mensalista só é
   elegível se a mensalidade do mês do jogo estiver `PAID`/`WAIVED`. Se não estiver,
   aparece em "Falta pagar (mensalidade)". O admin pode usar "Liberar" na mensalidade.
   Sem cobrança dupla e sem cascata entre cobranças.
3. **Cartas sem conta (`user_id` nulo):** recebem cobrança normalmente. Como não podem
   pedir validação, o admin usa "Marcar pago" ou "Liberar".
4. **Lista de espera:** só gera cobrança quem está confirmado e fora da lista de
   espera (`waitlist_position` nulo). Ao sair da espera, a cobrança é criada.
5. **Resumo do mês:** cobranças de jogo contam pelo mês do jogo e mensalidades pelo
   `reference_month`. Só `PAID` conta como arrecadado; `WAIVED` aparece separado
   como "liberados".
6. **Cobrança desligada ou jogo cancelado:** cobranças `PENDING`/`REQUESTED` são
   apagadas; `PAID`/`WAIVED` ficam como histórico. A devolução é resolvida fora do app.
7. **Carta obrigatória** vale também para quem já é membro e ainda não tem carta,
   inclusive o admin.

## Deixado para quem constrói

- Layout fino das telas novas, dentro do padrão visual existente.
- Nomes exatos de componentes e divisão de arquivos.
- Mensagens de erro em pt-BR no estilo das existentes.
