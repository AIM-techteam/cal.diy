/** AIM: what a lead reads instead of the email of a staff member who touched their booking. */
export const AIM_PUBLIC_STAFF_LABEL = "Annuity Gator Support";

/**
 * AIM: the "Canceled by" / "Rescheduled by" value a LEAD may see.
 *
 * What: emails of people on the booking (`knownEmails`: host and attendees) are returned as they
 * are; any other email becomes "Annuity Gator Support".
 *
 * Why: bookings record the real staff member, often an @advisorinternetmarketing.com address. AIM is
 * the company behind the scenes; leads only know Annuity Gator, so that address must not reach the
 * public booking page or the lead's emails. Pure module: used by the web app and the email templates.
 */
export function getPublicActorLabel<T extends string | null | undefined>(
  actorEmail: T,
  knownEmails: (string | null | undefined)[]
): string | T {
  if (!actorEmail) return actorEmail;
  const actor = actorEmail.toLowerCase();
  return knownEmails.some((email) => email?.toLowerCase() === actor) ? actorEmail : AIM_PUBLIC_STAFF_LABEL;
}
