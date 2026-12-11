/**
 * AIM: per-user service-account impersonation for the shared Google credential.
 *
 * WHAT
 * Every advisor on book.annuitygator.com got a copy of ONE Google credential, the OAuth token of
 * gator@annuitygator.com ("Option C" in the cal-aim repo). That account can only see the
 * calendars that were shared with it, so cal could never see a calendar an advisor had shared
 * with their own @annuitygator.com account (Google sharing is not transitive).
 *
 * When this module is configured, a credential that is a copy of that shared token, owned by a
 * user whose email is in the impersonation domain, is authenticated with the domain-wide
 * delegation service account instead, impersonating the user's own email. cal then sees exactly
 * what the advisor sees in their own Google Calendar list, without the advisor connecting anything.
 *
 * WHY THIS SHAPE
 * - cal's native delegation credential feature is stubbed in this community edition, so this does
 *   not go through DelegationCredential and never writes to the database: the shared token stays
 *   untouched in every Credential row, which makes rollback "unset the env vars".
 * - A shared copy is recognised by the SHA-256 of its refresh token (AIM_SHARED_GOOGLE_REFRESH_SHA256),
 *   so new advisors whose credential is copied from gator are covered automatically, and an account
 *   a user connected themselves (a different token) is never impersonated.
 * - If impersonation fails for a user (suspended account, scope revoked) the caller falls back to the
 *   shared OAuth token, which is the pre-change behaviour. Failures are remembered for a few minutes so
 *   a broken user does not cost a token round-trip on every availability query.
 *
 * ENV
 *   AIM_CALENDAR_SA_KEY_FILE          path to the service account JSON key (same key as the Gmail sender)
 *   AIM_SHARED_GOOGLE_REFRESH_SHA256  hex SHA-256 of the shared credential's refresh_token
 *   AIM_IMPERSONATION_DOMAIN          optional, default "annuitygator.com"
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

import { JWT } from "googleapis-common";

import logger from "@calcom/lib/logger";

const log = logger.getSubLogger({ prefix: ["app-store/googlecalendar/lib/aimImpersonation"] });

const CALENDAR_SCOPE = "https://www.googleapis.com/auth/calendar";
const FAILURE_TTL_MS = 10 * 60 * 1000;

type ServiceAccountKey = { client_email: string; private_key: string };
type CredentialLike = { key?: unknown; user?: { email?: string | null } | null };

let cachedKey: { path: string; key: ServiceAccountKey } | null = null;
const clients = new Map<string, JWT>();
const failures = new Map<string, number>();

function readServiceAccountKey(path: string): ServiceAccountKey | null {
  if (cachedKey?.path === path) return cachedKey.key;
  try {
    const parsed = JSON.parse(readFileSync(path, "utf8"));
    if (!parsed.client_email || !parsed.private_key) throw new Error("missing client_email/private_key");
    cachedKey = { path, key: { client_email: parsed.client_email, private_key: parsed.private_key } };
    return cachedKey.key;
  } catch (error) {
    log.error("Cannot read service account key, impersonation disabled", String(error));
    return null;
  }
}

/**
 * Returns the email to impersonate for this credential, or null when the credential must keep
 * using its own OAuth token. Pure apart from env reads, so it is cheap to call on every request.
 */
export function getAimImpersonationEmail(credential: CredentialLike): string | null {
  const keyFile = process.env.AIM_CALENDAR_SA_KEY_FILE;
  const sharedHash = process.env.AIM_SHARED_GOOGLE_REFRESH_SHA256?.trim().toLowerCase();
  if (!keyFile || !sharedHash) return null;

  const email = credential.user?.email?.trim().toLowerCase();
  const domain = (process.env.AIM_IMPERSONATION_DOMAIN || "annuitygator.com").toLowerCase();
  if (!email || !email.endsWith(`@${domain}`)) return null;

  const key = credential.key as { refresh_token?: unknown } | null | undefined;
  const refreshToken = key && typeof key === "object" ? key.refresh_token : undefined;
  if (typeof refreshToken !== "string" || !refreshToken) return null;

  const hash = createHash("sha256").update(refreshToken).digest("hex");
  return hash === sharedHash ? email : null;
}

/**
 * Returns an authorized JWT client impersonating the credential's user, or null to signal
 * "use the credential's own OAuth token". Never throws.
 */
export async function getAimImpersonationClient(credential: CredentialLike): Promise<JWT | null> {
  const email = getAimImpersonationEmail(credential);
  if (!email) return null;

  const failedAt = failures.get(email);
  if (failedAt && Date.now() - failedAt < FAILURE_TTL_MS) return null;

  const saKey = readServiceAccountKey(process.env.AIM_CALENDAR_SA_KEY_FILE as string);
  if (!saKey) return null;

  let client = clients.get(email);
  if (!client) {
    client = new JWT({
      email: saKey.client_email,
      key: saKey.private_key,
      scopes: [CALENDAR_SCOPE],
      subject: email,
    });
    clients.set(email, client);
  }

  try {
    // getAccessToken() reuses the cached token until it is about to expire, then refreshes it.
    await client.getAccessToken();
    failures.delete(email);
    return client;
  } catch (error) {
    clients.delete(email);
    failures.set(email, Date.now());
    log.warn(`Impersonation failed for ${email}, falling back to the shared OAuth token`, String(error));
    return null;
  }
}

/** Test helper: clears the module caches. */
export function resetAimImpersonationCache() {
  cachedKey = null;
  clients.clear();
  failures.clear();
}
