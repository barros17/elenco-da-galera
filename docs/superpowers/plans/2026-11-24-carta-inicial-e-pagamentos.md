# Carta inicial e pagamentos via Pix — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Jogador novo começa pela carta (criar ou reivindicar); admin configura Pix,
aluguel, mensalidade e cobrança por jogo; pagamento validado em duas etapas libera o
jogador para o sorteio.

**Architecture:** Três migrations novas (financeiro da seção, pagamentos, reivindicação
de carta) com toda escrita sensível em RPCs `security definer` e RLS. Regras puras em
`src/lib/payments.ts` (com testes), chamadas Supabase em `src/lib/payment-queries.ts`,
e UI nova em componentes próprios plugados em `src/routes/index.tsx`.

**Tech Stack:** TanStack Start, React 19, TanStack Query, Tailwind 4/shadcn, Supabase
(Postgres/RLS), Vitest, `qrcode` (npm) para o QR Code.

**Spec:** `docs/superpowers/specs/2026-11-24-carta-inicial-e-pagamentos-design.md`

## Global Constraints

- UI 100% pt-BR, mobile-first, visual preto/amarelo/cinza/branco; botões só via `@/components/ui/button` / `icon-button` (o lint `scripts/check-raw-buttons.mjs` reprova `<button>` cru).
- Migrations em `supabase/migrations` com timestamp > `20261107040000`; usar `20261124010000`, `20261124020000`, `20261124030000`.
- Toda escrita em `payments`, `card_claims`, colunas financeiras de `sections`, `section_players.is_monthly` e `events.is_charged/game_fee_cents` só por RPC; `revoke insert, update, delete` para `authenticated`.
- RPCs: `security definer`, `set search_path = public, pg_temp`, `revoke all ... from public, anon`, `grant execute ... to authenticated`, mensagens de erro em pt-BR.
- Valores monetários sempre em centavos (`integer`), exibidos como `R$ 12,50`.
- `src/lib/team-balancer.ts` não muda; só a lista de entrada do sorteio.
- Overall continua calculado só em `src/lib/players.ts`.
- Atualizar `src/integrations/supabase/types.ts` à mão para as novas tabelas/RPCs (mesmo formato do arquivo).
- Gate de cada tarefa: `bun run lint && bun run typecheck && bun run test` verdes; tarefas SQL também rodam o teste SQL contra um Postgres local (ver Task 1, Step 0).

## Review Focus

1. Valor digitado com vírgula ("12,50", "12", "1.234,56") vira centavos certos; valor vazio/0 em jogo cobrado é recusado — teste em Task 4 (`parseBRLToCents`) e Task 1 (check `game_fee_cents > 0`).
2. Nome/cidade com acento ou longos no Pix geram payload válido (sem acento, maiúsculo, cortado em 25/15) — teste em Task 4.
3. Jogador confirma, pede validação e desconfirma: a cobrança `REQUESTED` continua na fila do admin e ele não volta ao sorteio sem reconfirmar — teste em Task 2.
4. Admin muda o valor do jogo depois que alguns já pagaram: só `PENDING` muda de valor — teste em Task 2.
5. Admin desmarca "mensalista" de alguém já confirmado em jogo cobrado: a pessoa passa a precisar de cobrança de jogo (criada na hora) — teste em Task 2.

---

### Task 1: Migration de financeiro da seção, mensalista e jogo cobrado

**Files:**
- Create: `supabase/migrations/20261124010000_section_finance.sql`
- Create: `supabase/tests/section_finance.sql`

