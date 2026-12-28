import type { CalendarEvent } from "@calcom/types/Calendar";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { BaseScheduledEmail } from "./BaseScheduledEmail";

const t = ((key: string) => key) as never;
const person = (name: string, email: string) => ({
  name,
  email,
  timeZone: "America/Chicago",
  language: { translate: t, locale: "en" },
});
const STAFF = "linda@advisorinternetmarketing.com";
const lead = person("Jane Lead", "jane@example.com");

function render(rescheduledBy: string, isOrganizer?: boolean) {
  const calEvent = {
    type: "annuity-evaluation",
    title: "Annuity Evaluation",
    startTime: "2026-12-15T15:30:00.000Z",
    endTime: "2026-12-15T16:00:00.000Z",
    organizer: person("Alex Advisor", "alex@annuitygator.com"),
    attendees: [lead],
    rescheduledBy,
  } as CalendarEvent;
  return renderToStaticMarkup(
    <BaseScheduledEmail
      calEvent={calEvent}
      attendee={lead}
      timeZone="America/Chicago"
      t={t}
      locale="en"
      timeFormat={undefined}
      callToAction={null}
      isOrganizer={isOrganizer}
    />
  );
}

describe("BaseScheduledEmail rescheduled by", () => {
  it("never shows a staff email to the lead", () => {
    const html = render(STAFF);
    expect(html).not.toContain(STAFF);
    expect(html).toContain("Annuity Gator Support");
  });

  it("still shows the people on the booking to the lead, and staff to the organizer", () => {
    expect(render("jane@example.com")).not.toContain("Annuity Gator Support");
    expect(render(STAFF, true)).toContain(STAFF);
  });
});
