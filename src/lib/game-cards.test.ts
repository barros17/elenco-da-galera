import { describe, expect, it } from "vitest";
import {
  buildGameCardState,
  formatGameWhen,
  buildPlayerRows,
  needsDropOutWarning,
  splitHomeEvents,
  type GameCardState,
} from "./game-cards";
import type { EventAttendance, FootballEvent } from "./events";
import type { Payment } from "./payments";
import type { Player } from "./players";

const NOW = new Date("2026-11-24T12:00:00-03:00");

function event(overrides: Partial<FootballEvent> = {}): FootballEvent {
  return {
    id: "e1",
    section_id: "s",
    title: "Pelada",
    starts_at: "2026-11-29T20:00:00-03:00",
    ends_at: "2026-11-29T21:00:00-03:00",
    modality: "futsal",
    game_style_id: null,
    formation: {
      players_per_team: 5,
      has_goalkeeper: true,
      defenders: 1,
      midfielders: 2,
      attackers: 1,
    },
    status: "scheduled",
    location_name: null,
    location_address: null,
    location_link: null,
    location_lat: null,
    location_lng: null,
    is_charged: false,
    game_fee_cents: null,
    ...overrides,
  };
}

function player(id: string, overrides: Partial<Player> = {}): Player {
  return {
    id,
    section_id: "s",
    user_id: `u-${id}`,
    name: id,
    photo_url: null,
    position: "ATA",
    skills: {},
    weak_foot: 0,
    overall: 50,
    created_at: "2026-11-01T00:00:00Z",
    is_monthly: false,
    ...overrides,
  };
}

function att(playerId: string, status: EventAttendance["status"], eventId = "e1"): EventAttendance {
  return {
    id: `a-${playerId}-${eventId}`,
    event_id: eventId,
    player_id: playerId,
    status,
    waitlist_position: null,
    responded_at: "2026-11-20T10:00:00Z",
    responded_by: null,
  };
}

function pay(playerId: string, overrides: Partial<Payment> = {}): Payment {
  return {
    id: `p-${playerId}`,
    section_id: "s",
    player_id: playerId,
    kind: "game",
    event_id: "e1",
    reference_month: null,
    amount_cents: 1500,
    status: "PENDING",
    requested_at: null,
    reviewed_at: null,
    reviewed_by: null,
    rejection_reason: null,
    created_at: "2026-11-20T10:00:00Z",
    ...overrides,
  };
}

const me = player("me");
const charged = event({ is_charged: true, game_fee_cents: 1500 });