**Interfaces:**
- Produces (SQL):
  - `sections` + `pix_key text`, `pix_receiver_name text`, `pix_city text`, `court_rent_cents int check (>=0)`, `monthly_fee_cents int check (>=0)`, `default_game_fee_cents int check (>=0)`.
  - `section_players.is_monthly boolean not null default false`.
  - `events.is_charged boolean not null default false`, `events.game_fee_cents int`, check `(not is_charged) or game_fee_cents > 0`.
  - `update_section_finance(p_section_id uuid, p_pix_key text, p_pix_receiver_name text, p_pix_city text, p_court_rent_cents int, p_monthly_fee_cents int, p_default_game_fee_cents int) returns void` — só admin.
  - `get_section_finance(p_section_id uuid) returns table(pix_key, pix_receiver_name, pix_city, court_rent_cents, monthly_fee_cents, default_game_fee_cents)` — só membro.
  - `set_player_monthly(p_player_id uuid, p_is_monthly boolean) returns void` — só admin da seção da carta.
  - `create_section_event` / `update_section_event` recriadas com dois parâmetros finais `p_is_charged boolean default false, p_game_fee_cents integer default null` (drop da assinatura antiga + grant novo).
- Chave Pix válida (função `is_valid_pix_key(text) returns boolean`, immutable): 11 dígitos (CPF), 14 dígitos (CNPJ), e-mail `^[^@\s]+@[^@\s]+\.[^@\s]+$` (≤77), telefone `^\+55\d{10,11}$`, ou UUID. Nome 1–25 chars, cidade 1–15 chars.
- As colunas ficam em `sections`, já legível só por membros; a UI lê via `get_section_finance`.

- [ ] **Step 0: Subir Postgres local para testes SQL**

Run: `apt-get install -y postgresql` (se ausente), iniciar cluster, aplicar `supabase/tests/_stub_supabase.sql` e todas as migrations existentes em ordem, como em `.github/workflows/ci.yml`. Se o stub exigir objetos do Supabase que o Postgres puro não tem (roles `authenticated`/`anon`, schema `auth`), criá-los num arquivo do scratchpad, **não** no repositório. Expected: migrations atuais aplicam sem erro.

- [ ] **Step 1: Escrever `supabase/tests/section_finance.sql`** no estilo de `event_attendance_integrity.sql` (bloco `do $$`, `set_config('request.jwt.claim.sub', ...)`, `begin; ... rollback;`). Casos:
  - membro comum chamando `update_section_finance` → exceção;
  - admin com chave `'123'` → exceção; com `'+5511999998888'` → ok e `get_section_finance` devolve os valores;
  - não-membro chamando `get_section_finance` → exceção;
  - `set_player_monthly` por membro → exceção; por admin → `is_monthly = true`;
  - `create_section_event(..., true, null)` → exceção; `(..., true, 1500)` → `is_charged` e `game_fee_cents = 1500`.
- [ ] **Step 2: Rodar o teste** — Expected: FAIL (função não existe).
- [ ] **Step 3: Escrever a migration** com o que está em Interfaces. Copiar os corpos atuais de `create_section_event`/`update_section_event` de `20261107030000_event_locations.sql` e só acrescentar os dois parâmetros.
- [ ] **Step 4: Rodar todos os testes SQL** — Expected: todos passam.
- [ ] **Step 5: Commit** `feat(db): financeiro da secao, mensalista e jogo cobrado`.

### Task 2: Migration de pagamentos, trigger e elegibilidade para sorteio

**Files:**
- Create: `supabase/migrations/20261124020000_payments.sql`
- Create: `supabase/tests/payments.sql`

