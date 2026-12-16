/**
 * Exclusive upper bound for an `endDate` filter (use with `date < bound`).
 * A bare "YYYY-MM-DD" covers that whole day (UTC); a full timestamp is inclusive.
 */
export function endDateExclusive(value: string): Date {
  const bound = new Date(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    bound.setUTCDate(bound.getUTCDate() + 1);
  } else {
    bound.setTime(bound.getTime() + 1);
  }
  return bound;
}

/**
 * Parses a duration string (e.g., '1h', '30d', '15m') into milliseconds.
 * Defaults to 30 days if invalid.
 */
export function parseDurationToMs(durationStr: string): number {
  const match = durationStr.match(/^(\d+)([smhd])$/);
  if (!match) return 30 * 24 * 60 * 60 * 1000;

  const value = parseInt(match[1], 10);
  const unit = match[2];

  switch (unit) {
    case 's':
      return value * 1000;
    case 'm':
      return value * 60 * 1000;
    case 'h':
      return value * 60 * 60 * 1000;
    case 'd':
      return value * 24 * 60 * 60 * 1000;
    default:
      return value * 1000;
  }
}
