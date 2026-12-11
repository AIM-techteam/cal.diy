import { WEBAPP_URL, WEBAPP_URL_FOR_OAUTH } from "@calcom/lib/constants";

/**
 * AIM: the redirect URI sent to Zoom when an advisor connects their Zoom account.
 *
 * The site moved from cal.annuitygator.com to book.annuitygator.com on 2026-12-11, but the Zoom
 * Marketplace app is registered (redirect URI and OAuth allow list) with the OLD host, and it was
 * in Marketplace review that day: editing the app could send it back through review. Zoom rejects
 * an authorize request whose redirect_uri is not registered, and that happens on Zoom's side, so
 * no redirect of ours can fix it. So on the production site this flow keeps naming the old host.
 *
 * It still works end to end: Zoom sends the browser to the old host's callback URL, the cal-guard
 * worker redirects that page navigation to the same path and query on the new host (cal-aim repo,
 * cloudflare/cal-guard), and callback.ts exchanges the code with this same URI, which is what
 * Zoom requires (the redirect_uri of the token request must equal the one of the authorize request).
 *
 * About scripts/start.sh: it rewrites every literal occurrence of the build-time site URL inside
 * the built files to the runtime one. The two origins below end up as plain literals in the
 * bundle (verified in image aim-a7d07a8900: the minifier folds any attempt to assemble them), so
 * this only holds because images are now built FOR book.annuitygator.com:
 * - built for book, run as book (production): nothing is rewritten, Zoom gets the old host. Correct.
 * - built for book, run as cal (a rollback of .env): "book" is rewritten to "cal" in both the
 *   site URL and AIM_SITE_URL, they still match, Zoom gets the old host. Correct.
 * - built for cal, run as book: the old origin WOULD be rewritten to the new one and Zoom
 *   connect would fail. Do not build this code with the old host as NEXT_PUBLIC_WEBAPP_URL.
 *
 * Remove this (go back to WEBAPP_URL_FOR_OAUTH) once the Zoom app lists the new host's callback.
 */
const AIM_SITE_URL = "https://book.annuitygator.com";
const AIM_ZOOM_REGISTERED_ORIGIN = "https://cal.annuitygator.com";

export function aimZoomRedirectUri(): string {
  const origin = WEBAPP_URL === AIM_SITE_URL ? AIM_ZOOM_REGISTERED_ORIGIN : WEBAPP_URL_FOR_OAUTH;
  return `${origin}/api/integrations/zoomvideo/callback`;
}