**Interfaces:**
- Consumes: colunas da Task 1.
- Produces (SQL):
  - Tabela `payments` exatamente como no spec (status `PENDING|REQUESTED|PAID|WAIVED`, `kind game|monthly`, checks de `event_id`/`reference_month` por `kind`, `reference_month` = 1º dia do mês). Índices únicos parciais: `(event_id, player_id) where kind='game'`; `(player_id, reference_month) where kind='monthly'`.
  - RLS: `select` para `is_section_member(section_id)`; nada mais.
  - `request_payment_validation(p_payment_id uuid) returns void` — dono da carta (`section_players.user_id = auth.uid()`); só `PENDING → REQUESTED`; limpa `rejection_reason`.
  - `review_payment(p_payment_id uuid, p_approve boolean, p_reason text default null) returns void` — admin; só de `REQUESTED`; aprovar → `PAID`; recusar → `PENDING` + `rejection_reason` (≤140).
  - `admin_set_payment_status(p_payment_id uuid, p_status text) returns void` — admin; destinos `PAID|WAIVED|PENDING`.
  - `generate_monthly_payments(p_section_id uuid, p_month date) returns integer` — admin; exige `monthly_fee_cents > 0`; insere para cada `is_monthly` sem cobrança no mês; retorna quantas criou.
  - `sync_event_game_payments(p_event_id uuid) returns void` (interna, sem grant) — regra única de reconciliação usada pelos triggers:
    - jogo não cobrado ou `canceled` → apaga `PENDING`/`REQUESTED` do jogo;
    - senão, para cada attendance `CONFIRMED` com `waitlist_position is null` cujo jogador **não** é mensalista → garante cobrança `game` (insere `PENDING` com `game_fee_cents` se não existir);
    - apaga cobranças `PENDING` de quem não está mais confirmado-fora-da-espera ou virou mensalista;
    - atualiza `amount_cents` das `PENDING` para o `game_fee_cents` atual.
  - Triggers `after insert or update or delete` em `event_attendance` e `after update of is_charged, game_fee_cents, status` em `events` chamam o sync do evento; `after update of is_monthly` em `section_players` chama o sync dos jogos `scheduled` futuros da seção.
  - `get_event_draw_eligible(p_event_id uuid) returns setof uuid` (player_ids) — só membro; confirmados fora da espera; se `is_charged`, filtra: não-mensalista com cobrança do jogo `PAID|WAIVED`, ou mensalista com mensalidade de `date_trunc('month', starts_at)` `PAID|WAIVED`. Recriar a view `event_draw_eligible` com a mesma regra (`security_invoker`).
  - `get_month_summary(p_section_id uuid, p_month date) returns table(paid_cents bigint, waived_count int, pending_count int, requested_count int, court_rent_cents int)` — admin; jogos pelo mês do `starts_at`, mensalidades pelo `reference_month`; só `PAID` soma.

- [ ] **Step 1: Escrever `supabase/tests/payments.sql`** cobrindo:
  - confirmar avulso em jogo cobrado cria `PENDING` com o valor do jogo; em jogo não cobrado, nada;
  - confirmado na lista de espera não gera cobrança; ao sair da espera, gera;
  - jogador tenta `update payments set status='PAID'` direto (com `set local role authenticated`) → erro de permissão;
  - jogador de outra carta chama `request_payment_validation` → exceção; dono → `REQUESTED`;
  - membro chama `review_payment` → exceção; admin recusa com motivo → `PENDING` + motivo; pede de novo e admin aprova → `PAID`;
  - `get_event_draw_eligible` só inclui o `PAID`; com jogo não cobrado inclui todos os confirmados;
  - mensalista: sem cobrança de jogo; fora dos elegíveis até `generate_monthly_payments` + `admin_set_payment_status(...,'PAID')`; `generate_monthly_payments` chamado duas vezes retorna 0 na segunda;
  - **Review Focus 3:** `REQUESTED` e depois desconfirma → cobrança continua `REQUESTED`, jogador fora dos elegíveis;
  - **Review Focus 4:** admin muda valor 1500→2000 com uma `PAID` e uma `PENDING` → só a `PENDING` vira 2000;
  - **Review Focus 5:** confirmado mensalista vira não-mensalista → cobrança `game` `PENDING` criada;
  - desligar cobrança apaga `PENDING`/`REQUESTED` e mantém `PAID`;
  - `get_month_summary` soma só `PAID`.
- [ ] **Step 2: Rodar** — Expected: FAIL.
- [ ] **Step 3: Escrever a migration.**
- [ ] **Step 4: Rodar todos os testes SQL** — Expected: PASS.
- [ ] **Step 5: Commit** `feat(db): pagamentos com validacao em duas etapas e trava do sorteio`.

### Task 3: Migration de reivindicação de carta

**Files:**
- Create: `supabase/migrations/20261124030000_card_claims.sql`
- Create: `supabase/tests/card_claims.sql`

