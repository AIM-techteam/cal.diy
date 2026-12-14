import { SchedulingType } from "@calcom/prisma/enums";
import type { CalendarEvent, Person } from "@calcom/types/Calendar";

import { type AimAdvisorEmailVariant, getAimAdvisorEmailKind } from "../../lib/aimAdvisorEmail";
import { AimAdvisorBookingEmail } from "./AimAdvisorBookingEmail";
import { BaseScheduledEmail } from "./BaseScheduledEmail";

export const OrganizerScheduledEmail = (
  props: {
    calEvent: CalendarEvent;
    attendee: Person;
    newSeat?: boolean;
    attendeeCancelled?: boolean;
    teamMember?: Person;
    reassigned?: { name: string | null; email: string; reason?: string; byUser?: string };
    /** AIM: which advisor email this is; OrganizerRescheduledEmail / OrganizerCancelledEmail set it. */
    aimVariant?: AimAdvisorEmailVariant;
  } & Partial<React.ComponentProps<typeof BaseScheduledEmail>>
) => {
  // AIM: advisors' bookings on the two AIM event types get the ops-written layout. Seat changes and
  // reassignments carry information that layout does not show, so they keep cal's stock email.
  const aimKind = getAimAdvisorEmailKind(props.calEvent);
  if (aimKind && !props.newSeat && !props.attendeeCancelled && !props.reassigned && !props.teamMember) {
    return (
      <AimAdvisorBookingEmail
        calEvent={props.calEvent}
        advisor={props.calEvent.organizer}
        kind={aimKind}
        variant={props.aimVariant ?? "scheduled"}
        advisorTimeZone={props.calEvent.organizer.timeZone}
      />
    );
  }

  let subject;
  let title;

  if (props.newSeat) {
    subject = "new_seat_subject";
  } else {
    subject = "confirmed_event_type_subject";
  }

  if (props.calEvent.recurringEvent?.count) {
    title = "new_event_scheduled_recurring";
  } else if (props.newSeat) {
    title = "new_seat_title";
  } else {
    title = "new_event_scheduled";
  }

  const t = props.teamMember?.language.translate || props.calEvent.organizer.language.translate;
  const locale = props.teamMember?.language.locale || props.calEvent.organizer.language.locale;
  const timeFormat = props.teamMember?.timeFormat || props.calEvent.organizer?.timeFormat;

  const isTeamEvent =
    props.calEvent.schedulingType === SchedulingType.ROUND_ROBIN ||
    props.calEvent.schedulingType === SchedulingType.COLLECTIVE;
  const attendee = isTeamEvent && props.teamMember ? props.teamMember : props.attendee;

  return (
    <BaseScheduledEmail
      locale={locale}
      timeZone={props.teamMember?.timeZone || props.calEvent.organizer.timeZone}
      t={t}
      subject={t(subject)}
      title={t(title)}
      // AIM: no "Apps Status" block (Google Calendar ✅, Zoom ✅...) in the advisor's booking
      // emails. It is integration diagnostics, not something advisors act on, and it exposed the
      // cal.diy plumbing in an Annuity Gator email. Upstream passed `includeAppsStatus` here.
      includeAppsStatus={false}
      timeFormat={timeFormat}
      isOrganizer
      subtitle={
        props.subtitle ? (
          props.subtitle
        ) : (
          <>
            {props.attendeeCancelled
              ? t("attendee_no_longer_attending_subtitle", {
                  name: props.attendee.name,
                  interpolation: { escapeValue: false },
                })
              : ""}
          </>
        )
      }
      reassigned={props.reassigned}
      {...props}
      attendee={attendee}
    />
  );
};
