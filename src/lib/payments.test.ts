import { describe, expect, it } from "vitest";
import {
  buildPixPayload,
  canUndoPayment,
  PAID_UNDO_BLOCKED_MESSAGE,
  crc16,
  formatCents,
  groupGamePaymentList,
  isSettled,
  isValidPixKey,
  monthStart,
  parseBRLToCents,
  PAYMENT_STATUS_LABELS,
  shiftMonth,
  formatMonthLabel,
  formatDateTimeLabel,
  type Payment,
} from "./payments";

function payment(overrides: Partial<Payment>): Payment {
  return {
    id: "p",
    section_id: "s",
    player_id: "a",
    kind: "game",
    event_id: "e",
    reference_month: null,
    amount_cents: 1500,
    status: "PENDING",
    requested_at: null,
    reviewed_at: null,
    reviewed_by: null,
    rejection_reason: null,
    created_at: "2026-11-24T00:00:00Z",
    ...overrides,
  };
}

describe("formatCents", () => {
  it("formats reais with comma decimals", () => {
    expect(formatCents(1250)).toBe("R$ 12,50");
    expect(formatCents(0)).toBe("R$ 0,00");
    expect(formatCents(123456)).toBe("R$ 1.234,56");
  });
});

describe("parseBRLToCents", () => {
  it("parses common Brazilian inputs", () => {
    expect(parseBRLToCents("12,50")).toBe(1250);
    expect(parseBRLToCents("12")).toBe(1200);
    expect(parseBRLToCents("1.234,56")).toBe(123456);
    expect(parseBRLToCents("R$ 15")).toBe(1500);
    expect(parseBRLToCents(" 7,5 ")).toBe(750);
  });

  it("rejects empty, invalid and negative values", () => {
    expect(parseBRLToCents("")).toBeNull();
    expect(parseBRLToCents("abc")).toBeNull();
    expect(parseBRLToCents("-5")).toBeNull();
    expect(parseBRLToCents("1,234")).toBeNull();
  });
});

describe("isValidPixKey", () => {
  it("accepts CPF, CNPJ, e-mail, phone and random keys", () => {
    expect(isValidPixKey("12345678901")).toBe(true);
    expect(isValidPixKey("12345678000199")).toBe(true);
    expect(isValidPixKey("a@b.co")).toBe(true);
    expect(isValidPixKey("+5511999998888")).toBe(true);
    expect(isValidPixKey("123e4567-e89b-12d3-a456-426614174000")).toBe(true);
  });

  it("rejects malformed keys", () => {
    expect(isValidPixKey("123")).toBe(false);
    expect(isValidPixKey("11999998888x")).toBe(false);
    expect(isValidPixKey("")).toBe(false);
  });
});

describe("crc16", () => {
  it("matches the CRC16-CCITT-FALSE check value", () => {
    expect(crc16("123456789")).toBe("29B1");
  });
});

describe("buildPixPayload", () => {
  const payload = buildPixPayload({
    key: "+5511999998888",
    name: "João da Silva",
    city: "São Paulo",
    amountCents: 1500,
  });

  it("builds a valid static BR Code", () => {
    expect(payload.startsWith("000201")).toBe(true);
    expect(payload).toContain("26360014br.gov.bcb.pix0114+5511999998888");
    expect(payload).toContain("52040000");
    expect(payload).toContain("5303986");
    expect(payload).toContain("540515.00");
    expect(payload).toContain("5802BR");
    expect(payload).toContain("5913JOAO DA SILVA");
    expect(payload).toContain("6009SAO PAULO");
    expect(payload).toContain("62070503***");
    expect(payload).toMatch(/6304[0-9A-F]{4}$/);
    expect(crc16(payload.slice(0, -4))).toBe(payload.slice(-4));
  });

  it("omits the amount when not given and trims long names", () => {
    const open = buildPixPayload({
      key: "a@b.co",
      name: "A".repeat(40),
      city: "Rio de Janeiro Capital",
    });
    expect(open).not.toContain("5405");
    expect(open).toContain("5925" + "A".repeat(25));
    expect(open).toContain("6014RIO DE JANEIRO6");
  });
});

