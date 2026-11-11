import { describe, expect, it } from "vitest";
import { layoutDiffersFromDraw, type DrawLayout, type EditableLayout } from "./team-layout";

const draw: DrawLayout = {
  teams: [{ players: [{ id: "a" }, { id: "b" }] }, { players: [{ id: "c" }, { id: "d" }] }],
  reserves: [{ id: "e" }],
};

function layout(overrides: Partial<EditableLayout> = {}): EditableLayout {
  return {
    teams: [
      [{ id: "a" }, { id: "b" }],
      [{ id: "c" }, { id: "d" }],
    ],
    reserves: [{ id: "e" }],
    ...overrides,
  };
}

describe("layoutDiffersFromDraw", () => {
  it("ignora a ordem dos slots dentro do mesmo time", () => {
    expect(
      layoutDiffersFromDraw(
        draw,
        layout({
          teams: [
            [{ id: "b" }, { id: "a" }],
            [{ id: "d" }, { id: "c" }],
          ],
        }),
      ),
    ).toBe(false);
  });

  it("detecta troca entre times", () => {
    expect(
      layoutDiffersFromDraw(
        draw,
        layout({
          teams: [
            [{ id: "a" }, { id: "c" }],
            [{ id: "b" }, { id: "d" }],
          ],
        }),
      ),
    ).toBe(true);
  });

  it("detecta jogador movido para reservas", () => {
    expect(
      layoutDiffersFromDraw(
        draw,
        layout({
          teams: [[{ id: "a" }], [{ id: "c" }, { id: "d" }]],
          reserves: [{ id: "e" }, { id: "b" }],
        }),
      ),
    ).toBe(true);
  });
});
