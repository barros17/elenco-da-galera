import { supabase } from "@/integrations/supabase/client";
import { removeSectionPlayerPhotos } from "@/lib/photo-storage";

export const MAX_SECTION_MEMBERS = 24;

export type Section = {
  section_id: string;
  name: string;
  invite_code: string;
  is_admin: boolean;
  member_count: number;
};

export type SectionMember = {
  user_id: string;
  joined_at: string;
  is_admin: boolean;
  player_name: string | null;
};

export async function getMySection(): Promise<Section | null> {
  const { data, error } = await supabase.rpc("get_my_section");
  if (error) throw error;
  return data[0] ?? null;
}

export async function getSectionMembers(sectionId: string): Promise<SectionMember[]> {
  const { data, error } = await supabase.rpc("get_section_members", {
    p_section_id: sectionId,
  });
  if (error) throw error;
  return data;
}

export async function createSection(name: string): Promise<void> {
  const { error } = await supabase.rpc("create_section", { p_name: name.trim() });
  if (error) throw error;
}

export async function joinSection(inviteCode: string): Promise<void> {
  const { error } = await supabase.rpc("join_section", {
    p_invite_code: inviteCode.trim().toUpperCase(),
  });
  if (error) throw error;
}

export async function leaveSection(sectionId: string): Promise<void> {
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw sessionError;
  const userId = sessionData.session?.user.id;
  if (!userId) throw new Error("Faça login para sair da seção.");
  await removeSectionPlayerPhotos(sectionId, userId);

  const { error } = await supabase.rpc("leave_section", { p_section_id: sectionId });
  if (error) throw error;
}

export async function removeSectionMember(sectionId: string, userId: string): Promise<void> {
  await removeSectionPlayerPhotos(sectionId, userId);
  const { error } = await supabase.rpc("remove_section_member", {
    p_section_id: sectionId,
    p_user_id: userId,
  });
  if (error) throw error;
}

export async function deleteSection(sectionId: string): Promise<void> {
  await removeSectionPlayerPhotos(sectionId);
  const { error } = await supabase.rpc("delete_section", { p_section_id: sectionId });
  if (error) throw error;
}

export type SectionFinance = {
  pix_key: string | null;
  pix_receiver_name: string | null;
  pix_city: string | null;
  court_rent_cents: number | null;
  monthly_fee_cents: number | null;
  default_game_fee_cents: number | null;
};

export const EMPTY_SECTION_FINANCE: SectionFinance = {
  pix_key: null,
  pix_receiver_name: null,
  pix_city: null,
  court_rent_cents: null,
  monthly_fee_cents: null,
  default_game_fee_cents: null,
};

export async function getSectionFinance(sectionId: string): Promise<SectionFinance> {
  const { data, error } = await supabase.rpc("get_section_finance", { p_section_id: sectionId });
  if (error) throw error;
  return data[0] ?? EMPTY_SECTION_FINANCE;
}

export async function updateSectionFinance(
  sectionId: string,
  finance: SectionFinance,
): Promise<void> {
  const { error } = await supabase.rpc("update_section_finance", {
    p_section_id: sectionId,
    p_pix_key: finance.pix_key,
    p_pix_receiver_name: finance.pix_receiver_name,
    p_pix_city: finance.pix_city,
    p_court_rent_cents: finance.court_rent_cents,
    p_monthly_fee_cents: finance.monthly_fee_cents,
    p_default_game_fee_cents: finance.default_game_fee_cents,
  });
  if (error) throw error;
}
