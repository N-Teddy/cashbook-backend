import { AuthResponse, AuthTokens } from '../../common/interfaces/auth.interface';
import { UserEntity } from '../../database/entities/user.entity';

/** Public shape of a signed-in user, with tokens when they were just issued. */
export function buildAuthResponse(user: UserEntity, tokens?: AuthTokens): AuthResponse {
  const activeProfiles = (user.profiles ?? []).filter((p) => !p.deletedAt);
  const defaultProfile = activeProfiles.find((p) => p.isDefault) || activeProfiles[0];

  return {
    user: {
      id: user.id,
      email: user.email,
      providers: user.providers,
      emailVerified: user.emailVerified,
      profileCompleted: user.profileCompleted,
    },
    ...(tokens && { tokens }),
    hasProfiles: activeProfiles.length > 0,
    defaultProfileId: defaultProfile?.id,
  };
}
