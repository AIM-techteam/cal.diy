import { describe, expect, it } from "vitest";
import { PeriodType } from "@calcom/prisma/enums";
import {
  getTwoDayViewDays,
  getTwoDayViewLimits,
  isSlotShownInBooker,
  isTwoDayViewEvent,
  TWO_DAY_VIEW_DAY_COUNT,
  TWO_DAY_VIEW_LOOKAHEAD_DAYS,
  TWO_DAY_VIEW_MAX_DAY_COUNT,
  TWO_DAY_VIEW_MAX_LOOKAHEAD_DAYS,
} from "./twoDayView";

const slot = (time: string, away = false) => ({ time, ...(away ? { away: true } : {}) });

describe("getTwoDayViewDays", () => {
  it("returns an empty list when slots are not loaded", () => {
    expect(getTwoDayViewDays(undefined)).toEqual([]);
  });

  it("returns the first two days with slots, in chronological order", () => {
    const days = getTwoDayViewDays({
      "2026-11-05": [slot("2026-11-05T15:00:00Z")],
      "2026-11-03": [slot("2026-11-03T15:00:00Z"), slot("2026-11-03T16:00:00Z")],
      "2026-11-04": [slot("2026-11-04T15:00:00Z")],
    });

    expect(days.map((day) => day.date)).toEqual(["2026-11-03", "2026-11-04"]);
    expect(days[0].slots).toHaveLength(2);
  });

  it("skips days without slots", () => {
    const days = getTwoDayViewDays({
      "2026-11-03": [],
      "2026-11-04": [],
      "2026-11-05": [slot("2026-11-05T15:00:00Z")],
      "2026-11-06": [slot("2026-11-06T15:00:00Z")],
    });

    expect(days.map((day) => day.date)).toEqual(["2026-11-05", "2026-11-06"]);
  });

  it("skips days that only have hidden away slots and drops away slots from the times", () => {
    const days = getTwoDayViewDays({
      "2026-11-03": [slot("2026-11-03T15:00:00Z", true)],
      "2026-11-04": [slot("2026-11-04T15:00:00Z", true), slot("2026-11-04T16:00:00Z")],
      "2026-11-05": [slot("2026-11-05T15:00:00Z")],
    });

    expect(days.map((day) => day.date)).toEqual(["2026-11-04", "2026-11-05"]);
    expect(days[0].slots).toEqual([slot("2026-11-04T16:00:00Z")]);
    expect(days[0].outOfOffice).toBeUndefined();
  });

  it("keeps an out-of-office day that redirects to a colleague", () => {
    const redirect = {
      time: "2026-11-03T15:00:00Z",
      away: true,
      toUser: { id: 2, username: "jane", displayName: "Jane" },
    };
    const days = getTwoDayViewDays({
      "2026-11-03": [redirect],
      "2026-11-04": [slot("2026-11-04T15:00:00Z")],
    });

    expect(days.map((day) => day.date)).toEqual(["2026-11-03", "2026-11-04"]);
    expect(days[0].slots).toEqual([]);
    expect(days[0].outOfOffice).toEqual(redirect);
  });

  it("keeps an out-of-office day with a public note", () => {
    const note = { time: "2026-11-03T15:00:00Z", away: true, showNotePublicly: true };
    const days = getTwoDayViewDays({ "2026-11-03": [note] });
    expect(days[0].outOfOffice).toEqual(note);
  });

  it("returns fewer days when not enough have slots", () => {
    expect(getTwoDayViewDays({ "2026-11-03": [slot("2026-11-03T15:00:00Z")] })).toHaveLength(1);
  });

  it("honours a custom count", () => {
    const days = getTwoDayViewDays(
      {
        "2026-11-03": [slot("2026-11-03T15:00:00Z")],
        "2026-11-04": [slot("2026-11-04T15:00:00Z")],
      },
      1
    );
    expect(days.map((day) => day.date)).toEqual(["2026-11-03"]);
  });
});

describe("isTwoDayViewEvent", () => {
  it("is true only when the metadata flag is set", () => {
    expect(isTwoDayViewEvent({ metadata: { bookerTwoDayView: true } })).toBe(true);
    expect(isTwoDayViewEvent({ metadata: { bookerTwoDayView: false } })).toBe(false);
    expect(isTwoDayViewEvent({ metadata: {} })).toBe(false);
    expect(isTwoDayViewEvent({ metadata: null })).toBe(false);
    expect(isTwoDayViewEvent(null)).toBe(false);
  });
});

describe("isSlotShownInBooker", () => {
  it("shows bookable slots and hides plain away slots", () => {
    expect(isSlotShownInBooker({ time: "t" })).toBe(true);
    expect(isSlotShownInBooker({ time: "t", away: true })).toBe(false);
  });

  it("shows away slots with a redirect or a public note", () => {
    expect(isSlotShownInBooker({ time: "t", away: true, showNotePublicly: true })).toBe(true);
    expect(
      isSlotShownInBooker({ time: "t", away: true, toUser: { id: 2, username: "jane", displayName: "Jane" } })
    ).toBe(true);
  });
});

