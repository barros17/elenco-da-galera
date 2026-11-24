import { describe, expect, it } from "vitest";
import { chemistryFit, slotChemistryLabel } from "./team-chemistry";
import type { Player } from "./players";
import type { FormationSlot } from "./team-formations";

function player(position: Player["position"]): Player {
  return {
    id: position,
    section_id: "section",
    user_id: null,
    name: position,
    photo_url: null,
    position,
    skills: {},
    weak_foot: 3,
    overall: 70,
    created_at: "2026-01-01",
  };
}

const slot = (positions: FormationSlot["positions"]): FormationSlot => ({
  id: "slot",
  label: "Slot",
  positions,
  x: 50,
  y: 50,
});

describe("team chemistry", () => {
  it("detects natural, adjacent and out-of-position players", () => {
    expect(chemistryFit(player("ZAG"), slot(["ZAG", "LAT"]))).toBe("natural");
    expect(chemistryFit(player("ZAG"), slot(["LAT"]))).toBe("adjacent");
    expect(chemistryFit(player("VOL"), slot(["MEI"]))).toBe("adjacent");
    expect(chemistryFit(player("GOL"), slot(["ATA"]))).toBe("out");
  });

  it("returns accessible labels and handles empty slots", () => {
    expect(slotChemistryLabel("natural")).toBe("na posição");
    expect(slotChemistryLabel("adjacent")).toBe("posição próxima");
    expect(slotChemistryLabel("out")).toBe("fora de posição");
    expect(chemistryFit(null, slot(["ZAG"]))).toBe("out");
  });
});
