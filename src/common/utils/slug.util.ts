/**
 * Generates a unique, deterministic slug.
 * Custom items use slugified name concatenated with an identifier (e.g. profile ID).
 */
export function generateSlug(
  name: string,
  identifier: string,
  defaultBase: string = 'item',
): string {
  const baseSlug = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const cleanBase = baseSlug || defaultBase;
  return `${cleanBase}_${identifier}`;
}
