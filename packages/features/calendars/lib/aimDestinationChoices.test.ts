import { describe, expect, it } from "vitest";

import { aimOwnCalendarGroupIndex, aimRestrictDestinationChoices } from "./aimDestinationChoices";

const me = "cynthia@annuitygator.com";
const ag = {
  credentialId: 220,
  primary: { integration: "google_calendar", externalId: me },
  calendars: [
    { integration: "google_calendar", externalId: me, readOnly: false },
    // Calendars in the advisor's own Google list (fork #37 reads it as the advisor).
    { integration: "google_calendar", externalId: "fub-calendar@group.calendar.google.com", readOnly: false },
    { integration: "google_calendar", externalId: "shared-reader@gmail.com", readOnly: true },
  ],
};
const personal = {
  credentialId: 222,
  primary: { integration: "google_calendar", externalId: "personal@gmail.com" },
  calendars: [
    { integration: "google_calendar", externalId: "personal@gmail.com", readOnly: false },
    { integration: "google_calendar", externalId: me, readOnly: false },
  ],
};
const icloud = {
  credentialId: 203,
  primary: { integration: "apple_calendar", externalId: "https://caldav.icloud.com/x/" },
  calendars: [{ integration: "apple_calendar", externalId: "https://caldav.icloud.com/x/", readOnly: false }],
};
const icsOnly = {
  credentialId: 300,
  primary: { integration: "ics-feed_calendar", externalId: "https://outlook.office365.com/x.ics" },
  calendars: [{ integration: "ics-feed_calendar", externalId: "https://outlook.office365.com/x.ics", readOnly: true }],
};

const ids = (groups: { calendars?: { externalId: string }[] | null }[]) =>
  groups.map((g) => (g.calendars ?? []).map((c) => c.externalId));

describe("aimRestrictDestinationChoices", () => {
  it("offers every account, the AG account first with the AG calendar on top", () => {
    const out = aimRestrictDestinationChoices([icloud, personal, ag], "Cynthia@AnnuityGator.com");
    expect(out.map((g) => g.credentialId)).toEqual([220, 203, 222]);
    expect(out[0].calendars?.[0].externalId).toBe(me);
  });

  it("lists the AG calendar once: copies under other accounts are dropped", () => {
    const out = aimRestrictDestinationChoices([icloud, personal, ag], me);
    expect(ids(out)).toEqual([
      [me, "fub-calendar@group.calendar.google.com", "shared-reader@gmail.com"],
      ["https://caldav.icloud.com/x/"],
      ["personal@gmail.com"],
    ]);
  });

  it("keeps writable calendars such as iCloud and Follow Up Boss; read-only ones are left to the selector filter", () => {
    const out = aimRestrictDestinationChoices([ag, icloud], me);
    const all = out.flatMap((g) => g.calendars ?? []);
    expect(all.filter((c) => c.readOnly === false).map((c) => c.externalId)).toEqual([
      me,
      "fub-calendar@group.calendar.google.com",
      "https://caldav.icloud.com/x/",
    ]);
  });

  it("drops accounts with nothing writable left (no empty group headers)", () => {
    const out = aimRestrictDestinationChoices([ag, icsOnly], me);
    expect(out.map((g) => g.credentialId)).toEqual([220]);
  });

  it("uses a shared copy when the AG account itself is not connected", () => {
    const out = aimRestrictDestinationChoices([icloud, personal], me);
    expect(out[0].credentialId).toBe(222);
    expect(out[0].calendars?.[0].externalId).toBe(me);
  });

  it("leaves users without an own Google calendar untouched (staff admins)", () => {
    const groups = [icloud, personal];
    expect(aimRestrictDestinationChoices(groups, "admin@advisorinternetmarketing.com")).toBe(groups);
    expect(aimOwnCalendarGroupIndex(groups, undefined)).toBe(-1);
  });
});