describe("getTwoDayViewLimits", () => {
  const today = "2026-12-11";

  it("keeps two days and the default window when future bookings are unlimited", () => {
    expect(getTwoDayViewLimits({ periodType: PeriodType.UNLIMITED }, today)).toEqual({
      dayCount: TWO_DAY_VIEW_DAY_COUNT,
      lookaheadDays: TWO_DAY_VIEW_LOOKAHEAD_DAYS,
    });
    expect(getTwoDayViewLimits(null, today)).toEqual({
      dayCount: TWO_DAY_VIEW_DAY_COUNT,
      lookaheadDays: TWO_DAY_VIEW_LOOKAHEAD_DAYS,
    });
  });

  it("shows today plus the N days a rolling limit allows, like the slots server", () => {
    expect(
      getTwoDayViewLimits(
        { periodType: PeriodType.ROLLING, periodDays: 4, periodCountCalendarDays: false },
        today
      )
    ).toEqual({ dayCount: 5, lookaheadDays: TWO_DAY_VIEW_LOOKAHEAD_DAYS });
  });

  it("shows as many days as an always-N-days-available limit allows", () => {
    expect(getTwoDayViewLimits({ periodType: PeriodType.ROLLING_WINDOW, periodDays: 4 }, today)).toEqual({
      dayCount: 4,
      lookaheadDays: TWO_DAY_VIEW_MAX_LOOKAHEAD_DAYS,
    });
  });

  it("widens the window for a long rolling limit, up to the maximum", () => {
    expect(
      getTwoDayViewLimits(
        { periodType: PeriodType.ROLLING, periodDays: 40, periodCountCalendarDays: true },
        today
      ).lookaheadDays
    ).toBe(41);
    expect(
      getTwoDayViewLimits(
        { periodType: PeriodType.ROLLING, periodDays: 40, periodCountCalendarDays: false },
        today
      ).lookaheadDays
    ).toBe(58);
    expect(
      getTwoDayViewLimits(
        { periodType: PeriodType.ROLLING, periodDays: 60, periodCountCalendarDays: false },
        today
      ).lookaheadDays
    ).toBe(TWO_DAY_VIEW_MAX_LOOKAHEAD_DAYS);
  });

  it("falls back to two days when a rolling limit has no days set", () => {
    expect(getTwoDayViewLimits({ periodType: PeriodType.ROLLING, periodDays: 0 }, today).dayCount).toBe(
      TWO_DAY_VIEW_DAY_COUNT
    );
  });

  it("shows every day of a date range, fetching up to its end date", () => {
    const limits = getTwoDayViewLimits(
      { periodType: PeriodType.RANGE, periodEndDate: new Date("2027-01-31T00:00:00Z") },
      today
    );
    expect(limits.dayCount).toBe(TWO_DAY_VIEW_MAX_DAY_COUNT);
    expect(limits.lookaheadDays).toBe(52);
  });

  it("caps the window of a long date range", () => {
    expect(
      getTwoDayViewLimits({ periodType: PeriodType.RANGE, periodEndDate: "2027-12-31T00:00:00Z" }, today)
        .lookaheadDays
    ).toBe(TWO_DAY_VIEW_MAX_LOOKAHEAD_DAYS);
  });

  it("never shows more than the maximum number of days", () => {
    expect(TWO_DAY_VIEW_MAX_DAY_COUNT).toBe(8);
    expect(getTwoDayViewLimits({ periodType: PeriodType.ROLLING, periodDays: 30 }, today).dayCount).toBe(
      TWO_DAY_VIEW_MAX_DAY_COUNT
    );
    expect(
      getTwoDayViewLimits({ periodType: PeriodType.ROLLING_WINDOW, periodDays: 20 }, today).dayCount
    ).toBe(TWO_DAY_VIEW_MAX_DAY_COUNT);
  });

  it("feeds getTwoDayViewDays: four business days show every bookable day through the fourth", () => {
    const { dayCount } = getTwoDayViewLimits(
      { periodType: PeriodType.ROLLING, periodDays: 4, periodCountCalendarDays: false },
      today
    );
    const days = getTwoDayViewDays(
      {
        "2026-12-11": [slot("2026-12-11T15:00:00Z")],
        "2026-12-14": [slot("2026-12-14T15:00:00Z")],
        "2026-12-15": [slot("2026-12-15T15:00:00Z")],
        "2026-12-16": [slot("2026-12-16T15:00:00Z")],
        "2026-12-17": [slot("2026-12-17T15:00:00Z")],
      },
      dayCount
    );
    expect(days.map((day) => day.date)).toEqual([
      "2026-12-11",
      "2026-12-14",
      "2026-12-15",
      "2026-12-16",
      "2026-12-17",
    ]);
  });
});
