import { createHmac, timingSafeEqual } from 'node:crypto';

/** How long one PIN entry keeps a profile unlocked on a device. */
export const PROFILE_UNLOCK_TTL_MS = 12 * 60 * 60 * 1000;

/**
 * Unlock token `<expiresAtMs>.<hmac>`. Bound to user, login session, profile and the current
 * PIN hash, so it dies on logout, on another device, and when the PIN changes.
 */
const sign = (secret: string, parts: string[]) =>
  createHmac('sha256', secret).update(parts.join(':')).digest('hex');

export function signProfileUnlock(
  secret: string,
  userId: string,
  sessionId: string | undefined,
  profileId: string,
  pinHash: string,
): string {
  const exp = String(Date.now() + PROFILE_UNLOCK_TTL_MS);
  return `${exp}.${sign(secret, [userId, sessionId ?? '', profileId, pinHash, exp])}`;
}

export function isProfileUnlockValid(
  token: string | undefined,
  secret: string,
  userId: string,
  sessionId: string | undefined,
  profileId: string,
  pinHash: string,
): boolean {
  const [exp, mac] = (token ?? '').split('.');
  if (!exp || !mac || !(Number(exp) > Date.now())) return false;
  const expected = Buffer.from(sign(secret, [userId, sessionId ?? '', profileId, pinHash, exp]));
  const given = Buffer.from(mac);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
