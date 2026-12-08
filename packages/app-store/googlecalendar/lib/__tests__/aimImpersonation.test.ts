import { createHash } from "node:crypto";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getAccessToken = vi.fn();
const jwtOptions: unknown[] = [];

vi.mock("googleapis-common", () => ({
  JWT: class {
    constructor(options: unknown) {
      jwtOptions.push(options);
    }
    getAccessToken = getAccessToken;
  },
}));

import {
  getAimImpersonationClient,
  getAimImpersonationEmail,
  resetAimImpersonationCache,
} from "../aimImpersonation";

const SHARED_TOKEN = "shared-refresh-token";
const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

function writeKeyFile() {
  const dir = mkdtempSync(join(tmpdir(), "aim-sa-"));
  const path = join(dir, "key.json");
  writeFileSync(path, JSON.stringify({ client_email: "sa@project.iam.gserviceaccount.com", private_key: "pk" }));
  return path;
}

const sharedCopy = (email: string) => ({
  key: { refresh_token: SHARED_TOKEN, access_token: "x" },
  user: { email },
});

describe("AIM service-account impersonation", () => {
  beforeEach(() => {
    resetAimImpersonationCache();
    getAccessToken.mockReset();
    jwtOptions.length = 0;
    vi.stubEnv("AIM_CALENDAR_SA_KEY_FILE", writeKeyFile());
    vi.stubEnv("AIM_SHARED_GOOGLE_REFRESH_SHA256", sha256(SHARED_TOKEN));
    vi.stubEnv("AIM_IMPERSONATION_DOMAIN", "");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("impersonates the owner of a shared copy in the AG domain", () => {
    expect(getAimImpersonationEmail(sharedCopy("Advisor@AnnuityGator.com"))).toBe("advisor@annuitygator.com");
  });

  it("leaves an account the user connected themselves alone", () => {
    const own = { key: { refresh_token: "their-own-token" }, user: { email: "advisor@annuitygator.com" } };
    expect(getAimImpersonationEmail(own)).toBeNull();
  });

  it("leaves users outside the impersonation domain alone", () => {
    expect(getAimImpersonationEmail(sharedCopy("staff@advisorinternetmarketing.com"))).toBeNull();
  });

  it("is off when either env var is missing", () => {
    vi.stubEnv("AIM_SHARED_GOOGLE_REFRESH_SHA256", "");
    expect(getAimImpersonationEmail(sharedCopy("advisor@annuitygator.com"))).toBeNull();
    vi.stubEnv("AIM_SHARED_GOOGLE_REFRESH_SHA256", sha256(SHARED_TOKEN));
    vi.stubEnv("AIM_CALENDAR_SA_KEY_FILE", "");
    expect(getAimImpersonationEmail(sharedCopy("advisor@annuitygator.com"))).toBeNull();
  });

  it("ignores credentials without a refresh token", () => {
    expect(getAimImpersonationEmail({ key: {}, user: { email: "advisor@annuitygator.com" } })).toBeNull();
    expect(getAimImpersonationEmail({ key: null, user: { email: "advisor@annuitygator.com" } })).toBeNull();
  });

  it("builds a calendar-scoped JWT for the user and reuses it", async () => {
    getAccessToken.mockResolvedValue({ token: "t" });
    const first = await getAimImpersonationClient(sharedCopy("advisor@annuitygator.com"));
    const second = await getAimImpersonationClient(sharedCopy("advisor@annuitygator.com"));
    expect(first).not.toBeNull();
    expect(second).toBe(first);
    expect(jwtOptions).toEqual([
      {
        email: "sa@project.iam.gserviceaccount.com",
        key: "pk",
        scopes: ["https://www.googleapis.com/auth/calendar"],
        subject: "advisor@annuitygator.com",
      },
    ]);
  });

  it("falls back to OAuth when Google refuses, and does not retry right away", async () => {
    getAccessToken.mockRejectedValue(new Error("unauthorized_client"));
    expect(await getAimImpersonationClient(sharedCopy("advisor@annuitygator.com"))).toBeNull();
    expect(await getAimImpersonationClient(sharedCopy("advisor@annuitygator.com"))).toBeNull();
    expect(getAccessToken).toHaveBeenCalledTimes(1);
  });

  it("falls back to OAuth when the key file is unreadable", async () => {
    vi.stubEnv("AIM_CALENDAR_SA_KEY_FILE", "/nonexistent/key.json");
    expect(await getAimImpersonationClient(sharedCopy("advisor@annuitygator.com"))).toBeNull();
  });
});
