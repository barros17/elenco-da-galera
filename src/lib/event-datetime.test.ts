import { describe, expect, it } from "vitest";
import { scheduleFrom, splitSchedule } from "./event-datetime";

describe("scheduleFrom", () => {
  it("keeps the end on the game day", () => {
    expect(scheduleFrom("2026-11-27", "20:00", "22:00")).toEqual({
      startsAt: "2026-11-27T20:00",
      endsAt: "2026-11-27T22:00",
      endsNextDay: false,
    });
  });

  it("moves the end to the next day when it is not after the start", () => {
    expect(scheduleFrom("2026-11-30", "23:00", "01:00")).toEqual({
      startsAt: "2026-11-30T23:00",
      endsAt: "2026-12-01T01:00",
      endsNextDay: true,
    });
    expect(scheduleFrom("2026-12-31", "22:00", "22:00").endsAt).toBe("2027-01-01T22:00");
  });
});

describe("splitSchedule", () => {
  it("reads date and times from datetime-local values", () => {
    expect(splitSchedule("2026-11-27T17:28", "2026-11-25T19:28")).toEqual({
      date: "2026-11-27",
      startTime: "17:28",
      endTime: "19:28",
    });
  });
});
