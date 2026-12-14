import type { CalendarEvent } from "@calcom/types/Calendar";
import { describe, expect, it } from "vitest";

import {
  formatLength,
  formatUsPhone,
  getAimAdvisorEmailDetails,
  getAimAdvisorEmailKind,
  getAimAdvisorEmailSubject,
  getAimAdvisorEmailText,
} from "./aimAdvisorEmail";

const person = (name: string, email: string, timeZone: string) => ({
  name,
  email,
  timeZone,
  language: { translate: ((key: string) => key) as never, locale: "en" },
});

function buildEvent(overrides: Partial<CalendarEvent> = {}): CalendarEvent {
  return {
    type: "annuity-evaluation",
    title: "Annuity Evaluation: Jane Lead and Alex Advisor",
    // 15:30 UTC = 9:30 AM Chicago (CST) = 10:30 AM New York
    startTime: "2026-12-15T15:30:00.000Z",
    endTime: "2026-12-15T16:00:00.000Z",
    organizer: person("Alex Advisor", "alex@annuitygator.com", "America/Chicago"),
    attendees: [person("Jane Lead", "jane@example.com", "America/New_York")],
    responses: {
      phone: { label: "Phone", value: "+15551234567" },
      "retirement-challenge": { label: "Challenge", value: "  Running out of money  " },
    },
    videoCallData: { type: "google_video", id: "x", password: "", url: "https://meet.google.com/abc" },
    ...overrides,
  } as CalendarEvent;
}

describe("getAimAdvisorEmailKind", () => {
  it("maps the two AIM event types", () => {
    expect(getAimAdvisorEmailKind(buildEvent())).toBe("first");
    expect(getAimAdvisorEmailKind(buildEvent({ type: "follow-up" }))).toBe("follow-up");
  });

  it("keeps the stock email for other event types and shapes the layout does not model", () => {
    expect(getAimAdvisorEmailKind(buildEvent({ type: "zoom-test" }))).toBeNull();
    expect(getAimAdvisorEmailKind(buildEvent({ recurringEvent: { count: 3, freq: 2, interval: 1 } }))).toBeNull();
    expect(getAimAdvisorEmailKind(buildEvent({ seatsPerTimeSlot: 4 }))).toBeNull();
    expect(getAimAdvisorEmailKind(buildEvent({ team: { id: 1, name: "t", members: [] } }))).toBeNull();
  });
});

describe("formatting", () => {
  it("formats US phones and leaves others as typed", () => {
    expect(formatUsPhone("+15551234567")).toBe("(555) 123-4567");
    expect(formatUsPhone("5551234567")).toBe("(555) 123-4567");
    expect(formatUsPhone("+44 20 7946 0958")).toBe("+44 20 7946 0958");
  });

  it("formats lengths like the ops copy", () => {
    expect(formatLength(15)).toBe("15 min");
    expect(formatLength(60)).toBe("1 hr");
    expect(formatLength(90)).toBe("1 hr 30 min");
    expect(formatLength(120)).toBe("2 hr");
  });
});

describe("getAimAdvisorEmailDetails", () => {
  it("shows both times in each person's zone, phone, link and challenge", () => {
    const details = getAimAdvisorEmailDetails(buildEvent(), "first", "America/Chicago");
    expect(details.advisorWhen).toBe("Tuesday, December 15, 9:30 AM (Central Standard Time)");
    expect(details.leadWhen).toBe("Tuesday, December 15, 10:30 AM (Eastern Standard Time)");
    expect(details.phone).toBe("(555) 123-4567");
    expect(details.videoUrl).toBe("https://meet.google.com/abc");
    expect(details.retirementChallenge).toBe("Running out of money");
  });

  it("omits the lead's line when both are in the same zone", () => {
    const event = buildEvent({ attendees: [person("Jane Lead", "jane@example.com", "America/Chicago")] });
    expect(getAimAdvisorEmailDetails(event, "first", "America/Chicago").leadWhen).toBe("");
  });

  it("follow-ups carry the length and no retirement challenge", () => {
    const event = buildEvent({ type: "follow-up", endTime: "2026-12-15T17:00:00.000Z" });
    const details = getAimAdvisorEmailDetails(event, "follow-up", "America/Chicago");
    expect(details.lengthLabel).toBe("1 hr 30 min");
    expect(details.retirementChallenge).toBe("");
  });

  it("strips cal's reschedule flag from the reason", () => {
    const event = buildEvent({ cancellationReason: "$RCH$Lead is traveling" });
    expect(getAimAdvisorEmailDetails(event, "first", "America/Chicago").reason).toBe("Lead is traveling");
  });
});

