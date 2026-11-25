// Estado do cartão de jogo (tela Início) e das linhas da lista única do detalhe do jogo.
// Espelha as regras do banco só para exibição; quem decide pagamento e sorteio é o banco.

import type { AttendanceStatus, EventAttendance, FootballEvent } from "./events";
import { isSettled, monthStart, type Payment } from "./payments";
import type { Player } from "./players";

export type PaymentChip =
  | { kind: "free" }
  | {
      kind: "pay";
      paymentId: string;
      amountCents: number;
      monthly: boolean;
      rejectionReason: string | null;
    }
  | { kind: "requested"; monthly: boolean }
  | { kind: "paid"; monthly: boolean }
  | { kind: "monthly-missing" }
  | { kind: "pending-charge" };

export type GameCardState = {
  canRespond: boolean;
  response: AttendanceStatus | null;
  payment: PaymentChip | null;
  /** Cobrança do usuário neste jogo (para "Desfazer pagamento"); nula se não houver. */
  myPayment: Pick<Payment, "id" | "status"> | null;
  confirmedCount: number;
  capacity: number;
  isPast: boolean;
  owes: boolean;
};

export type PlayerRowStatus = { attendance: AttendanceStatus; payment: PaymentChip | null };

/** Cobrança que vale para o jogador neste jogo: mensalidade do mês para mensalista, senão a do jogo. */
function relevantPayment(event: FootballEvent, player: Player, payments: Payment[]) {
  if (player.is_monthly) {
    const month = monthStart(event.starts_at);
    return payments.find(
      (p) => p.player_id === player.id && p.kind === "monthly" && p.reference_month === month,
    );
  }
  return payments.find(
    (p) => p.player_id === player.id && p.kind === "game" && p.event_id === event.id,
  );
}

function paymentChip(
  event: FootballEvent,
  player: Player,
  payments: Payment[],
  eligible?: boolean,
): PaymentChip {
  if (!event.is_charged) return { kind: "free" };
  const monthly = Boolean(player.is_monthly);
  const payment = relevantPayment(event, player, payments);
  if (!payment) {
    if (eligible) return { kind: "paid", monthly };
    return monthly ? { kind: "monthly-missing" } : { kind: "pending-charge" };
  }
  if (isSettled(payment.status)) return { kind: "paid", monthly };
  if (payment.status === "REQUESTED") return { kind: "requested", monthly };
  return {
    kind: "pay",
    paymentId: payment.id,
    amountCents: payment.amount_cents,
    monthly,
    rejectionReason: payment.rejection_reason,
  };
}

export function buildGameCardState(input: {
  event: FootballEvent;
  myPlayer: Player | null;
  attendance: EventAttendance[];
  payments: Payment[];
  now: Date;
}): GameCardState {
  const { event, myPlayer, attendance, payments, now } = input;
  const rows = attendance.filter((a) => a.event_id === event.id);
  const mine = myPlayer ? rows.find((a) => a.player_id === myPlayer.id) : undefined;
  const response = mine?.status ?? null;
  const payment =
    myPlayer && response === "CONFIRMED" ? paymentChip(event, myPlayer, payments) : null;
  const record =
    myPlayer && response === "CONFIRMED" && event.is_charged
      ? relevantPayment(event, myPlayer, payments)
      : undefined;
  return {
    canRespond: myPlayer !== null,
    response,
    payment,
    myPayment: record ? { id: record.id, status: record.status } : null,
    confirmedCount: rows.filter((a) => a.status === "CONFIRMED").length,
    capacity: 2 * event.formation.players_per_team,
    isPast: new Date(event.ends_at).getTime() < now.getTime(),
    owes: payment?.kind === "pay" || payment?.kind === "requested",
  };
}

export function splitHomeEvents(
  events: FootballEvent[],
  states: Map<string, GameCardState>,
): { upcoming: FootballEvent[]; previous: FootballEvent[]; canceled: FootballEvent[] } {
  const time = (e: FootballEvent) => new Date(e.starts_at).getTime();
  const upcoming: FootballEvent[] = [];
  const previous: FootballEvent[] = [];
  const canceled: FootballEvent[] = [];
  for (const e of events) {
    const state = states.get(e.id);
    if (e.status === "canceled") canceled.push(e);
    else if (state?.isPast && !state.owes) previous.push(e);
    else upcoming.push(e);
  }
  upcoming.sort((a, b) => time(a) - time(b));
  previous.sort((a, b) => time(b) - time(a));
  canceled.sort((a, b) => time(b) - time(a));
  return { upcoming, previous, canceled };
}

const ATTENDANCE_ORDER: Record<AttendanceStatus, number> = {
  CONFIRMED: 0,
  PENDING: 1,
  DECLINED: 2,
};

export function buildPlayerRows(input: {
  event: FootballEvent;
  players: Player[];
  attendance: EventAttendance[];
  payments: Payment[];
  eligibleIds: Set<string>;
}): Array<{ player: Player; status: PlayerRowStatus }> {
  const { event, players, attendance, payments, eligibleIds } = input;
  const byPlayer = new Map(
    attendance.filter((a) => a.event_id === event.id).map((a) => [a.player_id, a.status]),
  );
  return players
    .map((player) => {
      const status = byPlayer.get(player.id) ?? "PENDING";
      return {
        player,
        status: {
          attendance: status,
          payment:
            status === "CONFIRMED"
              ? paymentChip(event, player, payments, eligibleIds.has(player.id))
              : null,
        },
      };
    })
    .sort(
      (a, b) =>
        ATTENDANCE_ORDER[a.status.attendance] - ATTENDANCE_ORDER[b.status.attendance] ||
        a.player.name.localeCompare(b.player.name, "pt-BR"),
    );
}

/** Avisar antes de desistir quando já houve pagamento do jogo (mensalidade não depende do jogo). */
export function needsDropOutWarning(state: GameCardState): boolean {
  const p = state.payment;
  return (p?.kind === "requested" || p?.kind === "paid") && !p.monthly;
}

const WEEKDAY = new Intl.DateTimeFormat("pt-BR-u-ca-gregory", { weekday: "short" });
const DAY = new Intl.DateTimeFormat("pt-BR-u-ca-gregory", { day: "2-digit", month: "2-digit" });
const HOUR = new Intl.DateTimeFormat("pt-BR-u-ca-gregory", { hour: "2-digit", minute: "2-digit" });

/** "Sáb 29/11 · 20:00" */
export function formatGameWhen(iso: string): string {
  const date = new Date(iso);
  const weekday = WEEKDAY.format(date).replace(".", "");
  return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)} ${DAY.format(date)} · ${HOUR.format(date)}`;
}