**Interfaces:**
- Produces (SQL):
  - Tabela `card_claims` como no spec. Únicos parciais: `(section_id, user_id) where status='PENDING'`; `(player_id) where status='PENDING'`.
  - RLS select: `user_id = auth.uid()` ou `is_section_admin(section_id)`.
  - `claim_section_card(p_player_id uuid) returns uuid` — membro da seção da carta, sem carta própria na seção, carta com `user_id is null`.
  - `cancel_card_claim(p_claim_id uuid) returns void` — dono do pedido, só `PENDING`.
  - `review_card_claim(p_claim_id uuid, p_approve boolean) returns void` — admin. Aprovar: falha se o usuário já tem carta na seção; faz `set_config('app.card_claim', 'on', true)` e atualiza `section_players.user_id`; marca `APPROVED`; rejeita outros `PENDING` da mesma carta. Recusar: `REJECTED`.
  - `section_players_guard` recriado: permite trocar `user_id` de `null` para não-nulo **somente** quando `current_setting('app.card_claim', true) = 'on'`.
  - `list_unclaimed_section_cards(p_section_id uuid) returns table(id, name, position, overall, photo_url)` — membro.

- [ ] **Step 1: Escrever o teste:** reivindicar carta com dono → exceção; quem já tem carta → exceção; `update section_players set user_id` direto → exceção do guard; admin aprova → carta passa a ter `user_id`, pagamentos e presenças da carta seguem ligados; segundo pedido para a mesma carta fica `REJECTED`.
- [ ] **Step 2: Rodar** — Expected: FAIL.
- [ ] **Step 3: Escrever a migration.**
- [ ] **Step 4: Rodar todos os testes SQL** — Expected: PASS.
- [ ] **Step 5: Commit** `feat(db): reivindicacao de carta aprovada pelo admin`.

### Task 4: Regras puras de pagamento e payload Pix

**Files:**
- Create: `src/lib/payments.ts`, `src/lib/payments.test.ts`

**Interfaces:**
- Produces:
  - `type PaymentStatus = "PENDING" | "REQUESTED" | "PAID" | "WAIVED"`; `type PaymentKind = "game" | "monthly"`.
  - `type Payment = { id: string; section_id: string; player_id: string; kind: PaymentKind; event_id: string | null; reference_month: string | null; amount_cents: number; status: PaymentStatus; requested_at: string | null; reviewed_at: string | null; reviewed_by: string | null; rejection_reason: string | null; created_at: string }`.
  - `PAYMENT_STATUS_LABELS: Record<PaymentStatus,string>` = `{ PENDING: "Falta pagar", REQUESTED: "Aguardando admin", PAID: "Pago", WAIVED: "Liberado" }`.
  - `formatCents(cents: number): string` → `"R$ 12,50"` (via `Intl.NumberFormat("pt-BR", {style:"currency",currency:"BRL"})`, normalizando o espaço não separável para espaço comum).
  - `parseBRLToCents(input: string): number | null`.
  - `isSettled(status: PaymentStatus): boolean` (PAID|WAIVED).
  - `groupGamePaymentList(confirmedPlayerIds: string[], eligibleIds: Set<string>, payments: Payment[]): { paid: string[]; requested: string[]; missing: string[] }`.
  - `monthStart(date: Date | string): string` → `"2026-12-01"` (data local).
  - `isValidPixKey(key: string): boolean` (mesmas regras da Task 1).
  - `buildPixPayload(input: { key: string; name: string; city: string; amountCents?: number; txid?: string }): string`.
- Algoritmo do payload (BR Code estático, EMV): campos `ID + LEN(2 dígitos) + valor`, na ordem `00`="01", `26`=(`00`="br.gov.bcb.pix", `01`=chave), `52`="0000", `53`="986", `54`=valor com ponto e 2 casas (omitir se não houver), `58`="BR", `59`=nome sem acento, maiúsculo, ≤25, `60`=cidade idem ≤15, `62`=(`05`=txid ou "***"), e por fim `6304` + CRC16-CCITT-FALSE (poly 0x1021, init 0xFFFF) em 4 hex maiúsculos, calculado sobre todo o texto incluindo `"6304"`.

