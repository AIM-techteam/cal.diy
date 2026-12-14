import dayjs from "@calcom/dayjs";
import { getVideoCallUrlFromCalEvent } from "@calcom/lib/CalEventParser";
import type { CalendarEvent } from "@calcom/types/Calendar";

/**
 * AIM: content of the emails an Annuity Gator advisor gets when a lead books, reschedules or
 * cancels on one of the two AIM event types.
 *
 * Why it exists: cal's stock organizer email is generic ("What / When / Who / Where / Description",
 * "We emailed you and the other attendees", a Cal.diy footer). Advisors need the call details in
 * the order they act on them, and ops (Cynthia + Mariana, #tech-support 2026-12-14) wrote the copy:
 * - first appointment (`annuity-evaluation`): the phone goes first, since almost every first call
 *   is by phone; the Zoom/Meet link is a fallback; the lead's retirement challenge is shown.
 * - follow-up (`follow-up`): the video link goes first, the phone is the backup, and the length
 *   shows because follow-ups offer 15 min to 2 hr.
 * Rescheduled and canceled versions follow Mariana's copy (same page, 2026-12-14): who changed it,
 * the new time with the old one ("Was"), and on a cancellation the time it "Was scheduled for" plus
 * the phone and challenge so the advisor can still call the lead. US spelling "canceled".
 * Every other event type (staff, the Zoom reviewer) keeps cal's stock email.
 *
 * Kept free of React so the subject and plain-text body (built in the sender classes) and the
 * HTML (AimAdvisorBookingEmail.tsx) read the same values.
 */

export type AimAdvisorEmailKind = "first" | "follow-up";
export type AimAdvisorEmailVariant = "scheduled" | "rescheduled" | "cancelled";

const AIM_EVENT_SLUG_TO_KIND: Record<string, AimAdvisorEmailKind> = {
  "annuity-evaluation": "first",
  "follow-up": "follow-up",
};

/** Booking field names on the AIM event types (cal `bookingFields`, set by cal-aim onboarding scripts). */
const PHONE_FIELD = "phone";
const RETIREMENT_CHALLENGE_FIELD = "retirement-challenge";

/** Falls back to the mailbox in production when the env var is not set (local renders, tests). */
export const AIM_SUPPORT_EMAIL = process.env.AIM_GMAIL_SENDER || "support@annuitygator.com";

/**
 * Returns which AIM layout applies, or null to keep cal's stock email. Cases the AIM layout does
 * not model (seats, recurring series, platform clients, teams) keep the stock email so no
 * information is silently dropped.
 */
export function getAimAdvisorEmailKind(calEvent: CalendarEvent): AimAdvisorEmailKind | null {
  const kind = AIM_EVENT_SLUG_TO_KIND[calEvent.type];
  if (!kind) return null;
  if (calEvent.recurringEvent?.count) return null;
  if (calEvent.seatsPerTimeSlot) return null;
  if (calEvent.platformClientId) return null;
  if (calEvent.team) return null;
  return kind;
}

function responseText(calEvent: CalendarEvent, field: string): string {
  const value = calEvent.responses?.[field]?.value;
  return typeof value === "string" ? value.trim() : "";
}

/** "+15551234567" → "(555) 123-4567"; anything else is shown as typed. */
export function formatUsPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  const national = digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : digits;
  if (national.length !== 10) return raw;
  return `(${national.slice(0, 3)}) ${national.slice(3, 6)}-${national.slice(6)}`;
}

