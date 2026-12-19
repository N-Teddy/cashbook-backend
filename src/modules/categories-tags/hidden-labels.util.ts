import { Repository } from 'typeorm';
import { ProfileEntity } from '../../database/entities/profile.entity';

type HiddenColumn = 'hiddenCategorySlugs' | 'hiddenTagSlugs';

/** Default categories or tags this profile chose not to see (they are not selected by default). */
export async function readHidden(
  profiles: Repository<ProfileEntity>,
  profileId: string,
  column: HiddenColumn,
): Promise<string[]> {
  const profile = await profiles
    .createQueryBuilder('profile')
    .select('profile.id')
    .addSelect(`profile.${column}`)
    .where('profile.id = :profileId', { profileId })
    .getOne();
  return profile?.[column] ?? [];
}

export async function setHidden(
  profiles: Repository<ProfileEntity>,
  profileId: string,
  column: HiddenColumn,
  slug: string,
  hidden: boolean,
): Promise<void> {
  const current = await readHidden(profiles, profileId, column);
  const next = hidden ? [...new Set([...current, slug])] : current.filter((s) => s !== slug);
  await profiles.update(profileId, { [column]: next });
}