describe("buildGameCardState", () => {
  it("free game, confirmed", () => {
    const s = buildGameCardState({
      event: event(),
      myPlayer: me,
      attendance: [att("me", "CONFIRMED"), att("b", "CONFIRMED"), att("c", "DECLINED")],
      payments: [],
      now: NOW,
    });
    expect(s).toMatchObject({
      canRespond: true,
      response: "CONFIRMED",
      payment: { kind: "free" },
      confirmedCount: 2,
      capacity: 10,
      isPast: false,
      owes: false,
    });
  });

  it("charged game with pending charge exposes amount and rejection", () => {
    const s = buildGameCardState({
      event: charged,
      myPlayer: me,
      attendance: [att("me", "CONFIRMED")],
      payments: [pay("me", { rejection_reason: "Não caiu" })],
      now: NOW,
    });
    expect(s.payment).toEqual({
      kind: "pay",
      paymentId: "p-me",
      amountCents: 1500,
      monthly: false,
      rejectionReason: "Não caiu",
    });
    expect(s.owes).toBe(true);
  });

  it("maps requested, paid and waived", () => {
    const base = { event: charged, myPlayer: me, attendance: [att("me", "CONFIRMED")], now: NOW };
    expect(
      buildGameCardState({ ...base, payments: [pay("me", { status: "REQUESTED" })] }).payment,
    ).toEqual({ kind: "requested", monthly: false });
    expect(
      buildGameCardState({ ...base, payments: [pay("me", { status: "PAID" })] }).payment,
    ).toEqual({
      kind: "paid",
      monthly: false,
    });
    expect(
      buildGameCardState({ ...base, payments: [pay("me", { status: "WAIVED" })] }).payment,
    ).toEqual({ kind: "paid", monthly: false });
    expect(
      buildGameCardState({ ...base, payments: [pay("me", { status: "REQUESTED" })] }).owes,
    ).toBe(true);
  });

  it("exposes my payment record so the card can offer undo", () => {
    const base = { event: charged, myPlayer: me, now: NOW };
    const requested = pay("me", { status: "REQUESTED" });
    expect(
      buildGameCardState({ ...base, attendance: [att("me", "CONFIRMED")], payments: [requested] })
        .myPayment,
    ).toEqual({ id: requested.id, status: "REQUESTED" });
    expect(
      buildGameCardState({ ...base, attendance: [att("me", "DECLINED")], payments: [requested] })
        .myPayment,
    ).toBeNull();
  });

  it("confirmed walk-in without charge yet", () => {
    const s = buildGameCardState({
      event: charged,
      myPlayer: me,
      attendance: [att("me", "CONFIRMED")],
      payments: [],
      now: NOW,
    });
    expect(s.payment).toEqual({ kind: "pending-charge" });
  });

  it("monthly member uses the month's fee, never the game charge", () => {
    const monthly = player("me", { is_monthly: true });
    const base = {
      event: charged,
      myPlayer: monthly,
      attendance: [att("me", "CONFIRMED")],
      now: NOW,
    };
    const fee = pay("me", {
      id: "m1",
      kind: "monthly",
      event_id: null,
      reference_month: "2026-11-01",
      amount_cents: 8000,
    });
    const gameCharge = pay("me", { id: "g1", status: "PENDING" });
    expect(buildGameCardState({ ...base, payments: [fee, gameCharge] }).payment).toEqual({
      kind: "pay",
      paymentId: "m1",
      amountCents: 8000,
      monthly: true,
      rejectionReason: null,
    });
    expect(
      buildGameCardState({ ...base, payments: [{ ...fee, status: "PAID" }, gameCharge] }).payment,
    ).toEqual({ kind: "paid", monthly: true });
    expect(buildGameCardState({ ...base, payments: [gameCharge] }).payment).toEqual({
      kind: "monthly-missing",
    });
    expect(
      buildGameCardState({ ...base, payments: [{ ...fee, reference_month: "2026-10-01" }] })
        .payment,
    ).toEqual({ kind: "monthly-missing" });
  });

  it("no payment chip when not confirmed", () => {
    for (const status of ["PENDING", "DECLINED"] as const) {
      const s = buildGameCardState({
        event: charged,
        myPlayer: me,
        attendance: [att("me", status)],
        payments: [pay("me")],
        now: NOW,
      });
      expect(s.payment).toBeNull();
      expect(s.response).toBe(status);
    }
  });

  it("user without a card cannot respond", () => {
    const s = buildGameCardState({
      event: charged,
      myPlayer: null,
      attendance: [att("b", "CONFIRMED")],
      payments: [],
      now: NOW,
    });
    expect(s).toMatchObject({
      canRespond: false,
      response: null,
      payment: null,
      confirmedCount: 1,
    });
  });

  it("isPast uses ends_at", () => {
    const s = buildGameCardState({
      event: event({
        starts_at: "2026-11-24T10:00:00-03:00",
        ends_at: "2026-11-24T11:59:00-03:00",
      }),
      myPlayer: me,
      attendance: [],
      payments: [],
      now: NOW,
    });
    expect(s.isPast).toBe(true);
    expect(s.response).toBeNull();
  });
});