/** 30 → "30 min", 60 → "1 hr", 90 → "1 hr 30 min", 120 → "2 hr" (the copy's wording). */
export function formatLength(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} hr ${rest} min` : `${hours} hr`;
}

/** Long time zone name, e.g. "Central Standard Time"; the IANA id if Intl does not know it. */
function timeZoneName(timeZone: string, at: Date): string {
  try {
    const part = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "long" })
      .formatToParts(at)
      .find((p) => p.type === "timeZoneName");
    return part?.value || timeZone;
  } catch {
    return timeZone;
  }
}

function formatWhen(startTime: string, timeZone: string): string {
  const start = dayjs(startTime).tz(timeZone);
  return `${start.format("dddd, MMMM D, h:mm A")} (${timeZoneName(timeZone, start.toDate())})`;
}

export type AimAdvisorEmailDetails = {
  kind: AimAdvisorEmailKind;
  leadName: string;
  /** "Annuity Evaluation" or "Follow-up", the meeting name advisors know. */
  meetingName: string;
  advisorWhen: string;
  /** Empty when the lead's time zone equals the advisor's: the copy's second line would repeat. */
  leadWhen: string;
  lengthLabel: string;
  phone: string;
  videoUrl: string;
  retirementChallenge: string;
  /** Cancellation reason typed by whoever canceled. Not shown on reschedules (not in the copy). */
  reason: string;
  /** Name (or email when unknown) of whoever rescheduled or canceled; empty when cal did not say. */
  changedBy: string;
  /** Old start in the advisor's zone on a reschedule; empty when cal did not pass it. */
  previousWhen: string;
};

/** Resolves an email to the organizer's or an attendee's name, so the advisor reads a name. */
function nameForEmail(calEvent: CalendarEvent, email: string | null | undefined): string {
  if (!email) return "";
  const people = [calEvent.organizer, ...calEvent.attendees];
  const match = people.find((person) => person.email?.toLowerCase() === email.toLowerCase());
  return match?.name || email;
}

export function getAimAdvisorEmailDetails(
  calEvent: CalendarEvent,
  kind: AimAdvisorEmailKind,
  advisorTimeZone: string
): AimAdvisorEmailDetails {
  const lead = calEvent.attendees[0];
  const leadTimeZone = lead?.timeZone || advisorTimeZone;
  const minutes = Math.round(dayjs(calEvent.endTime).diff(dayjs(calEvent.startTime), "minute", true));
  const phone = responseText(calEvent, PHONE_FIELD) || lead?.phoneNumber || "";

  return {
    kind,
    leadName: lead?.name || responseText(calEvent, "name") || "your lead",
    meetingName: kind === "first" ? "Annuity Evaluation" : "Follow-up",
    advisorWhen: formatWhen(calEvent.startTime, advisorTimeZone),
    leadWhen: leadTimeZone === advisorTimeZone ? "" : formatWhen(calEvent.startTime, leadTimeZone),
    lengthLabel: formatLength(minutes),
    phone: phone ? formatUsPhone(phone) : "",
    videoUrl: getVideoCallUrlFromCalEvent(calEvent),
    retirementChallenge: kind === "first" ? responseText(calEvent, RETIREMENT_CHALLENGE_FIELD) : "",
    reason: (calEvent.cancellationReason || "").replace("$RCH$", "").trim(),
    changedBy: nameForEmail(calEvent, calEvent.aimCancelledBy || calEvent.rescheduledBy),
    previousWhen: calEvent.aimPreviousStartTime ? formatWhen(calEvent.aimPreviousStartTime, advisorTimeZone) : "",
  };
}

export function getAimAdvisorEmailTitle(kind: AimAdvisorEmailKind, variant: AimAdvisorEmailVariant): string {
  if (variant === "rescheduled") return kind === "first" ? "Meeting rescheduled" : "Follow-up rescheduled";
  if (variant === "cancelled") return kind === "first" ? "Meeting canceled" : "Follow-up canceled";
  return kind === "first" ? "New meeting booked" : "New follow-up meeting booked";
}

/** Label of the "by" line: "Rescheduled by:" / "Canceled by:". */
export function getAimChangedByLabel(variant: AimAdvisorEmailVariant): string {
  return variant === "cancelled" ? "Canceled by:" : "Rescheduled by:";
}

/** Label of the time block: "When:" / "New time:" / "Was scheduled for:". */
export function getAimWhenLabel(variant: AimAdvisorEmailVariant): string {
  if (variant === "rescheduled") return "New time:";
  if (variant === "cancelled") return "Was scheduled for:";
  return "When:";
}

/**
 * "New meeting booked: Jane Doe, Monday, December 15 at 10:30 AM" (advisor's time zone);
 * reschedules read "..., now Monday, ...".
 */
export function getAimAdvisorEmailSubject(
  calEvent: CalendarEvent,
  details: AimAdvisorEmailDetails,
  variant: AimAdvisorEmailVariant,
  advisorTimeZone: string
): string {
  const lead = details.leadName;
  const when = dayjs(calEvent.startTime).tz(advisorTimeZone).format("dddd, MMMM D [at] h:mm A");
  const prefix =
    variant === "scheduled"
      ? details.kind === "first"
        ? "New meeting booked"
        : "New follow-up booked"
      : getAimAdvisorEmailTitle(details.kind, variant);
  return `${prefix}: ${lead}, ${variant === "rescheduled" ? "now " : ""}${when}`;
}

/** Plain-text part of the email: same content and order as the HTML. */
export function getAimAdvisorEmailText(
  details: AimAdvisorEmailDetails,
  variant: AimAdvisorEmailVariant,
  manageLinks: { reschedule?: string; cancel?: string }
): string {
  const isCancelled = variant === "cancelled";
  const lines: string[] = [getAimAdvisorEmailTitle(details.kind, variant), ""];
  lines.push(`${details.meetingName} with ${details.leadName}`, "");

  if (variant !== "scheduled" && details.changedBy) lines.push(`${getAimChangedByLabel(variant)} ${details.changedBy}`);
  if (isCancelled && details.reason) lines.push(`Reason: ${details.reason}`);
  if (variant !== "scheduled" && (details.changedBy || (isCancelled && details.reason))) lines.push("");

  lines.push(getAimWhenLabel(variant));
  lines.push(
    details.kind === "follow-up"
      ? `Your time: ${details.advisorWhen} · ${details.lengthLabel}`
      : `Your time: ${details.advisorWhen}`
  );
  if (details.leadWhen) lines.push(`Lead's time: ${details.leadWhen}`);
  if (variant === "rescheduled" && details.previousWhen) lines.push(`Was: ${details.previousWhen}`);
  lines.push("");

  const phoneLine = details.phone
    ? details.kind === "first" || isCancelled
      ? `Best number to call your lead: ${details.phone}`
      : `Lead's phone (backup): ${details.phone}`
    : "";
  const videoLine =
    details.videoUrl && !isCancelled
      ? details.kind === "first"
        ? `Zoom/Google Meet link (if needed): ${details.videoUrl}`
        : `Join the meeting: ${details.videoUrl}`
      : "";
  const contactLines = details.kind === "first" || isCancelled ? [phoneLine, videoLine] : [videoLine, phoneLine];
  lines.push(...contactLines.filter(Boolean));

  if (details.retirementChallenge) {
    lines.push("", "Lead's biggest retirement challenge:", details.retirementChallenge);
  }
  lines.push("");

  if (!isCancelled && (manageLinks.reschedule || manageLinks.cancel)) {
    lines.push("Need to make a change?");
    if (manageLinks.reschedule) lines.push(`Reschedule: ${manageLinks.reschedule}`);
    if (manageLinks.cancel) lines.push(`Cancel: ${manageLinks.cancel}`);
    lines.push("");
  }

  lines.push(`Questions? Reply to this email or reach us at ${AIM_SUPPORT_EMAIL}`);
  return lines.join("\n");
}
