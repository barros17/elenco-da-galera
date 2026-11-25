import { describe, expect, it } from "vitest";
import { withDialog, withoutDialog } from "./navigation";

describe("withoutDialog", () => {
  it("remove o diálogo e o id, preservando os demais parâmetros", () => {
    expect(
      withoutDialog({ aba: "elenco", dialogo: "editar-jogador", id: "p1", jogo: "j1" }),
    ).toEqual({
      aba: "elenco",
      jogo: "j1",
    });
  });
});

describe("diálogo de jogador preserva a aba", () => {
  it("abrir e fechar a partir do Início mantém aba=inicio", () => {
    const opened = withDialog({ aba: "inicio" as const }, "editar-jogador", "p1");
    expect(opened).toEqual({ aba: "inicio", dialogo: "editar-jogador", id: "p1" });
    expect(withoutDialog(opened)).toEqual({ aba: "inicio" });
  });

  it("abrir e fechar a partir do Elenco mantém aba=elenco", () => {
    const opened = withDialog({ aba: "elenco" as const }, "editar-jogador", "p2");
    expect(opened).toEqual({ aba: "elenco", dialogo: "editar-jogador", id: "p2" });
    expect(withoutDialog(opened)).toEqual({ aba: "elenco" });
  });

  it("novo jogador não carrega id antigo", () => {
    expect(withDialog({ aba: "elenco" as const, id: "velho" }, "novo-jogador")).toEqual({
      aba: "elenco",
      dialogo: "novo-jogador",
    });
  });
});
