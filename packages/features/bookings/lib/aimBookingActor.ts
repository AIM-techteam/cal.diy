import { prisma } from "@calcom/prisma";

/** The part of a session user this module needs (see getServerSession). */
type SessionUserLike = { impersonatedBy?: { id: number } | null } | null | undefined;

/**
 * AIM: email to record as "who canceled / rescheduled" a booking.
 *
 * What: while an admin impersonates someone, returns the ADMIN's email; otherwise returns
 * `claimedEmail` (what the browser or the caller sent) untouched.
 *
 * Why: the browser only knows the impersonated session, so an appointment Linda canceled while
 * impersonating Marcus was recorded as canceled by Marcus, on another advisor's booking
 * (#tech-support, 2026-12-28). Ops staff stay in impersonation while they multitask, so the fix has
 * to be here and not in "remember to stop impersonating".
 *
 * The impersonator comes from the signed session token, never from the request body, so it cannot be
 * forged. LDS reads this email to choose the Keap tag: any email that is not an attendee's counts as
 * advisor/staff (LDS CalBookingNormalizer::actor).
 */
export async function resolveBookingActorEmail<T extends string | undefined>(
  sessionUser: SessionUserLike,
  claimedEmail: T
): Promise<string | T> {
  const impersonatorId = sessionUser?.impersonatedBy?.id;
  if (!impersonatorId) return claimedEmail;

  const impersonator = await prisma.user.findUnique({
    where: { id: impersonatorId },
    select: { email: true },
  });
  return impersonator?.email ?? claimedEmail;
}
