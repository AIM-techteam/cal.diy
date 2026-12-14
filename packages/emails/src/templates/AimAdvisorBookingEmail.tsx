import type { CalendarEvent, Person } from "@calcom/types/Calendar";

import {
  AIM_SUPPORT_EMAIL,
  type AimAdvisorEmailKind,
  type AimAdvisorEmailVariant,
  getAimAdvisorEmailDetails,
  getAimAdvisorEmailSubject,
  getAimAdvisorEmailTitle,
} from "../../lib/aimAdvisorEmail";
import { BaseEmailHtml } from "../components/BaseEmailHtml";
import { Info } from "../components/Info";
import { ManageLink } from "../components/ManageLink";

/**
 * AIM: the advisor's email for a new, rescheduled or cancelled booking on `annuity-evaluation` or
 * `follow-up`. Content and order come from ops' copy (see lib/aimAdvisorEmail.ts). Compared with
 * cal's stock organizer email it drops "We emailed you and the other attendees", the event
 * description (lead-facing text), the attendee list, the Apps Status block and every cal mention.
 */
export const AimAdvisorBookingEmail = (props: {
  calEvent: CalendarEvent;
  /** The advisor (organizer): ManageLink needs it to build the organizer's reschedule/cancel links. */
  advisor: Person;
  kind: AimAdvisorEmailKind;
  variant: AimAdvisorEmailVariant;
  advisorTimeZone: string;
}) => {
  const { calEvent, kind, variant, advisorTimeZone } = props;
  const details = getAimAdvisorEmailDetails(calEvent, kind, advisorTimeZone);
  const headerType =
    variant === "cancelled" ? "xCircle" : variant === "rescheduled" ? "calendarCircle" : "checkCircle";
  const isCancelled = variant === "cancelled";

  const yourTime = kind === "follow-up" ? `${details.advisorWhen} · ${details.lengthLabel}` : details.advisorWhen;
  const when = details.leadWhen
    ? `Your time: ${yourTime}\nLead's time: ${details.leadWhen}`
    : `Your time: ${yourTime}`;

  const phoneRow = (
    <Info
      label={kind === "first" ? "Best number to call your lead:" : "Lead's phone (backup):"}
      description={details.phone}
      withSpacer
    />
  );
  const videoRow = (
    <Info
      label={kind === "first" ? "Zoom/Google Meet link (if needed):" : "Join the meeting:"}
      description={details.videoUrl ? <a href={details.videoUrl}>{details.videoUrl}</a> : ""}
      withSpacer
    />
  );

  return (
    <BaseEmailHtml
      headerType={headerType}
      subject={getAimAdvisorEmailSubject(calEvent, details, variant, advisorTimeZone)}
      title={getAimAdvisorEmailTitle(kind, variant)}
      subtitle={`${details.meetingName} with ${details.leadName}`}
      callToAction={
        isCancelled ? null : (
          <>
            <ManageLink attendee={props.advisor} calEvent={calEvent} />
            <SupportLine />
          </>
        )
      }>
      {details.reason && <Info label="Reason:" description={details.reason} withSpacer />}
      <Info label="When:" description={when} withSpacer lineThrough={isCancelled} />
      {!isCancelled && kind === "first" && (
        <>
          {phoneRow}
          {videoRow}
        </>
      )}
      {!isCancelled && kind === "follow-up" && (
        <>
          {videoRow}
          {phoneRow}
        </>
      )}
      {!isCancelled && (
        <Info label="Lead's biggest retirement challenge:" description={details.retirementChallenge} withSpacer />
      )}
      {isCancelled && <SupportLine />}
    </BaseEmailHtml>
  );
};

const SupportLine = () => (
  <p
    style={{
      fontFamily: "Roboto, Helvetica, sans-serif",
      fontSize: "14px",
      lineHeight: "22px",
      color: "#4B5563",
      textAlign: "center",
      margin: "16px 0 0",
    }}>
    Questions? Reply to this email or reach us at{" "}
    <a href={`mailto:${AIM_SUPPORT_EMAIL}`} style={{ color: "#374151", textDecoration: "underline" }}>
      {AIM_SUPPORT_EMAIL}
    </a>
  </p>
);