describe("subject and text", () => {
  it("builds the subjects from the copy", () => {
    const event = buildEvent();
    const details = getAimAdvisorEmailDetails(event, "first", "America/Chicago");
    expect(getAimAdvisorEmailSubject(event, details, "scheduled", "America/Chicago")).toBe(
      "New meeting booked: Jane Lead, Tuesday, December 15 at 9:30 AM"
    );
    const followUp = getAimAdvisorEmailDetails(buildEvent({ type: "follow-up" }), "follow-up", "America/Chicago");
    expect(getAimAdvisorEmailSubject(event, followUp, "scheduled", "America/Chicago")).toMatch(
      /^New follow-up booked: Jane Lead,/
    );
    expect(getAimAdvisorEmailSubject(event, details, "cancelled", "America/Chicago")).toMatch(
      /^Meeting canceled: Jane Lead,/
    );
  });

  it("says 'now' on reschedules", () => {
    const event = buildEvent();
    const details = getAimAdvisorEmailDetails(event, "first", "America/Chicago");
    expect(getAimAdvisorEmailSubject(event, details, "rescheduled", "America/Chicago")).toBe(
      "Meeting rescheduled: Jane Lead, now Tuesday, December 15 at 9:30 AM"
    );
  });

  it("reschedule shows who, the new time and the old one, without a reason", () => {
    const event = buildEvent({
      rescheduledBy: "jane@example.com",
      aimPreviousStartTime: "2026-12-14T15:00:00Z",
      cancellationReason: "$RCH$Traveling",
    });
    const text = getAimAdvisorEmailText(getAimAdvisorEmailDetails(event, "first", "America/Chicago"), "rescheduled", {});
    expect(text).toContain("Rescheduled by: Jane Lead");
    expect(text).toContain("New time:");
    expect(text).toContain("Was: Monday, December 14, 9:00 AM (Central Standard Time)");
    expect(text).not.toContain("Traveling");
  });

  it("cancellation shows who, why, when it was, and keeps the phone but not the video link", () => {
    const event = buildEvent({ aimCancelledBy: "someone@else.com", cancellationReason: "Not interested" });
    const text = getAimAdvisorEmailText(getAimAdvisorEmailDetails(event, "first", "America/Chicago"), "cancelled", {
      reschedule: "https://r",
    });
    expect(text).toContain("Meeting canceled");
    expect(text).toContain("Canceled by: someone@else.com");
    expect(text).toContain("Reason: Not interested");
    expect(text).toContain("Was scheduled for:");
    expect(text).toContain("Best number to call your lead: (555) 123-4567");
    expect(text).toContain("Running out of money");
    expect(text).not.toContain("meet.google.com");
    expect(text).not.toContain("Reschedule:");
  });

  it("puts the phone first on first appointments and the link first on follow-ups", () => {
    const first = getAimAdvisorEmailText(
      getAimAdvisorEmailDetails(buildEvent(), "first", "America/Chicago"),
      "scheduled",
      { reschedule: "https://r", cancel: "https://c" }
    );
    expect(first.indexOf("Best number to call your lead")).toBeLessThan(first.indexOf("Zoom/Google Meet link"));

    const followUp = getAimAdvisorEmailText(
      getAimAdvisorEmailDetails(buildEvent({ type: "follow-up" }), "follow-up", "America/Chicago"),
      "scheduled",
      {}
    );
    expect(followUp.indexOf("Join the meeting")).toBeLessThan(followUp.indexOf("Lead's phone (backup)"));
  });

  it("never mentions cal or the attendee notice", () => {
    const text = getAimAdvisorEmailText(
      getAimAdvisorEmailDetails(buildEvent(), "first", "America/Chicago"),
      "scheduled",
      {}
    );
    expect(text.toLowerCase()).not.toContain("cal.diy");
    expect(text).not.toContain("emailed");
    expect(text).toContain("support@annuitygator.com");
  });
});