- [ ] **Step 1: Escrever testes:**
  - `formatCents(1250)` → `"R$ 12,50"`; `formatCents(0)` → `"R$ 0,00"`.
  - `parseBRLToCents("12,50")` → 1250; `("12")` → 1200; `("1.234,56")` → 123456; `("R$ 15")` → 1500; `("")`/`("abc")`/`("-5")` → `null`.
  - `isValidPixKey`: `"12345678901"`, `"12345678000199"`, `"a@b.co"`, `"+5511999998888"`, UUID → true; `"123"`, `"11999998888"` → false.
  - `buildPixPayload({key:"+5511999998888", name:"João da Silva", city:"São Paulo", amountCents:1500})` começa com `"000201"`, contém `"0014br.gov.bcb.pix0114+5511999998888"`, contém `"540515.00"`, contém `"5913JOAO DA SILVA"`, `"6009SAO PAULO"`, termina com `/6304[0-9A-F]{4}$/`, e o CRC confere recalculando com a função de CRC exportada para teste `crc16(payload.slice(0,-4)) === payload.slice(-4)`.
  - Nome com 40 caracteres é cortado em 25 (`"59" + "25"`).
  - `groupGamePaymentList` separa corretamente um elegível, um `REQUESTED` e um sem cobrança (este vai para `missing`).
  - `monthStart("2026-12-20T23:00:00-03:00")` → `"2026-12-01"`.
- [ ] **Step 2: `bun run test src/lib/payments.test.ts`** — Expected: FAIL.
- [ ] **Step 3: Implementar** (exportar `crc16(text: string): string` também).
- [ ] **Step 4: Rodar** — Expected: PASS.
- [ ] **Step 5: Commit** `feat: regras de pagamento e payload Pix`.

### Task 5: Camada de consultas e tipos do Supabase

**Files:**
- Create: `src/lib/payment-queries.ts`, `src/lib/card-claim-queries.ts`
- Modify: `src/integrations/supabase/types.ts`, `src/lib/sections.ts`, `src/lib/events.ts`, `src/lib/event-queries.ts`, `src/lib/players.ts` (`Player.is_monthly: boolean`), `src/lib/player-queries.ts` (selecionar `is_monthly`)

**Interfaces:**
- Consumes: RPCs das Tasks 1–3; tipos da Task 4.
- Produces:
  - `sections.ts`: `type SectionFinance = { pix_key: string|null; pix_receiver_name: string|null; pix_city: string|null; court_rent_cents: number|null; monthly_fee_cents: number|null; default_game_fee_cents: number|null }`; `getSectionFinance(sectionId): Promise<SectionFinance>`; `updateSectionFinance(sectionId, finance: SectionFinance): Promise<void>`.
  - `events.ts`: `FootballEvent` + `is_charged: boolean; game_fee_cents: number | null`; `NewFootballEvent` + `is_charged?: boolean; game_fee_cents?: number | null`. `event-queries.ts` envia `p_is_charged`/`p_game_fee_cents` e seleciona as colunas.
  - `payment-queries.ts`: `listSectionPayments(sectionId): Promise<Payment[]>`, `listEventPayments(eventId): Promise<Payment[]>`, `getEventDrawEligible(eventId): Promise<string[]>`, `requestPaymentValidation(id)`, `reviewPayment(id, approve, reason?)`, `adminSetPaymentStatus(id, status: "PAID"|"WAIVED"|"PENDING")`, `generateMonthlyPayments(sectionId, month: string): Promise<number>`, `getMonthSummary(sectionId, month): Promise<MonthSummary>`, `setPlayerMonthly(playerId, isMonthly)`.
  - `card-claim-queries.ts`: `type CardClaim = { id; section_id; player_id; user_id; status: "PENDING"|"APPROVED"|"REJECTED"; created_at }`; `listUnclaimedCards(sectionId)`, `listMyCardClaims(sectionId)`, `listSectionCardClaims(sectionId)`, `claimCard(playerId)`, `cancelCardClaim(id)`, `reviewCardClaim(id, approve)`.
  - Query keys: `["payments", sectionId]`, `["event-payments", eventId]`, `["draw-eligible", eventId]`, `["section-finance", sectionId]`, `["card-claims", sectionId]`, `["month-summary", sectionId, month]`.

