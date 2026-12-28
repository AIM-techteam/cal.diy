import { beforeEach, describe, expect, it, vi } from "vitest";

const findUnique = vi.hoisted(() => vi.fn());
vi.mock("@calcom/prisma", () => ({ prisma: { user: { findUnique } }, default: { user: { findUnique } } }));

import { resolveBookingActorEmail } from "./aimBookingActor";

describe("resolveBookingActorEmail", () => {
  beforeEach(() => findUnique.mockReset());

  it("records the admin while impersonating, whatever the browser claims", async () => {
    findUnique.mockResolvedValue({ email: "linda@aim.test" });
    await expect(resolveBookingActorEmail({ impersonatedBy: { id: 200 } }, "marcus@ag.test")).resolves.toBe(
      "linda@aim.test"
    );
    expect(findUnique).toHaveBeenCalledWith({ where: { id: 200 }, select: { email: true } });
  });

  it("leaves everyone else alone and does not query", async () => {
    await expect(resolveBookingActorEmail({}, "matt@ag.test")).resolves.toBe("matt@ag.test");
    await expect(resolveBookingActorEmail(null, "lead@example.com")).resolves.toBe("lead@example.com");
    await expect(resolveBookingActorEmail(undefined, undefined)).resolves.toBeUndefined();
    expect(findUnique).not.toHaveBeenCalled();
  });

  it("falls back to the claimed email when the admin no longer exists", async () => {
    findUnique.mockResolvedValue(null);
    await expect(resolveBookingActorEmail({ impersonatedBy: { id: 200 } }, "marcus@ag.test")).resolves.toBe(
      "marcus@ag.test"
    );
  });
});
