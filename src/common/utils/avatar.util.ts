import { createHash } from 'node:crypto';

/**
 * Address of a drawn avatar, under the API's base URL (see AvatarsController). Phones keep the picture
 * for good: a new drawing style needs a new name in place of `portrait`.
 */
export const avatarPath = (seed: string) => `/avatars/portrait/${seed}.svg`;

/** A name typed for one shared fund has no record of its own: the fund and the name stand for it. */
export const guestSeed = (sharedFundId: string, name: string) =>
  createHash('sha256')
    .update(`${sharedFundId}:${name.trim().toLowerCase()}`)
    .digest('hex')
    .slice(0, 32);
