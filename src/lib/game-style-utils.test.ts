import { describe, expect, it } from "vitest";
import { buildFormation } from "./team-formations";
import {
  missingConfirmedPlayers,
  minimumConfirmedPlayers,
  shortDrawInfo,
  styleTotal,
} from "./game-style-utils";

describe("estilos de jogo", () => {
  it("usa o snapshot para selecionar os slots", () => {
    expect(
      buildFormation({ hasGoalkeeper: false, defenders: 1, midfielders: 2, attackers: 1 }),
    ).toHaveLength(4);
  });
  it("calcula o mínimo de confirmados", () => expect(minimumConfirmedPlayers(4)).toBe(8));
  it("calcula a mensagem de faltantes", () => expect(missingConfirmedPlayers(4, 5)).toBe(3));
  it("calcula o total incluindo goleiro", () =>
    expect(styleTotal({ has_goalkeeper: true, defenders: 1, midfielders: 2, attackers: 1 })).toBe(
      5,
    ));
});

describe("shortDrawInfo", () => {
  it("com confirmados suficientes não é sorteio curto", () => {
    expect(shortDrawInfo(5, 10)).toEqual({
      short: false,
      needed: 10,
      missing: 0,
      canDrawNow: true,
      teamSizeNow: 5,
    });
  });

  it("com faltantes calcula quantos faltam e o tamanho dos times agora", () => {
    expect(shortDrawInfo(5, 7)).toEqual({
      short: true,
      needed: 10,
      missing: 3,
      canDrawNow: true,
      teamSizeNow: 3,
    });
  });

  it("com menos de 4 confirmados não dá para sortear agora", () => {
    expect(shortDrawInfo(5, 3)).toMatchObject({ short: true, missing: 7, canDrawNow: false });
    expect(shortDrawInfo(5, 4)).toMatchObject({ canDrawNow: true, teamSizeNow: 2 });
  });
});
