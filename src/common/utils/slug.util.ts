import { createHash } from 'node:crypto';

/**
 * Generates a unique, deterministic slug.
 * Custom items use slugified name concatenated with an identifier (e.g. profile ID).
 * Accents are folded (é → e). If anything else is dropped (emoji, non-Latin script, punctuation),
 * a short hash of the name is added so different names never share a slug.
 */
export function generateSlug(
  name: string,
  identifier: string,
  defaultBase: string = 'item',
): string {
  const folded = name.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().trim();
  const baseSlug = folded.replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  const lossy = /[^a-z0-9\s_-]/.test(folded);
  const hash = createHash('sha256').update(folded).digest('hex').slice(0, 8);
  const cleanBase = lossy ? `${baseSlug || defaultBase}_${hash}` : baseSlug || defaultBase;
  return `${cleanBase}_${identifier}`;
}
