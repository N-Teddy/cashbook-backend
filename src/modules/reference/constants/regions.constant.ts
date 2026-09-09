export enum WorldRegion {
  AFRICA = 'AFRICA',
  EUROPE = 'EUROPE',
  NORTH_AMERICA = 'NORTH_AMERICA',
  SOUTH_AMERICA = 'SOUTH_AMERICA',
  ASIA = 'ASIA',
  OCEANIA = 'OCEANIA',
}

/**
 * Active region filter.
 * Currently restricted to Africa.
 * Expanding to other regions simply requires adding them to this array (or setting via APP_ACTIVE_REGIONS env).
 */
export const DEFAULT_ACTIVE_REGIONS: WorldRegion[] = [WorldRegion.AFRICA];