describe("splitHomeEvents", () => {
  const state = (overrides: Partial<GameCardState>): GameCardState => ({
    canRespond: true,
    response: null,
    payment: null,
    myPayment: null,
    confirmedCount: 0,
    capacity: 10,
    isPast: false,
    owes: false,
    ...overrides,
  });

  it("keeps past games with debt on top, sorts and separates canceled", () => {
    const future2 = event({ id: "f2", starts_at: "2026-12-05T20:00:00Z" });
    const future1 = event({ id: "f1", starts_at: "2026-11-28T20:00:00Z" });
    const pastOwing = event({ id: "po", starts_at: "2026-11-20T20:00:00Z" });
    const pastOld = event({ id: "p1", starts_at: "2026-11-10T20:00:00Z" });
    const pastNew = event({ id: "p2", starts_at: "2026-11-17T20:00:00Z" });
    const canceled = event({ id: "c", status: "canceled" });
    const states = new Map([
      ["f2", state({})],
      ["f1", state({})],
      ["po", state({ isPast: true, owes: true })],
      ["p1", state({ isPast: true })],
      ["p2", state({ isPast: true })],
      ["c", state({})],
    ]);
    const out = splitHomeEvents([future2, pastOld, canceled, future1, pastNew, pastOwing], states);
    expect(out.upcoming.map((e) => e.id)).toEqual(["po", "f1", "f2"]);
    expect(out.previous.map((e) => e.id)).toEqual(["p2", "p1"]);
    expect(out.canceled.map((e) => e.id)).toEqual(["c"]);
  });
});

describe("needsDropOutWarning", () => {
  const s = (payment: GameCardState["payment"]): GameCardState => ({
    canRespond: true,
    response: "CONFIRMED",
    payment,
    myPayment: null,
    confirmedCount: 1,
    capacity: 10,
    isPast: false,
    owes: false,
  });

  it("warns only when a game payment was sent or settled", () => {
    expect(needsDropOutWarning(s({ kind: "requested", monthly: false }))).toBe(true);
    expect(needsDropOutWarning(s({ kind: "paid", monthly: false }))).toBe(true);
    expect(needsDropOutWarning(s({ kind: "paid", monthly: true }))).toBe(false);
    expect(needsDropOutWarning(s({ kind: "requested", monthly: true }))).toBe(false);
    expect(
      needsDropOutWarning(
        s({ kind: "pay", paymentId: "x", amountCents: 1, monthly: false, rejectionReason: null }),
      ),
    ).toBe(false);
    expect(needsDropOutWarning(s({ kind: "free" }))).toBe(false);
  });
});

describe("buildPlayerRows", () => {
  it("orders by attendance then name and marks eligible without charge as paid", () => {
    const players = [player("zeca"), player("ana"), player("bia"), player("caio"), player("davi")];
    const rows = buildPlayerRows({
      event: charged,
      players,
      attendance: [
        att("zeca", "CONFIRMED"),
        att("ana", "DECLINED"),
        att("bia", "CONFIRMED"),
        att("caio", "PENDING"),
      ],
      payments: [pay("bia", { status: "REQUESTED" })],
      eligibleIds: new Set(["zeca"]),
    });
    expect(rows.map((r) => r.player.id)).toEqual(["bia", "zeca", "caio", "davi", "ana"]);
    expect(rows[0]!.status).toEqual({
      attendance: "CONFIRMED",
      payment: { kind: "requested", monthly: false },
    });
    expect(rows[1]!.status.payment).toEqual({ kind: "paid", monthly: false });
    expect(rows[2]!.status).toEqual({ attendance: "PENDING", payment: null });
    expect(rows[3]!.status.attendance).toBe("PENDING");
    expect(rows[4]!.status).toEqual({ attendance: "DECLINED", payment: null });
  });

  it("free game rows have free payment for confirmed players", () => {
    const rows = buildPlayerRows({
      event: event(),
      players: [player("a")],
      attendance: [att("a", "CONFIRMED")],
      payments: [],
      eligibleIds: new Set(),
    });
    expect(rows[0]!.status.payment).toEqual({ kind: "free" });
  });
});

describe("formatGameWhen", () => {
  it("formats weekday, day and hour", () => {
    expect(formatGameWhen(new Date(2026, 10, 29, 20, 0).toISOString())).toBe("Dom 29/11 · 20:00");
  });
});
