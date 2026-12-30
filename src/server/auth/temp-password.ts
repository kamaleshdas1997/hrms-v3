import { randomInt } from "node:crypto";

const HOURS_72 = 72 * 60 * 60 * 1000;

// No look-alike characters, because people may read these aloud or retype them.
const SETS = ["abcdefghijkmnpqrstuvwxyz", "ABCDEFGHJKLMNPQRSTUVWXYZ", "23456789", "!@#%+="];

export function newTempPassword(length = 16) {
  const pick = (set: string) => set[randomInt(set.length)];
  const chars = SETS.map(pick);
  while (chars.length < length) chars.push(pick(SETS.join("")));
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

export const tempPasswordExpiry = (now = new Date()) => new Date(now.getTime() + HOURS_72);

export const issuedAt = (expiresAt: Date) => new Date(expiresAt.getTime() - HOURS_72);

const CLOCK_SKEW = 60 * 1000;

/**
 * True if the session began before the one-time password was issued. Such a session must
 * not be able to choose the new password, because a reset is meant to shut it out.
 */
export function isSessionOlderThan(
  tempPasswordIssuedAt: Date,
  amr: { method: string; timestamp: number }[] | undefined,
) {
  const logins = (amr ?? []).filter((a) => a.method === "password").map((a) => a.timestamp * 1000);
  return Math.max(0, ...logins) < tempPasswordIssuedAt.getTime() - CLOCK_SKEW;
}
