import { supabase } from "@/integrations/supabase/client";
import type { Payment } from "./payments";

export type MonthSummary = {
  paid_cents: number;
  waived_count: number;
  pending_count: number;
  requested_count: number;
  court_rent_cents: number | null;
};

const PAYMENT_COLUMNS =
  "id, section_id, player_id, kind, event_id, reference_month, amount_cents, status, requested_at, reviewed_at, reviewed_by, rejection_reason, created_at";

export async function listSectionPayments(sectionId: string): Promise<Payment[]> {
  const { data, error } = await supabase
    .from("payments")
    .select(PAYMENT_COLUMNS)
    .eq("section_id", sectionId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data;
}

export async function listEventPayments(eventId: string): Promise<Payment[]> {
  const { data, error } = await supabase
    .from("payments")
    .select(PAYMENT_COLUMNS)
    .eq("event_id", eventId);
  if (error) throw error;
  return data;
}

export async function getEventDrawEligible(eventId: string): Promise<string[]> {
  const { data, error } = await supabase.rpc("get_event_draw_eligible", { p_event_id: eventId });
  if (error) throw error;
  return data ?? [];
}

export async function requestPaymentValidation(paymentId: string): Promise<void> {
  const { error } = await supabase.rpc("request_payment_validation", { p_payment_id: paymentId });
  if (error) throw error;
}

/** Jogador desfaz o próprio "Já paguei" enquanto aguarda o admin (REQUESTED → PENDING). */
export async function cancelPaymentRequest(paymentId: string): Promise<void> {
  const { error } = await supabase.rpc("cancel_payment_request", { p_payment_id: paymentId });
  if (error) throw error;
}

/** Executa o desfazer decidido por `canUndoPayment`. */
export async function undoPayment(
  paymentId: string,
  action: "cancel-request" | "admin-reopen",
): Promise<void> {
  if (action === "admin-reopen") await adminSetPaymentStatus(paymentId, "PENDING");
  else await cancelPaymentRequest(paymentId);
}

export async function reviewPayment(
  paymentId: string,
  approve: boolean,
  reason?: string,
): Promise<void> {
  const { error } = await supabase.rpc("review_payment", {
    p_payment_id: paymentId,
    p_approve: approve,
    p_reason: reason?.trim() || null,
  });
  if (error) throw error;
}

export async function adminSetPaymentStatus(
  paymentId: string,
  status: "PAID" | "WAIVED" | "PENDING",
): Promise<void> {
  const { error } = await supabase.rpc("admin_set_payment_status", {
    p_payment_id: paymentId,
    p_status: status,
  });
  if (error) throw error;
}

export async function generateMonthlyPayments(sectionId: string, month: string): Promise<number> {
  const { data, error } = await supabase.rpc("generate_monthly_payments", {
    p_section_id: sectionId,
    p_month: month,
  });
  if (error) throw error;
  return data ?? 0;
}

export async function getMonthSummary(sectionId: string, month: string): Promise<MonthSummary> {
  const { data, error } = await supabase.rpc("get_month_summary", {
    p_section_id: sectionId,
    p_month: month,
  });
  if (error) throw error;
  const row = data[0];
  return {
    paid_cents: Number(row?.paid_cents ?? 0),
    waived_count: row?.waived_count ?? 0,
    pending_count: row?.pending_count ?? 0,
    requested_count: row?.requested_count ?? 0,
    court_rent_cents: row?.court_rent_cents ?? null,
  };
}

export async function setPlayerMonthly(playerId: string, isMonthly: boolean): Promise<void> {
  const { error } = await supabase.rpc("set_player_monthly", {
    p_player_id: playerId,
    p_is_monthly: isMonthly,
  });
  if (error) throw error;
}
