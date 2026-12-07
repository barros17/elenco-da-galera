import type { CardClaim } from "./card-claim-queries";
import type { Player } from "./players";

export type CardOnboardingState = "create" | "waiting" | "none";

/** Decide se o usuário precisa configurar a carta antes de usar a seção. */
export function needsCardOnboarding(
  players: Player[],
  userId: string,
  claims: CardClaim[],
): CardOnboardingState {
  if (players.some((p) => p.user_id === userId)) return "none";
  if (claims.some((c) => c.user_id === userId && c.status === "PENDING")) return "waiting";
  return "create";
}

/**
 * Carta nova é do próprio usuário só quando ele ainda não tem carta na seção.
 * Quem já tem (ex.: o admin cadastrando a galera) cria um jogador sem conta no app.
 */
export function linkNewPlayerToSelf(hasOwnCard: boolean): boolean {
  return !hasOwnCard;
}
