import { describe, expect, it } from "vitest";
import { maxPlayersInRow, pitchDensity, slotWidthCqw } from "./pitch-layout";
import type { FormationSlot } from "./team-formations";

function slots(counts: number[]): FormationSlot[] {
  return counts.flatMap((count, row) =>
    Array.from({ length: count }, (_, index) => ({
      id: `${row}-${index}`,
      label: "Jogador",
      positions: ["MEI"] as FormationSlot["positions"],
      x: 10 + ((index + 0.5) * 80) / count,
      y: 20 + row * 20,
    })),
  );
}

describe("pitch layout", () => {
  it("classifies 4-4-2, 4-3-3 and 5-3-2 densities", () => {
    expect(pitchDensity(maxPlayersInRow(slots([4, 4, 2])))).toBe("sm");
    expect(pitchDensity(maxPlayersInRow(slots([4, 3, 3])))).toBe("sm");
    expect(pitchDensity(maxPlayersInRow(slots([5, 3, 2])))).toBe("xs");
  });

  it("uses cqw widths that leave horizontal separation", () => {
    const formation = slots([5, 3, 2]);
    const maxPerRow = maxPlayersInRow(formation);
    const width = slotWidthCqw(maxPerRow);
    for (const row of [20, 40, 60]) {
      const rowSlots = formation.filter((slot) => slot.y === row);
      for (let index = 1; index < rowSlots.length; index += 1) {
        const previous = rowSlots[index - 1]!;
        const current = rowSlots[index]!;
        expect(current.x - width / 2 - (previous.x + width / 2)).toBeGreaterThanOrEqual(-0.01);
      }
    }
  });

  it("returns md density for futsal and xs for lines with five players", () => {
    expect(pitchDensity(maxPlayersInRow(slots([1, 2, 1])))).toBe("md");
    expect(pitchDensity(maxPlayersInRow(slots([1, 2, 3, 1])))).toBe("md");
    expect(pitchDensity(maxPlayersInRow(slots([5])))).toBe("xs");
  });
});
