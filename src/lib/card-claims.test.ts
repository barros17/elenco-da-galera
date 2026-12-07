import { describe, expect, it } from "vitest";
import { linkNewPlayerToSelf, needsCardOnboarding } from "./card-claims";
import type { CardClaim } from "./card-claim-queries";
import type { Player } from "./players";

const player = (id: string, user_id: string | null): Player => ({
  id,
  section_id: "s",
  user_id,
  name: id,
  photo_url: null,
  position: "ATA",
  skills: {},
  weak_foot: 0,
  overall: 50,
  created_at: "2026-11-24T00:00:00Z",
});

const claim = (status: CardClaim["status"]): CardClaim => ({
  id: "c",
  section_id: "s",
  player_id: "p",
  user_id: "me",
  status,
  created_at: "2026-11-24T00:00:00Z",
});

describe("needsCardOnboarding", () => {
  it("asks to create a card when the user has none and no pending claim", () => {
    expect(needsCardOnboarding([player("a", "other"), player("b", null)], "me", [])).toBe("create");
    expect(needsCardOnboarding([], "me", [claim("REJECTED"), claim("CANCELED")])).toBe("create");
  });

  it("waits while a claim is pending", () => {
    expect(needsCardOnboarding([player("b", null)], "me", [claim("PENDING")])).toBe("waiting");
  });

  it("does nothing when the user already owns a card", () => {
    expect(needsCardOnboarding([player("a", "me")], "me", [claim("PENDING")])).toBe("none");
  });
});

describe("linkNewPlayerToSelf", () => {
  it("links a new card to the user only when they have no card yet", () => {
    expect(linkNewPlayerToSelf(false)).toBe(true);
    expect(linkNewPlayerToSelf(true)).toBe(false);
  });
});
