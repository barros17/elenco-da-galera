# Redesenho: Início pela carta — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O app abre sempre em "Início" (carta do jogador + jogos resolvíveis no cartão), o detalhe do jogo vira uma lista única de presença + pagamento, o Elenco vira grade e os arquivos grandes são quebrados.

**Architecture:** Regras de estado do cartão/lista em funções puras testadas (`src/lib/game-cards.ts`); UI em componentes pequenos novos (`src/components/inicio/*`, `src/components/jogo/*`); navegação continua por parâmetros de URL com `aba=inicio` como padrão e `aba=jogos` legado mapeado. Sem mudanças no banco.

**Tech Stack:** React 19, TanStack Router/Query, Tailwind 4, shadcn/ui, Vitest, Playwright (smoke).

**Spec:** `docs/superpowers/specs/2026-11-24-redesign-inicio-design.md` (mockup B: https://claude.ai/artifact/Ed6cxiV9f8b8bTrCWHswc9)

## Global Constraints

- Sem mudanças em `supabase/` (banco, RPCs, RLS).
- Overall só em `src/lib/players.ts`; sorteio só em `src/lib/team-balancer.ts`; regras de pagamento em `src/lib/payments.ts`; elegibilidade do sorteio vem de `get_event_draw_eligible`.
- Botões só via `@/components/ui/button` / `icon-button` (lint `scripts/check-raw-buttons.mjs`).
- pt-BR; mobile-first; sem rolagem horizontal de 320 a 1280px.
- Links antigos continuam: `?aba=jogos` → Início; `?aba=jogos&jogo=<id>` → detalhe; `visao=times` → times; `?invite=` e diálogos inalterados.
- Gate de cada tarefa: `bun run lint && bun run typecheck && bun run test`; a última inclui `bun run build`.

## Review Focus

1. Jogo passado (`ends_at` < agora) com cobrança PENDING/REQUESTED sua continua em "Seus jogos" com ação de pagar — teste em Task 1 (`splitHomeEvents`).
2. Mensalista em jogo cobrado vê a mensalidade do mês do jogo (pagar / em dia / não gerada), nunca o valor avulso — teste em Task 1 (`buildGameCardState`).
3. Usuário com pedido de carta pendente não tem botões de presença — teste em Task 1 (`buildGameCardState` com `myPlayer = null`).
4. "Não vou" depois de pagar pede confirmação com aviso do pagamento registrado — teste em Task 1 (`needsDropOutWarning`).
5. Link antigo `?aba=jogos&jogo=<id>&visao=pagamento` abre o detalhe do jogo — teste em Task 2.

---

### Task 1: Regras puras do cartão de jogo e da lista única

**Files:**

- Create: `src/lib/game-cards.ts`, `src/lib/game-cards.test.ts`

**Interfaces:**

- Consumes: `FootballEvent`, `EventAttendance`, `AttendanceStatus` (`src/lib/events.ts`); `Payment`, `monthStart`, `isSettled` (`src/lib/payments.ts`); `Player` (`src/lib/players.ts`).
- Produces:
  ```ts
  export type PaymentChip =
    | { kind: "free" } // jogo não cobrado
    | {
        kind: "pay";
        paymentId: string;
        amountCents: number;
        monthly: boolean;
        rejectionReason: string | null;
      }
    | { kind: "requested"; monthly: boolean }
    | { kind: "paid"; monthly: boolean } // PAID ou WAIVED
    | { kind: "monthly-missing" } // mensalista sem mensalidade gerada
    | { kind: "pending-charge" }; // avulso confirmado ainda sem cobrança criada
  export type GameCardState = {
    canRespond: boolean; // false quando myPlayer é null
    response: AttendanceStatus | null; // null = sem linha de presença
    payment: PaymentChip | null; // null quando não confirmado ou sem carta
    confirmedCount: number;
    capacity: number; // 2 * event.formation.players_per_team
    isPast: boolean; // ends_at < now
    owes: boolean; // payment.kind === "pay" || "requested"
  };
  export function buildGameCardState(input: {
    event: FootballEvent;
    myPlayer: Player | null;
    attendance: EventAttendance[];
    payments: Payment[];
    now: Date;
  }): GameCardState;
  export function splitHomeEvents(
    events: FootballEvent[],
    states: Map<string, GameCardState>,
  ): { upcoming: FootballEvent[]; previous: FootballEvent[]; canceled: FootballEvent[] };
  export type PlayerRowStatus = { attendance: AttendanceStatus; payment: PaymentChip | null };
  export function buildPlayerRows(input: {
    event: FootballEvent;
    players: Player[];
    attendance: EventAttendance[];
    payments: Payment[];
    eligibleIds: Set<string>;
  }): Array<{ player: Player; status: PlayerRowStatus }>;
  export function needsDropOutWarning(state: GameCardState): boolean;
  ```
- Regras: cobrança relevante = mensalidade (`kind="monthly"`, `reference_month === monthStart(event.starts_at)`) para mensalista, senão cobrança `game` do evento. `splitHomeEvents`: `canceled` = status canceled; `previous` = `isPast && !owes`; resto em `upcoming`; `upcoming` em ordem crescente de `starts_at`, `previous` decrescente. `buildPlayerRows`: ordem Vai → Pendente → Não vai, depois nome; em jogo cobrado, quem está em `eligibleIds` sem cobrança própria (ex.: pagou antes de virar mensalista) recebe `{kind:"paid"}`.

- [ ] **Step 1: Testes** em `game-cards.test.ts` com fixtures mínimas (evento futsal `players_per_team: 5`, `now` fixo):
  - jogo grátis, eu confirmado → `payment: {kind:"free"}`, `capacity: 10`, `confirmedCount` correto, `owes:false`;
  - jogo cobrado, avulso confirmado com cobrança PENDING de 1500 e `rejection_reason: "Não caiu"` → `{kind:"pay", amountCents:1500, monthly:false, rejectionReason:"Não caiu"}`, `owes:true`;
  - REQUESTED → `{kind:"requested"}`; PAID e WAIVED → `{kind:"paid"}`;
  - avulso confirmado sem cobrança → `{kind:"pending-charge"}`;
  - **Review Focus 2:** mensalista em jogo cobrado com mensalidade PENDING de 8000 → `{kind:"pay", amountCents:8000, monthly:true}`; com mensalidade PAID → `{kind:"paid", monthly:true}`; sem mensalidade → `{kind:"monthly-missing"}`; nunca usa a cobrança `game`;
  - não confirmado (PENDING/DECLINED) → `payment: null`;
  - **Review Focus 3:** `myPlayer: null` → `canRespond:false`, `response:null`, `payment:null`;
  - **Review Focus 1:** `splitHomeEvents`: jogo passado com `owes` fica em `upcoming`; passado quitado vai para `previous`; cancelado vai para `canceled`; ordenações;
  - **Review Focus 4:** `needsDropOutWarning` true para `requested`/`paid` (não mensalista), false para `pay`, `free` e mensalista `paid`;
  - `buildPlayerRows` ordena e marca elegível sem cobrança como `paid`.
- [ ] **Step 2:** `bunx vitest run src/lib/game-cards.test.ts` — FAIL (módulo inexistente).
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Rodar — PASS. Gate.
- [ ] **Step 5:** Commit `feat: regras do cartao de jogo e da lista unica`.

### Task 2: Navegação com `aba=inicio`

**Files:**

- Modify: `src/routes/index.tsx` (`AppSearch`, `validateSearch`, `translateLegacy`), `src/lib/mobile-state.test.ts`

**Interfaces:**

- Produces: `AppSearch["aba"] = "inicio" | "elenco" | "pagamentos" | "secao"`; padrão `"inicio"`; `"jogos"` → `"inicio"`; `visao` aceita `"presenca" | "pagamento" | "times"` (presenca/pagamento abrem o detalhe; times abre os times). Legado `etapa=3|4` → `aba: "inicio"`.

- [ ] **Step 1: Testes** (em `mobile-state.test.ts`): `validateSearch({}).aba === "inicio"`; `validateSearch({aba:"jogos"}).aba === "inicio"`; **Review Focus 5:** `validateSearch({aba:"jogos", jogo:"<uuid>", visao:"pagamento"})` → `{aba:"inicio", jogo:"<uuid>", visao:"pagamento"}`; atualizar asserções existentes que esperam `"jogos"`.
- [ ] **Step 2:** FAIL. **Step 3:** Implementar (a renderização continua usando `AbaJogos` quando `aba === "inicio"` até a Task 5, para o app não quebrar entre tarefas). **Step 4:** PASS + gate. **Step 5:** Commit `feat: aba inicio como padrao com compatibilidade de links`.

### Task 3: Presença dos jogos listados numa consulta só

**Files:**

- Modify: `src/lib/event-queries.ts`, `src/routes/index.tsx`

**Interfaces:**

- Produces: `listAttendanceForEvents(eventIds: string[]): Promise<EventAttendance[]>` (mesmas colunas/normalização de `listEventAttendance`, `.in("event_id", eventIds)`, devolve `[]` sem consultar quando a lista é vazia). Query key `["section-attendance", sectionId, eventIdsJoined]`, `refetchInterval: 15_000`. `onSetAttendance` invalida também `["section-attendance"]`.

- [ ] **Step 1:** Implementar e ligar em `index.tsx` (ids dos eventos carregados). **Step 2:** Gate. **Step 3:** Commit `feat: presenca de todos os jogos da secao numa consulta`.

### Task 4: Componentes do Início

**Files:**

- Create: `src/components/inicio/CartaFaixa.tsx`, `src/components/inicio/JogoCard.tsx`, `src/components/inicio/PagarSheet.tsx`, `src/components/inicio/AbaInicio.tsx`

**Interfaces:**

- Consumes: Task 1, `PixPagamento`, `requestPaymentValidation`, `PlayerCard size="sm"`, `ResponsiveDialog` (folha inferior no celular).
- `CartaFaixa({ player: Player | null, pendingClaimPlayer: Player | null, onEdit: () => void, onCancelClaim: () => void })` — mini carta + nome + posição (`POSITION_LABELS`) + perna ruim em estrelas + selo "Mensalista"/"Avulso" + "Editar carta". Com `pendingClaimPlayer`: carta com `opacity-60`, texto "Aguardando o admin confirmar" e "Cancelar pedido".
- `JogoCard({ event, state: GameCardState, isAdmin, onOpen, onRespond(status), onPay })`:
  - topo clicável (abre detalhe): título, `Sáb 29/11 · 20h`, valor (`formatCents(game_fee_cents)` ou "grátis"), `X/Y confirmados` + barra;
  - sem `canRespond`: texto "Você poderá responder quando o admin aprovar sua carta";
  - `response !== "CONFIRMED"`: botões **Vou** (dourado) / **Não vou**;
  - confirmado: selos de presença e pagamento; `pay` → botão **Pagar R$ X** (ou "Pagar mensalidade R$ Y"); motivo de recusa em vermelho; `requested` → "Aguardando admin"; `paid` → "Pago"/"Mensalista em dia"; `monthly-missing` → "Mensalidade não gerada"; + **Não vou** discreto; com `needsDropOutWarning` abre confirmação: "Seu pagamento continua registrado; combine a devolução com o admin."
- `PagarSheet({ open, onOpenChange, payment: {id, amountCents, monthly}, finance, onRequested })` — `PixPagamento` + "Já paguei, pedir validação".
- `AbaInicio({ section, players, currentUserId, isAdmin, events, attendance, payments, finance, pendingClaim, pendingValidationCount, pendingCardClaimsCount, onRespond(eventId, status), onOpenEvent(id), onNewEvent(), onEditCard(), onCancelClaim(), onPaymentsChanged, onGoTo(aba) })` — `CartaFaixa`; avisos de admin (só se > 0): "N pagamentos para validar" → `aba=pagamentos`, "N pedidos de carta" → `aba=secao`; "+ Novo jogo" (admin); "Seus jogos" (`upcoming`), "Jogos anteriores" (`Collapsible`, fechado) e "Cancelados" (admin, `Collapsible`); estado vazio "Nenhum jogo marcado" (admin vê o botão de criar).

- [ ] **Step 1:** Implementar. **Step 2:** Gate. **Step 3:** Commit `feat: componentes do inicio com carta e jogos resolviveis`.

### Task 5: Detalhe do jogo com lista única e divisão do AbaJogos

**Files:**

- Create: `src/components/jogo/JogoFormDialog.tsx` (estado e validação do formulário de jogo hoje em `AbaJogos`, incluindo rascunho, local e cobrança), `src/components/jogo/ListaJogadores.tsx`, `src/components/jogo/DetalheJogo.tsx`
- Delete: `src/components/AbaJogos.tsx`, `src/components/PagamentoJogo.tsx` (substituídos)
- Modify: `src/routes/index.tsx`

**Interfaces:**

- `JogoFormDialog({ open, editingEvent: FootballEvent | null, sectionId, gameStyles, finance, attendanceCount, draftKey?, onClose, onSubmit(input: NewFootballEvent | NewFootballEvent & {id}) })` — mesmo comportamento atual (validações, `formatChanged`, localização, "Cobrar este jogo").
- `ListaJogadores({ rows: ReturnType<typeof buildPlayerRows>, charged: boolean, isAdmin, currentUserId, payments, onSetAttendance(playerId, status), onPaymentsChanged })` — filtros Todos · Vão · Falta pagar (último só se `charged`); linha: foto+nome (+"Você"), selo de presença, selo de pagamento; admin: menu para marcar presença e `AcoesPagamentoAdmin` na cobrança.
- `DetalheJogo({ event, ...dados, onBack, onEdit, onCancel, onReactivate, onDelete, onOpenTimes })` — cabeçalho (voltar, título, data, local com o bloco de mapa atual, valor, menu admin), "Sua resposta" usando o mesmo `JogoCard` em modo compacto ou os mesmos controles, `ListaJogadores`, botão **Sortear times** (`visao=times`); `visao=times` mostra `TeamsStep` com "Voltar à lista".
- `index.tsx`: `aba === "inicio"` sem `jogo` → `AbaInicio`; com `jogo` → `DetalheJogo`; `JogoFormDialog` controlado por `dialogo=novo-jogo|editar-jogo`.

- [ ] **Step 1:** Mover o formulário para `JogoFormDialog` sem mudar comportamento; gate.
- [ ] **Step 2:** Criar `ListaJogadores` e `DetalheJogo`; ligar em `index.tsx`; remover `AbaJogos`/`PagamentoJogo`; gate.
- [ ] **Step 3:** Commit `refactor: detalhe do jogo com lista unica e formulario separado`.

### Task 6: Menu inferior, Elenco em grade e textos

**Files:**

- Modify: `src/routes/index.tsx` (`ABAS`), `src/components/AbaElenco.tsx`

**Interfaces / valores:**

- `ABAS`: `inicio` "Início" (ícone `Home`), `elenco` "Elenco" (`ClipboardList`), `pagamentos` "Pagamentos" se couber em 320px senão "Pagar" (`Wallet`), `secao` "Seção" (`Settings`).
- Elenco: grade `grid-cols-2 sm:grid-cols-3 lg:grid-cols-5` de `PlayerCard size="sm"`; a carta do usuário fica só no topo ("Seu card"), fora da grade; tocar numa carta abre um `ResponsiveDialog` com a carta grande (`size="lg"`) e as ações atuais (editar, mensalista, excluir) conforme permissão.
- Textos: remove "Jogador de outro usuário"; "Adicionado pelo admin" → "Sem conta no app".

- [ ] **Step 1:** Implementar. **Step 2:** Gate. **Step 3:** Commit `feat: menu com inicio e elenco em grade`.

### Task 7: Verificação visual, docs e build

**Files:**

- Modify: `README.md` (recursos), `AGENTS.md` (regra: "Estado do cartão de jogo e da lista de jogadores vem de `src/lib/game-cards.ts`")

- [ ] **Step 1:** `bun run lint && bun run typecheck && bun run test && bun run build` — PASS.
- [ ] **Step 2:** Build com Supabase simulado e capturas em 320/390/1280 de Início (jogador, admin, pedido pendente), detalhe do jogo, times e Elenco: sem rolagem horizontal, sem erros de console.
- [ ] **Step 3:** Smoke mobile (login) — PASS.
- [ ] **Step 4:** Commit `docs: inicio pela carta` e push.