- [ ] **Step 1: Atualizar `types.ts`** com tabelas `payments`, `card_claims`, colunas novas e assinaturas das RPCs.
- [ ] **Step 2: Implementar os módulos.** Seguir o padrão de `sections.ts` (lança `error`, sem try/catch).
- [ ] **Step 3: `bun run typecheck && bun run test`** — Expected: PASS (testes existentes de eventos podem precisar dos dois campos novos nos fixtures).
- [ ] **Step 4: Commit** `feat: consultas de pagamentos, financeiro e reivindicacao`.

### Task 6: Carta no primeiro acesso

**Files:**
- Create: `src/components/OnboardingCarta.tsx`
- Modify: `src/routes/index.tsx`

**Interfaces:**
- Consumes: `PlayerForm` existente, `listUnclaimedCards`, `listMyCardClaims`, `claimCard`, `cancelCardClaim`, `createPlayer`.
- Produces: `OnboardingCarta({ sectionId, userId, onCreated: () => void })`.
- Regra de exibição em `index.tsx`: seção carregada, jogadores carregados, nenhuma carta com `user_id === session.user.id`, e nenhum `card_claim` `PENDING` do usuário → renderiza `OnboardingCarta` em tela cheia no lugar das abas (header continua com "Sair"). Com pedido `PENDING` → app normal + banner "Aguardando o admin aprovar sua carta" com "Cancelar pedido".
- Tela: título "Configure sua carta"; se houver cartas sem dono, bloco "Já tem uma carta sua aqui?" com a lista (mini `PlayerCard`) e botão "Essa sou eu"; abaixo, `PlayerForm` com "Criar minha carta".
- Extrair a decisão para função pura `needsCardOnboarding(players: Player[], userId: string, claims: CardClaim[]): "create" | "waiting" | "none"` em `src/lib/card-claims.ts`, com teste em `src/lib/card-claims.test.ts` (sem carta e sem pedido → "create"; pedido pendente → "waiting"; com carta → "none").

- [ ] **Step 1: Teste de `needsCardOnboarding`** — rodar, FAIL.
- [ ] **Step 2: Implementar a função** — PASS.
- [ ] **Step 3: Implementar `OnboardingCarta` e plugar em `index.tsx`.**
- [ ] **Step 4: `bun run lint && bun run typecheck && bun run test`** — PASS.
- [ ] **Step 5: Commit** `feat: carta obrigatoria no primeiro acesso`.

### Task 7: Financeiro e pedidos de carta na aba Seção; mensalista no Elenco

**Files:**
- Create: `src/components/FinanceiroSecao.tsx`, `src/components/PedidosCarta.tsx`
- Modify: `src/components/AbaSecao.tsx`, `src/components/AbaElenco.tsx`, `src/components/PlayerCard.tsx` (selo "Mensalista")

**Interfaces:**
- Consumes: `getSectionFinance`, `updateSectionFinance`, `isValidPixKey`, `parseBRLToCents`, `formatCents`, `listSectionCardClaims`, `reviewCardClaim`, `setPlayerMonthly`.
- `FinanceiroSecao({ sectionId, isAdmin })`: admin edita chave Pix, nome do recebedor, cidade, aluguel mensal, mensalidade, valor avulso padrão (validação no cliente com as funções da Task 4; o banco valida de novo). Membro vê só chave Pix com botão "Copiar".
- `PedidosCarta({ sectionId })` (só admin): lista pedidos `PENDING` com nome do membro e carta; "Aprovar"/"Recusar".
- Elenco: para admin, ação "Mensalista" (switch) na carta; selo visível a todos.

- [ ] **Step 1: Implementar componentes e plugar.**
- [ ] **Step 2: Gate** `bun run lint && bun run typecheck && bun run test` — PASS.
- [ ] **Step 3: Commit** `feat: financeiro da secao, mensalistas e pedidos de carta`.

### Task 8: Jogo cobrado no formulário, visão Pagamento e sorteio só com elegíveis

