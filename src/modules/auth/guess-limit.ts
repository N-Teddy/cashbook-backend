import type { ThrottlerOptions } from '@nestjs/throttler';

const WINDOW_MS = 15 * 60_000;

/** The account a request is about: its email, or the caller's address when it names none. */
export function accountOf(req: { ip?: string; body?: { email?: unknown } }): string {
  const email = req.body?.email;
  return typeof email === 'string' && email.trim() ? email.toLowerCase().trim() : String(req.ip);
}

/**
 * Limits for the routes anyone can call (sign in, sign up, codes), each counted per route.
 * shortcut: counts live in this process, move them to a shared store when the API runs on more than one instance.
 */
export const GUESS_LIMITS: ThrottlerOptions[] = [
  // One account, whoever asks: a password cannot be guessed from many addresses either.
  { name: 'account', ttl: WINDOW_MS, limit: 10, getTracker: accountOf },
  // One address, any account. High: a mobile carrier puts many phones behind one address.
  { name: 'address', ttl: WINDOW_MS, limit: 100 },
];
