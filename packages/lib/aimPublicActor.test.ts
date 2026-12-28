import { describe, expect, it } from "vitest";

import { AIM_PUBLIC_STAFF_LABEL, getPublicActorLabel } from "./aimPublicActor";

const people = ["matt@annuitygator.com", "Lead@Example.com", null];

describe("getPublicActorLabel", () => {
  it("keeps the emails of people on the booking, in any letter case", () => {
    expect(getPublicActorLabel("matt@annuitygator.com", people)).toBe("matt@annuitygator.com");
    expect(getPublicActorLabel("lead@example.com", people)).toBe("lead@example.com");
  });

  it("hides anyone else behind the support label", () => {
    expect(getPublicActorLabel("linda@advisorinternetmarketing.com", people)).toBe(AIM_PUBLIC_STAFF_LABEL);
    expect(getPublicActorLabel("other-advisor@annuitygator.com", people)).toBe(AIM_PUBLIC_STAFF_LABEL);
  });

  it("says nothing when cal recorded nobody", () => {
    expect(getPublicActorLabel(null, people)).toBeNull();
    expect(getPublicActorLabel(undefined, people)).toBeUndefined();
  });
});
