import { supabase } from "@/integrations/supabase/client";
import { decodePlayerPhotoDataUrl } from "@/lib/player-photo-utils";
import { buildAvatarPath, isAvatarStoragePath } from "@/lib/profile";

// Mesmo bucket privado das fotos de jogador; as policies só deixam o dono mexer em avatars/{user_id}/.
const STORAGE_BUCKET = "player-photos";

export async function getMyAvatarPath(userId: string): Promise<string | null> {
  const { data, error } = await supabase
    .from("profiles")
    .select("avatar_path")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  return data?.avatar_path ?? null;
}

async function removeAvatarObject(path: string | null) {
  if (!isAvatarStoragePath(path)) return;
  const { error } = await supabase.storage.from(STORAGE_BUCKET).remove([path]);
  // O perfil já aponta para a foto nova; um objeto órfão não quebra nada.
  if (error) console.error("Não foi possível apagar a foto de perfil antiga:", error);
}

/** Envia a foto já recortada (PhotoCropper), grava no perfil e apaga a anterior. */
export async function uploadAvatar(
  userId: string,
  dataUrl: string,
  previousPath: string | null,
): Promise<string> {
  const { blob, extension } = decodePlayerPhotoDataUrl(dataUrl);
  const path = buildAvatarPath(userId, crypto.randomUUID(), extension);
  const { error: uploadError } = await supabase.storage
    .from(STORAGE_BUCKET)
    .upload(path, blob, { cacheControl: "3600", contentType: blob.type, upsert: false });
  if (uploadError) throw uploadError;

  const { error } = await supabase
    .from("profiles")
    .upsert({ user_id: userId, avatar_path: path }, { onConflict: "user_id" });
  if (error) {
    await removeAvatarObject(path);
    throw error;
  }
  if (previousPath && previousPath !== path) await removeAvatarObject(previousPath);
  return path;
}

export async function removeAvatar(userId: string, currentPath: string | null): Promise<void> {
  const { error } = await supabase
    .from("profiles")
    .update({ avatar_path: null })
    .eq("user_id", userId);
  if (error) throw error;
  await removeAvatarObject(currentPath);
}