**Files:**
- Create: `src/components/PagamentoJogo.tsx`, `src/components/PixPagamento.tsx`
- Modify: `src/components/AbaJogos.tsx` (form de jogo + nova visão), `src/routes/index.tsx` (`AppSearch.visao` aceita `"pagamento"`; `confirmedPlayers` do sorteio passa a ser filtrado por `getEventDrawEligible` quando `event.is_charged`), `src/components/TeamsStep.tsx` (aviso "Falta pagar (N): nomes"), `package.json` (`qrcode` + `@types/qrcode`)

**Interfaces:**
- Consumes: Task 4 e 5.
- `PixPagamento({ finance: SectionFinance, amountCents: number, txid?: string })`: mostra valor, QR Code (`QRCode.toDataURL(buildPixPayload(...))`), botão "Copiar Pix copia e cola", chave Pix. Sem Pix configurado: "O admin ainda não cadastrou a chave Pix."
- `PagamentoJogo({ event, players, attendance, payments, eligibleIds, isAdmin, myPlayerId })`: três listas com `groupGamePaymentList`; jogador vê o próprio status, `PixPagamento`, botão "Já paguei, pedir validação" (só em `PENDING`) e motivo de recusa se houver; admin vê "Aceitar"/"Recusar" (motivo opcional em diálogo) nos `REQUESTED` e menu "Marcar pago"/"Liberar"/"Reabrir" em qualquer linha. Mensalista sem mensalidade paga aparece em "Falta pagar" com o rótulo "(mensalidade)".
- Form de jogo (admin): switch "Cobrar este jogo" + campo valor, preenchido com `default_game_fee_cents`; obrigatório e > 0 quando ligado.
- A visão "Pagamento" só aparece quando `event.is_charged`.
- Após mutações, invalidar `["event-payments", id]`, `["draw-eligible", id]`, `["payments", sectionId]`.

- [ ] **Step 1: `bun add qrcode && bun add -d @types/qrcode`.**
- [ ] **Step 2: Implementar componentes e ajustes.**
- [ ] **Step 3: Gate** `bun run lint && bun run typecheck && bun run test && bun run build` — PASS.
- [ ] **Step 4: Commit** `feat: cobranca por jogo, pagamento via Pix e sorteio so com pagos`.

### Task 9: Aba Pagamentos

**Files:**
- Create: `src/components/AbaPagamentos.tsx`
- Modify: `src/routes/index.tsx` (`ABAS` ganha `{ id: "pagamentos", label: "Pagamentos", icon: Wallet }` entre Elenco e Seção; `validateSearch` aceita `aba=pagamentos`), `src/routes/index.test.ts` ou teste existente de `validateSearch` se houver

**Interfaces:**
- Consumes: Task 4 e 5, `PixPagamento`.
- Jogador: "Minhas cobranças" (aberto primeiro, depois histórico), cada uma com valor, jogo/mês, status, `PixPagamento` e "Pedir validação".
- Admin, além disso: seletor de mês (padrão mês atual); resumo `get_month_summary` ("Arrecadado R$ X de R$ Y do aluguel — sobra/falta R$ Z"); fila "Aguardando validação" com Aceitar/Recusar; "Mensalidades de <mês>" com botão "Gerar mensalidades" (toast com quantas foram criadas) e lista de mensalistas com status.

- [ ] **Step 1: Teste:** `validateSearch({ aba: "pagamentos" }).aba === "pagamentos"` — FAIL, implementar, PASS.
- [ ] **Step 2: Implementar a aba.**
- [ ] **Step 3: Gate completo** — PASS.
- [ ] **Step 4: Commit** `feat: aba de pagamentos com fila de validacao e resumo do mes`.

### Task 10: Verificação final e docs

**Files:**
- Modify: `README.md` (lista de recursos: pagamentos via Pix, mensalistas, carta inicial), `AGENTS.md` (regra: "Regras de pagamento e payload Pix ficam em `src/lib/payments.ts`; status de pagamento só muda por RPC.")

- [ ] **Step 1:** `bun run lint && bun run typecheck && bun run test && bun run build` e todos os testes SQL — PASS.
- [ ] **Step 2:** `bun run test:mobile` se o ambiente permitir; senão registrar que não rodou.
- [ ] **Step 3:** Commit `docs: pagamentos e carta inicial` e push.
