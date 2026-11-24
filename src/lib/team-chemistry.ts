import type { Player, Position } from "./players";
import type { FormationSlot } from "./team-formations";

export type ChemistryFit = "natural" | "adjacent" | "out";

const ADJACENT_POSITIONS: Record<Position, Position[]> = {
  GOL: [],
  ZAG: ["LAT"],
  LAT: ["ZAG", "VOL"],
  VOL: ["LAT", "MEI"],
  MEI: ["VOL", "ATA"],
  ATA: ["MEI"],
};

export function chemistryFit(player: Player | null, slot: FormationSlot): ChemistryFit {
  if (!player) return "out";
  if (slot.positions.includes(player.position)) return "natural";
  if (ADJACENT_POSITIONS[player.position].some((position) => slot.positions.includes(position))) {
    return "adjacent";
  }
  return "out";
}

export function slotChemistryLabel(fit: ChemistryFit): string {
  if (fit === "natural") return "na posição";
  if (fit === "adjacent") return "posição próxima";
  return "fora de posição";
}
