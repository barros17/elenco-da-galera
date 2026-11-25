import { buildFormation, type FormationSlot } from "./team-formations";
import type { GameStyle } from "./game-style-queries";

export function styleFormation(
  style: Pick<GameStyle, "has_goalkeeper" | "defenders" | "midfielders" | "attackers">,
): FormationSlot[] {
  return buildFormation({
    hasGoalkeeper: style.has_goalkeeper,
    defenders: style.defenders,
    midfielders: style.midfielders,
    attackers: style.attackers,
  });
}

export function styleTotal(
  style: Pick<GameStyle, "has_goalkeeper" | "defenders" | "midfielders" | "attackers">,
): number {
  return (style.has_goalkeeper ? 1 : 0) + style.defenders + style.midfielders + style.attackers;
}

export function minimumConfirmedPlayers(playersPerTeam: number): number {
  return playersPerTeam * 2;
}

export function missingConfirmedPlayers(playersPerTeam: number, confirmed: number): number {
  return Math.max(0, minimumConfirmedPlayers(playersPerTeam) - confirmed);
}

/** Menor número de confirmados para sortear times menores (dois times de 2). */
export const MIN_SHORT_DRAW_PLAYERS = 4;

export type ShortDrawInfo = {
  /** Faltam confirmados para os times completos. */
  short: boolean;
  needed: number;
  missing: number;
  /** Dá para sortear agora com times menores. */
  canDrawNow: boolean;
  /** Jogadores por time se sortear agora. */
  teamSizeNow: number;
};

/** Dados do aviso "Faltam jogadores" antes de sortear com menos confirmados que o jogo pede. */
export function shortDrawInfo(teamSize: number, confirmedCount: number): ShortDrawInfo {
  const needed = minimumConfirmedPlayers(teamSize);
  return {
    short: confirmedCount < needed,
    needed,
    missing: missingConfirmedPlayers(teamSize, confirmedCount),
    canDrawNow: confirmedCount >= MIN_SHORT_DRAW_PLAYERS,
    teamSizeNow: Math.floor(confirmedCount / 2),
  };
}
