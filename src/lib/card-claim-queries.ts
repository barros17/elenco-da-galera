import { supabase } from "@/integrations/supabase/client";

export type CardClaimStatus = "PENDING" | "APPROVED" | "REJECTED" | "CANCELED";

export type CardClaim = {
  id: string;
  section_id: string;
  player_id: string;
  user_id: string;
  status: CardClaimStatus;
  created_at: string;
};

export type UnclaimedCard = {
  id: string;
  name: string;
  position: string;
  overall: number;
  photo_url: string | null;
};

const CLAIM_COLUMNS = "id, section_id, player_id, user_id, status, created_at";

export async function listUnclaimedCards(sectionId: string): Promise<UnclaimedCard[]> {
  const { data, error } = await supabase.rpc("list_unclaimed_section_cards", {
    p_section_id: sectionId,
  });
  if (error) throw error;
  return data;
}

export async function listMyCardClaims(sectionId: string, userId: string): Promise<CardClaim[]> {
  const { data, error } = await supabase
    .from("card_claims")
    .select(CLAIM_COLUMNS)
    .eq("section_id", sectionId)
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data;
}

export type SectionCardClaim = {
  id: string;
  player_id: string;
  user_id: string;
  created_at: string;
  requester_name: string;
  player_name: string;
};

/** Pedidos pendentes da seção (só admin), com o nome da conta de quem pediu. */
export async function listSectionCardClaims(sectionId: string): Promise<SectionCardClaim[]> {
  const { data, error } = await supabase.rpc("list_section_card_claims", {
    p_section_id: sectionId,
  });
  if (error) throw error;
  return data;
}

export async function claimCard(playerId: string): Promise<string> {
  const { data, error } = await supabase.rpc("claim_section_card", { p_player_id: playerId });
  if (error) throw error;
  return data;
}

export async function cancelCardClaim(claimId: string): Promise<void> {
  const { error } = await supabase.rpc("cancel_card_claim", { p_claim_id: claimId });
  if (error) throw error;
}

export async function reviewCardClaim(claimId: string, approve: boolean): Promise<void> {
  const { error } = await supabase.rpc("review_card_claim", {
    p_claim_id: claimId,
    p_approve: approve,
  });
  if (error) throw error;
}
