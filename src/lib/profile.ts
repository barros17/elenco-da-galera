// Regras puras da foto de perfil da conta (avatar do header).

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const AVATAR_PATH_PATTERN = new RegExp(`^avatars/${UUID}/${UUID}[.](png|jpe?g)$`);

/** Caminho do avatar no bucket privado: avatars/{user_id}/{uuid}.png|jpg. */
export function buildAvatarPath(userId: string, fileId: string, extension: string): string {
  if (extension !== "png" && extension !== "jpg") {
    throw new Error("A foto de perfil precisa ser PNG ou JPEG.");
  }
  return `avatars/${userId}/${fileId}.${extension}`;
}

export function isAvatarStoragePath(value: string | null | undefined): value is string {
  return typeof value === "string" && AVATAR_PATH_PATTERN.test(value);
}

/** Até duas iniciais (primeiro e último nome); vazio quando não há nome. */
export function initialsFrom(name: string | null | undefined): string {
  const words = (name ?? "")
    .trim()
    .split(/\s+/)
    .filter((w) => /\p{L}|\p{N}/u.test(w));
  if (words.length === 0) return "";
  const first = words[0]!;
  const last = words.length > 1 ? words[words.length - 1]! : "";
  return (Array.from(first)[0]! + (last ? Array.from(last)[0]! : "")).toUpperCase();
}

/**
 * Ordem das fotos do avatar: foto de perfil da conta, depois a foto da própria carta.
 * Sem nenhuma, o header mostra as iniciais e, sem nome, o ícone.
 */
export function avatarCandidates(
  profileUrl: string | null | undefined,
  cardUrl: string | null | undefined,
): string[] {
  return [profileUrl, cardUrl].filter((u): u is string => typeof u === "string" && u.length > 0);
}