describe("payment status", () => {
  it("labels statuses in Portuguese", () => {
    expect(PAYMENT_STATUS_LABELS.PENDING).toBe("Falta pagar");
    expect(PAYMENT_STATUS_LABELS.REQUESTED).toBe("Aguardando admin");
    expect(PAYMENT_STATUS_LABELS.PAID).toBe("Pago");
    expect(PAYMENT_STATUS_LABELS.WAIVED).toBe("Liberado");
  });

  it("treats paid and waived as settled", () => {
    expect(isSettled("PAID")).toBe(true);
    expect(isSettled("WAIVED")).toBe(true);
    expect(isSettled("PENDING")).toBe(false);
    expect(isSettled("REQUESTED")).toBe(false);
  });
});

describe("groupGamePaymentList", () => {
  it("splits confirmed players into paid, requested and missing", () => {
    const groups = groupGamePaymentList(["a", "b", "c", "d"], new Set(["a"]), [
      payment({ id: "1", player_id: "a", status: "PAID" }),
      payment({ id: "2", player_id: "b", status: "REQUESTED" }),
      payment({ id: "3", player_id: "c", status: "PENDING" }),
    ]);
    expect(groups).toEqual({ paid: ["a"], requested: ["b"], missing: ["c", "d"] });
  });
});

describe("monthStart", () => {
  it("returns the first day of the local month", () => {
    expect(monthStart(new Date(2026, 11, 20, 23, 0))).toBe("2026-12-01");
    expect(monthStart("2026-01-31")).toBe("2026-01-01");
  });
});

describe("shiftMonth", () => {
  it("moves across years", () => {
    expect(shiftMonth("2026-11-01", 1)).toBe("2026-12-01");
    expect(shiftMonth("2026-12-01", 1)).toBe("2027-01-01");
    expect(shiftMonth("2026-01-01", -1)).toBe("2025-12-01");
  });
});

describe("formatMonthLabel", () => {
  it("always uses the gregorian calendar in Portuguese", () => {
    expect(formatMonthLabel("2026-11-01")).toBe("novembro de 2026");
  });
});

describe("formatDateTimeLabel", () => {
  it("writes a datetime-local value in full, gregorian", () => {
    expect(formatDateTimeLabel("2026-11-27T20:00")).toBe("sexta-feira, 27/11/2026 às 20:00");
    expect(formatDateTimeLabel("")).toBe("");
  });
});

describe("canUndoPayment", () => {
  const player = { isAdmin: false, isOwner: true };
  const admin = { isAdmin: true, isOwner: true };

  it("jogador desfaz o próprio pedido aguardando validação", () => {
    expect(canUndoPayment(payment({ status: "REQUESTED" }), player)).toEqual({
      action: "cancel-request",
      message: null,
    });
  });

  it("jogador não desfaz cobrança já validada pelo admin", () => {
    expect(canUndoPayment(payment({ status: "PAID" }), player)).toEqual({
      action: null,
      message: PAID_UNDO_BLOCKED_MESSAGE,
    });
  });

  it("admin reabre a própria cobrança paga", () => {
    expect(canUndoPayment(payment({ status: "PAID" }), admin)).toEqual({
      action: "admin-reopen",
      message: null,
    });
  });

  it("nada a desfazer em pendente, liberada ou cobrança de outra pessoa", () => {
    expect(canUndoPayment(payment({ status: "PENDING" }), player).action).toBeNull();
    expect(canUndoPayment(payment({ status: "WAIVED" }), admin).action).toBeNull();
    expect(
      canUndoPayment(payment({ status: "REQUESTED" }), { isAdmin: true, isOwner: false }).action,
    ).toBeNull();
  });
});
