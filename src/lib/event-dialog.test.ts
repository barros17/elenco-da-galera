import { describe, expect, it } from "vitest";
import { attendanceEventIds, resolveEventDialog, shouldSaveNewEventDraft } from "./event-dialog";
import type { FootballEvent } from "./events";

const NOW = new Date("2026-11-24T12:00:00Z");
const ev = (id: string, ends_at: string, status: FootballEvent["status"] = "scheduled") =>
  ({ id, ends_at, status }) as FootballEvent;

describe("attendanceEventIds", () => {
  it("keeps future and recent games, drops old ones", () => {
    const ids = attendanceEventIds(
      [
        ev("future", "2026-12-01T00:00:00Z"),
        ev("recent", "2026-10-01T00:00:00Z"),
        ev("old", "2026-07-01T00:00:00Z"),
        ev("canceled-recent", "2026-11-20T00:00:00Z", "canceled"),
      ],
      NOW,
    );
    expect(ids).toEqual(["future", "recent", "canceled-recent"]);
  });

  it("never sends more than 100 ids", () => {
    const many = Array.from({ length: 150 }, (_, i) => ev(`e${i}`, "2026-12-01T00:00:00Z"));
    expect(attendanceEventIds(many, NOW)).toHaveLength(100);
  });
});

describe("resolveEventDialog", () => {
  const events = [ev("a", "2026-12-01T00:00:00Z")];
  it("opens new game form", () => {
    expect(resolveEventDialog("novo-jogo", undefined, events, true)).toEqual({ mode: "new" });
  });
  it("opens edit for a known game", () => {
    expect(resolveEventDialog("editar-jogo", "a", events, true)).toEqual({
      mode: "edit",
      event: events[0],
    });
  });
  it("waits while games load and reports unknown ids instead of creating", () => {
    expect(resolveEventDialog("editar-jogo", "x", [], false)).toEqual({ mode: "loading" });
    expect(resolveEventDialog("editar-jogo", "x", events, true)).toEqual({ mode: "missing" });
    expect(resolveEventDialog("editar-jogo", undefined, events, true)).toEqual({ mode: "missing" });
  });
  it("is closed for other dialogs", () => {
    expect(resolveEventDialog(undefined, undefined, events, true)).toEqual({ mode: "closed" });
  });
});

describe("shouldSaveNewEventDraft", () => {
  it("only saves the new-game draft while the new-game form is open", () => {
    expect(shouldSaveNewEventDraft(true, null)).toBe(true);
    expect(shouldSaveNewEventDraft(false, null)).toBe(false);
    expect(shouldSaveNewEventDraft(true, "a")).toBe(false);
  });
});
