import { expect, test } from "vitest";

import { isSessionOlderThan, issuedAt, newTempPassword, tempPasswordExpiry } from "@/server/auth/temp-password";

test("one-time passwords are long, mixed and different each time", () => {
  const made = Array.from({ length: 200 }, () => newTempPassword());
  expect(new Set(made).size).toBe(200);
  for (const p of made) {
    expect(p).toHaveLength(16);
    for (const kind of [/[a-z]/, /[A-Z]/, /\d/, /[^a-zA-Z0-9]/]) expect(p).toMatch(kind);
  }
});

test("a session from before the reset is refused, a new one is accepted", () => {
  const now = new Date("2026-01-10T12:00:00Z");
  const issued = issuedAt(tempPasswordExpiry(now));
  expect(issued).toEqual(now);
  const login = (iso: string) => [{ method: "password", timestamp: Date.parse(iso) / 1000 }];
  expect(isSessionOlderThan(issued, login("2026-01-10T11:00:00Z"))).toBe(true);
  expect(isSessionOlderThan(issued, login("2026-01-10T12:01:00Z"))).toBe(false);
  expect(isSessionOlderThan(issued, undefined)).toBe(true);
});
