import { describe, expect, it } from "vitest";
import { avatarCandidates, buildAvatarPath, initialsFrom, isAvatarStoragePath } from "./profile";

const USER = "11111111-2222-3333-4444-555555555555";
const FILE = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";

describe("buildAvatarPath", () => {
  it("monta avatars/{user}/{uuid}.ext e só aceita png/jpg", () => {
    expect(buildAvatarPath(USER, FILE, "png")).toBe(`avatars/${USER}/${FILE}.png`);
    expect(buildAvatarPath(USER, FILE, "jpg")).toBe(`avatars/${USER}/${FILE}.jpg`);
    expect(() => buildAvatarPath(USER, FILE, "webp")).toThrow();
  });
});

describe("isAvatarStoragePath", () => {
  it("reconhece só caminhos de avatar", () => {
    expect(isAvatarStoragePath(`avatars/${USER}/${FILE}.jpg`)).toBe(true);
    expect(isAvatarStoragePath(`${USER}/${FILE}.jpg`)).toBe(false);
    expect(isAvatarStoragePath(`avatars/${USER}/../${FILE}.jpg`)).toBe(false);
    expect(isAvatarStoragePath(null)).toBe(false);
  });
});

describe("initialsFrom", () => {
  it("usa a primeira letra do primeiro e do último nome", () => {
    expect(initialsFrom("diego de barros")).toBe("DB");
    expect(initialsFrom("Ágatha")).toBe("Á");
    expect(initialsFrom("  ")).toBe("");
    expect(initialsFrom(null)).toBe("");
  });
});

describe("avatarCandidates", () => {
  it("prioriza a foto de perfil e cai para a foto da carta", () => {
    expect(avatarCandidates("perfil", "carta")).toEqual(["perfil", "carta"]);
    expect(avatarCandidates(null, "carta")).toEqual(["carta"]);
    expect(avatarCandidates(undefined, null)).toEqual([]);
  });
});
