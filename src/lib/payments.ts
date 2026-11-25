// Regras de pagamento (cobrança por jogo e mensalidade) e montagem do Pix copia e cola.
// O banco é a fonte da verdade; estas funções só espelham as regras para a UI.

export type PaymentStatus = "PENDING" | "REQUESTED" | "PAID" | "WAIVED";
export type PaymentKind = "game" | "monthly";

export type Payment = {
  id: string;
  section_id: string;
  player_id: string;
  kind: PaymentKind;
  event_id: string | null;
  reference_month: string | null;
  amount_cents: number;
  status: PaymentStatus;
  requested_at: string | null;
  reviewed_at: string | null;
  reviewed_by: string | null;
  rejection_reason: string | null;
  created_at: string;
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  PENDING: "Falta pagar",
  REQUESTED: "Aguardando admin",
  PAID: "Pago",
  WAIVED: "Liberado",
};

const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export function formatCents(cents: number): string {
  return BRL.format(cents / 100).replace(/\s/g, " ");
}

export function parseBRLToCents(input: string): number | null {
  const cleaned = input.replace(/R\$/i, "").trim();
  if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+(,\d{1,2})?$/.test(cleaned)) return null;
  const [intPart, decPart = ""] = cleaned.replace(/\./g, "").split(",");
  return Number(intPart) * 100 + Number(decPart.padEnd(2, "0"));
}

export function isSettled(status: PaymentStatus): boolean {
  return status === "PAID" || status === "WAIVED";
}

export function groupGamePaymentList(
  confirmedPlayerIds: string[],
  eligibleIds: Set<string>,
  payments: Payment[],
): { paid: string[]; requested: string[]; missing: string[] } {
  const byPlayer = new Map(payments.map((p) => [p.player_id, p]));
  const groups = { paid: [] as string[], requested: [] as string[], missing: [] as string[] };
  for (const id of confirmedPlayerIds) {
    if (eligibleIds.has(id)) groups.paid.push(id);
    else if (byPlayer.get(id)?.status === "REQUESTED") groups.requested.push(id);
    else groups.missing.push(id);
  }
  return groups;
}

export function monthStart(date: Date | string): string {
  if (typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return `${date.slice(0, 7)}-01`;
  }
  const d = typeof date === "string" ? new Date(date) : date;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
}

export function isValidPixKey(key: string): boolean {
  return (
    /^\d{11}$/.test(key) ||
    /^\d{14}$/.test(key) ||
    (key.length <= 77 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(key)) ||
    /^\+55\d{10,11}$/.test(key) ||
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(key)
  );
}

// CRC16-CCITT-FALSE (poly 0x1021, init 0xFFFF), exigido pelo BR Code.
export function crc16(text: string): string {
  let crc = 0xffff;
  for (const byte of new TextEncoder().encode(text)) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

function field(id: string, value: string): string {
  return `${id}${String(value.length).padStart(2, "0")}${value}`;
}

function pixText(value: string, max: number): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9 ]/g, "")
    .toUpperCase()
    .trim()
    .slice(0, max)
    .trim();
}

export function buildPixPayload(input: {
  key: string;
  name: string;
  city: string;
  amountCents?: number;
  txid?: string;
}): string {
  const parts = [
    field("00", "01"),
    field("26", field("00", "br.gov.bcb.pix") + field("01", input.key)),
    field("52", "0000"),
    field("53", "986"),
    input.amountCents && input.amountCents > 0
      ? field("54", (input.amountCents / 100).toFixed(2))
      : "",
    field("58", "BR"),
    field("59", pixText(input.name, 25)),
    field("60", pixText(input.city, 15)),
    field("62", field("05", input.txid ? pixText(input.txid, 25).replace(/ /g, "") : "***")),
    "6304",
  ];
  const body = parts.join("");
  return body + crc16(body);
}

// Sempre calendário gregoriano: o calendário do aparelho (ex.: budista no iPhone) não vale aqui.
const MONTH_LABEL = new Intl.DateTimeFormat("pt-BR-u-ca-gregory", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const DATETIME_LABEL_DATE = new Intl.DateTimeFormat("pt-BR-u-ca-gregory", {
  weekday: "long",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});
const DATETIME_LABEL_TIME = new Intl.DateTimeFormat("pt-BR-u-ca-gregory", {
  hour: "2-digit",
  minute: "2-digit",
});

/** Soma meses a um "AAAA-MM-01". */
export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const index = y * 12 + (m - 1) + delta;
  const year = Math.floor(index / 12);
  return `${year}-${String((index % 12) + 1).padStart(2, "0")}-01`;
}

/** "novembro de 2026" a partir de "AAAA-MM-01". */
export function formatMonthLabel(month: string): string {
  return MONTH_LABEL.format(new Date(`${month}T00:00:00Z`));
}

/** "sexta-feira, 27/11/2026 às 20:00" a partir do valor de um campo datetime-local. */
export function formatDateTimeLabel(value: string): string {
  if (!value) return "";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  return `${DATETIME_LABEL_DATE.format(date)} às ${DATETIME_LABEL_TIME.format(date)}`;
}

export const PAID_UNDO_BLOCKED_MESSAGE =
  "Pagamento confirmado pelo admin. Para estornar, fale com ele.";

/** O que dá para fazer para desfazer um "Já paguei" (o banco confere de novo). */
export type PaymentUndo =
  | { action: "cancel-request" | "admin-reopen"; message: null }
  | { action: null; message: string | null };

/**
 * Jogador desfaz o próprio pedido enquanto aguarda o admin (REQUESTED → PENDING).
 * Admin desfaz a própria cobrança paga (PAID → PENDING). Jogador não desfaz cobrança validada.
 */
export function canUndoPayment(
  payment: Pick<Payment, "status">,
  { isAdmin, isOwner }: { isAdmin: boolean; isOwner: boolean },
): PaymentUndo {
  if (!isOwner) return { action: null, message: null };
  if (payment.status === "REQUESTED") return { action: "cancel-request", message: null };
  if (payment.status === "PAID") {
    return isAdmin
      ? { action: "admin-reopen", message: null }
      : { action: null, message: PAID_UNDO_BLOCKED_MESSAGE };
  }
  return { action: null, message: null };
}
