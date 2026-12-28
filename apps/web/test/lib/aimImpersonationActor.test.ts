/**
 * AIM: the two endpoints the browser calls to cancel and to reschedule must record the admin, not the
 * impersonated advisor. Tests the wiring; the rule itself is in aimBookingActor.test.ts.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  session: vi.fn(),
  cancel: vi.fn(),
  createBooking: vi.fn(),
  findUnique: vi.fn(),
}));

vi.mock("@calcom/prisma", () => ({
  prisma: { user: { findUnique: mocks.findUnique } },
  default: { user: { findUnique: mocks.findUnique } },
}));
vi.mock("@calcom/features/auth/lib/getServerSession", () => ({ getServerSession: mocks.session }));
vi.mock("@calcom/features/bookings/lib/handleCancelBooking", () => ({ default: mocks.cancel }));
vi.mock("@calcom/features/bookings/di/RegularBookingService.container", () => ({
  getRegularBookingService: () => ({ createBooking: mocks.createBooking }),
}));
vi.mock("@calcom/features/bot-detection", () => ({
  BotDetectionService: class {
    checkBotDetection = vi.fn();
  },
}));
vi.mock("@calcom/features/eventtypes/repositories/eventTypeRepository", () => ({ EventTypeRepository: class {} }));
vi.mock("@calcom/features/flags/features.repository", () => ({ FeaturesRepository: class {} }));
vi.mock("@calcom/lib/checkRateLimitAndThrowError", () => ({ checkRateLimitAndThrowError: vi.fn() }));
vi.mock("@calcom/lib/getIP", () => ({ default: () => "127.0.0.1" }));
vi.mock("@calcom/lib/server/defaultResponder", () => ({ defaultResponder: (handler: unknown) => handler }));
vi.mock("app/api/defaultResponderForAppDir", () => ({ defaultResponderForAppDir: (handler: unknown) => handler }));
vi.mock("next/headers", () => ({ cookies: vi.fn(), headers: vi.fn() }));
vi.mock("@lib/buildLegacyCtx", () => ({ buildLegacyRequest: vi.fn() }));
vi.mock("@calcom/web/lib/validateCsrfToken", () => ({ validateCsrfToken: vi.fn().mockResolvedValue(null) }));

const MARCUS = "marcus@annuitygator.test";
const LINDA = "linda@aim.test";
const impersonating = { user: { id: 30, email: MARCUS, impersonatedBy: { id: 200 } } };
const plain = { user: { id: 30, email: MARCUS } };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.findUnique.mockResolvedValue({ email: LINDA });
  mocks.cancel.mockResolvedValue({ success: true });
  mocks.createBooking.mockResolvedValue({});
});

async function cancel() {
  const { POST } = await import("@calcom/web/app/api/cancel/route");
  const body = { uid: "booking-uid", cancelledBy: MARCUS, csrfToken: "a".repeat(64) };
  await (POST as unknown as (req: unknown) => Promise<unknown>)({ json: async () => body });
  return mocks.cancel.mock.calls[0][0].bookingData.cancelledBy;
}

async function book(body: Record<string, unknown>) {
  const handler = (await import("@calcom/web/pages/api/book/event")).default;
  await (handler as unknown as (req: unknown) => Promise<unknown>)({ headers: {}, body });
  return mocks.createBooking.mock.calls[0][0].bookingData.rescheduledBy;
}

describe("who is recorded while impersonating", () => {
  it("cancel: the admin", async () => {
    mocks.session.mockResolvedValue(impersonating);
    expect(await cancel()).toBe(LINDA);
  });

  it("cancel: the advisor when nobody impersonates", async () => {
    mocks.session.mockResolvedValue(plain);
    expect(await cancel()).toBe(MARCUS);
  });

  it("reschedule: the admin", async () => {
    mocks.session.mockResolvedValue(impersonating);
    expect(await book({ rescheduleUid: "old-uid", rescheduledBy: MARCUS })).toBe(LINDA);
  });

  it("reschedule: the lead, who has no session", async () => {
    mocks.session.mockResolvedValue(null);
    expect(await book({ rescheduleUid: "old-uid", rescheduledBy: "lead@example.com" })).toBe("lead@example.com");
  });

  it("new booking: rescheduledBy stays empty", async () => {
    mocks.session.mockResolvedValue(impersonating);
    expect(await book({})).toBeUndefined();
  });
});
