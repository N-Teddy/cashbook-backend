import { Column, Entity, Index, OneToMany } from 'typeorm';
import { BaseEntity } from './base.entity';
import { ProfileEntity } from './profile.entity';
import { RefreshTokenEntity } from './refresh-token.entity';

@Entity('users')
export class UserEntity extends BaseEntity {
  @Index({ unique: true })
  @Column({ type: 'varchar', length: 255, unique: true })
  email: string;

  @Column({ name: 'password_hash', type: 'varchar', nullable: true })
  passwordHash?: string | null;

  @Column({ type: 'simple-array', default: 'email_password' })
  providers: string[];

  @Index({ unique: true, where: '"google_id" IS NOT NULL' })
  @Column({ name: 'google_id', type: 'varchar', nullable: true })
  googleId?: string | null;

  @Index({ unique: true, where: '"apple_id" IS NOT NULL' })
  @Column({ name: 'apple_id', type: 'varchar', nullable: true })
  appleId?: string | null;

  @Column({ name: 'email_verified', type: 'boolean', default: false })
  emailVerified: boolean;

  @Column({ name: 'profile_completed', type: 'boolean', default: false })
  profileCompleted: boolean;

  @Column({ name: 'last_login_at', type: 'timestamp with time zone', nullable: true })
  lastLoginAt?: Date | null;

  @Column({ name: 'token_version', type: 'integer', default: 0 })
  tokenVersion: number;

  /** Not a column: the login session of the current request, set by JwtStrategy. */
  sessionId?: string;

  @OneToMany(
    () => ProfileEntity,
    (profile) => profile.user,
    { cascade: true },
  )
  profiles: ProfileEntity[];

  @OneToMany(
    () => RefreshTokenEntity,
    (token) => token.user,
    { cascade: true },
  )
  refreshTokens: RefreshTokenEntity[];
}
