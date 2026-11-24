import type { FormationSlot } from "./team-formations";

export type PitchDensity = "xs" | "sm" | "md";

export function maxPlayersInRow(slots: FormationSlot[]): number {
  if (slots.length === 0) return 0;
  const rows = new Map<number, number>();
  for (const slot of slots) {
    rows.set(slot.y, (rows.get(slot.y) ?? 0) + 1);
  }
  return Math.max(...rows.values());
}

export function pitchDensity(maxPerRow: number): PitchDensity {
  if (maxPerRow >= 5) return "xs";
  if (maxPerRow === 4) return "sm";
  return "md";
}

export function slotWidthCqw(maxPerRow: number): number {
  return Math.min(21, 80 / Math.max(1, maxPerRow));
}
