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
 * The old origin is assembled from parts on purpose. scripts/start.sh rewrites every literal
 * occurrence of the build-time site URL inside the built files to the runtime one, so the old
 * origin written as one string would be turned into the new one in an image built for the old host.
 *
 * Remove this (go back to WEBAPP_URL_FOR_OAUTH) once the Zoom app lists the new host's callback.
 */
const AIM_SITE_URL = "https://book.annuitygator.com";
const AIM_ZOOM_REGISTERED_ORIGIN = ["https://cal", "annuitygator", "com"].join(".");

export function aimZoomRedirectUri(): string {
  const origin = WEBAPP_URL === AIM_SITE_URL ? AIM_ZOOM_REGISTERED_ORIGIN : WEBAPP_URL_FOR_OAUTH;
  return `${origin}/api/integrations/zoomvideo/callback`;
}
