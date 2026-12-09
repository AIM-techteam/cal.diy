/**
 * AIM: where bookings may be written ("Add events to").
 *
 * History:
 * - Dec 7 sandbox round (#32): upstream offered every writable calendar of every connected
 *   account, and the advisor's Annuity Gator calendar appeared once per Google account it is shared
 *   with (Cynthia saw it labelled "Cynthia -personal-"), so the picker was long and misleading.
 *   #32 narrowed the choice to the own AG calendar only.
 * - Dec 9 (Erandi): advisors want bookings to land where they actually live (iCloud, a personal
 *   Gmail, a Follow Up Boss calendar). Every WRITABLE calendar of every connected account is offered
 *   again; read-only and free/busy-only calendars never are (the selector drops `readOnly`).
 *
 * What is still AIM-specific:
 * - The own AG calendar (Google calendar whose id is the user's email) is listed ONCE, from the
 *   account whose primary calendar it is (or the first account that lists it), and that account is
 *   shown first, so the AG calendar is the first option. Copies of it under other accounts are
 *   dropped: that duplicate was the "Cynthia -personal-" confusion.
 * - Accounts left with no writable calendar after that are dropped (no empty group headers).
 * - The AG calendar stays the DEFAULT destination (aimDefaultDestination, #28); this module only
 *   decides what may be CHOSEN.
 * - Users without an own AG calendar (AIM staff admin accounts) keep upstream behaviour.
 *
 * The server keeps the same rules in setDestinationCalendar.handler.ts.
 */

type CalendarLike = { integration?: string | null; externalId: string; readOnly?: boolean | null };
type GroupLike = {
  primary?: { externalId?: string | null; integration?: string | null } | null;
  calendars?: CalendarLike[] | null;
};

const lower = (v: string | null | undefined) => (v ?? "").toLowerCase();

export function isAimOwnCalendar(
  cal: { integration?: string | null; externalId?: string | null },
  userEmail: string | null | undefined
): boolean {
  const email = lower(userEmail);
  return !!email && cal.integration === "google_calendar" && lower(cal.externalId) === email;
}

/** Index of the connected account that should provide the own calendar, or -1 if none. */
export function aimOwnCalendarGroupIndex(groups: GroupLike[], userEmail: string | null | undefined): number {
  const hasOwn = (g: GroupLike) => (g.calendars ?? []).some((c) => isAimOwnCalendar(c, userEmail));
  const owner = groups.findIndex(
    (g) => hasOwn(g) && isAimOwnCalendar({ integration: g.primary?.integration, externalId: g.primary?.externalId }, userEmail)
  );
  return owner >= 0 ? owner : groups.findIndex(hasOwn);
}

/**
 * The connected calendars to offer in a destination picker: every account, own-AG account first
 * with the AG calendar on top, AG duplicates under other accounts removed, accounts with nothing
 * writable left out.
 */
export function aimRestrictDestinationChoices<T extends GroupLike>(groups: T[], userEmail: string | null | undefined): T[] {
  const idx = aimOwnCalendarGroupIndex(groups, userEmail);
  if (idx < 0) return groups;

  const ownFirst = (cals: CalendarLike[]) => [
    ...cals.filter((c) => isAimOwnCalendar(c, userEmail)),
    ...cals.filter((c) => !isAimOwnCalendar(c, userEmail)),
  ];
  const ordered = [groups[idx], ...groups.filter((_, i) => i !== idx)];
  return ordered
    .map((group, i) => {
      const cals = group.calendars ?? [];
      return { ...group, calendars: i === 0 ? ownFirst(cals) : cals.filter((c) => !isAimOwnCalendar(c, userEmail)) };
    })
    .filter((group) => group.calendars.some((c) => c.readOnly === false));
}
