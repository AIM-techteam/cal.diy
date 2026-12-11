import type { SlotInfo, Slots } from "@calcom/features/calendars/lib/types";
import { ROLLING_WINDOW_PERIOD_MAX_DAYS_TO_CHECK } from "@calcom/lib/constants";
import { PeriodType } from "@calcom/prisma/enums";

export const TWO_DAY_VIEW_DAY_COUNT = 2;

// Most day tiles the picker shows (two rows on desktop, four on mobile), however far the
// future-booking limit reaches, so the times stay close to the days.
export const TWO_DAY_VIEW_MAX_DAY_COUNT = 8;

// Days of availability fetched in one request. Must cover the longest stretch an advisor
// can go without slots, otherwise the view shows fewer than two days.
export const TWO_DAY_VIEW_LOOKAHEAD_DAYS = 30;

// Same horizon the slots server uses for "Always N days available", so a longer limit never
// turns into an unbounded availability request.
export const TWO_DAY_VIEW_MAX_LOOKAHEAD_DAYS = ROLLING_WINDOW_PERIOD_MAX_DAYS_TO_CHECK;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export type TwoDayViewDay = {
  date: string;
  /** Bookable times. */
  slots: SlotInfo[];
  /** Out-of-office marker to show for the day (redirect to a colleague, or a public note). */
  outOfOffice?: SlotInfo;
};

type EventWithMetadata = { metadata?: { bookerTwoDayView?: boolean } | null } | null | undefined;

export const isTwoDayViewEvent = (event: EventWithMetadata): boolean =>
  event?.metadata?.bookerTwoDayView === true;

type EventWithPeriodLimit =
  | {
      periodType?: PeriodType | null;
      periodDays?: number | null;
      periodCountCalendarDays?: boolean | null;
      periodEndDate?: Date | string | null;
    }
  | null
  | undefined;

export type TwoDayViewLimits = {
  /** How many days with availability the picker shows. */
  dayCount: number;
  /** How many calendar days of availability to fetch, starting today. */
  lookaheadDays: number;
};

const clampDayCount = (days: number) => Math.min(TWO_DAY_VIEW_MAX_DAY_COUNT, days);

const clampLookahead = (days: number) =>
  Math.min(TWO_DAY_VIEW_MAX_LOOKAHEAD_DAYS, Math.max(TWO_DAY_VIEW_LOOKAHEAD_DAYS, days));

/**
 * Derives the picker size from the event's "Limit future bookings" setting. The slots server
 * already drops every time past the limit, so the picker only has to show enough days and fetch
 * a window long enough to reach them, at most TWO_DAY_VIEW_MAX_DAY_COUNT days. Without a limit
 * it keeps the original two days.
 * `today` is the booker's current date (YYYY-MM-DD).
 */
export const getTwoDayViewLimits = (event: EventWithPeriodLimit, today: string): TwoDayViewLimits => {
  const defaults = { dayCount: TWO_DAY_VIEW_DAY_COUNT, lookaheadDays: TWO_DAY_VIEW_LOOKAHEAD_DAYS };
  if (!event?.periodType) return defaults;

  const periodDays = event.periodDays ?? 0;

  if (event.periodType === PeriodType.ROLLING) {
    if (periodDays <= 0) return defaults;
    // Business days skip weekends: 5 of them take a 7-day week, plus slack for a weekend start.
    const calendarDaysNeeded = event.periodCountCalendarDays
      ? periodDays + 1
      : Math.ceil((periodDays * 7) / 5) + 2;
    // The server allows today through today + N inclusive (isOutOfBounds), so N + 1 dates.
    return { dayCount: clampDayCount(periodDays + 1), lookaheadDays: clampLookahead(calendarDaysNeeded) };
  }

  if (event.periodType === PeriodType.ROLLING_WINDOW) {
    if (periodDays <= 0) return defaults;
    // The window skips unavailable days, so it can reach as far as the server checks.
    return { dayCount: clampDayCount(periodDays), lookaheadDays: TWO_DAY_VIEW_MAX_LOOKAHEAD_DAYS };
  }

  if (event.periodType === PeriodType.RANGE) {
    if (!event.periodEndDate) return defaults;
    const end = new Date(event.periodEndDate).getTime();
    const start = new Date(`${today}T00:00:00Z`).getTime();
    const daysUntilEnd = Math.floor((end - start) / MS_PER_DAY) + 1;
    return { dayCount: TWO_DAY_VIEW_MAX_DAY_COUNT, lookaheadDays: clampLookahead(daysUntilEnd) };
  }

  return defaults;
};

/**
 * Whether the booker shows this slot at all. "Away" slots are out-of-office markers, not
 * bookable times; one is still shown when it redirects to another user or has a public note.
 * Shared with useNonEmptyScheduleDays so every layout agrees on which days are empty.
 */
export const isSlotShownInBooker = (slot: SlotInfo): boolean =>
  !(slot.away && !slot.toUser && !slot.showNotePublicly);

/**
 * Picks the first `count` dates (chronological) that the booker would show: days with at least
 * one bookable time or a visible out-of-office marker. Days with nothing to show are skipped.
 */
export const getTwoDayViewDays = (
  slots: Slots | undefined,
  count: number = TWO_DAY_VIEW_DAY_COUNT
): TwoDayViewDay[] => {
  if (!slots) return [];

  const days: TwoDayViewDay[] = [];
  const sortedDates = Object.keys(slots).sort();

  for (const date of sortedDates) {
    if (days.length >= count) break;
    const bookable = slots[date].filter((slot) => !slot.away);
    const outOfOffice = slots[date].find((slot) => slot.away && isSlotShownInBooker(slot));
    if (bookable.length === 0 && !outOfOffice) continue;
    days.push({ date, slots: bookable, ...(outOfOffice ? { outOfOffice } : {}) });
  }

  return days;
};
