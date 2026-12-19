import { Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { BaseEntity } from './base.entity';
import { UserEntity } from './user.entity';

@Entity('profiles')
export class ProfileEntity extends BaseEntity {
  @Index()
  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @ManyToOne(
    () => UserEntity,
    (user) => user.profiles,
    { onDelete: 'CASCADE' },
  )
  @JoinColumn({ name: 'user_id' })
  user: Relation<UserEntity>;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ name: 'avatar_url', type: 'varchar', nullable: true })
  avatarUrl?: string | null;

  @Column({ type: 'varchar', length: 10 })
  country: string;

  @Column({ type: 'varchar', length: 10 })
  currency: string;

  @Column({ name: 'is_default', type: 'boolean', default: false })
  isDefault: boolean;

  @Column({ name: 'is_lock_enabled', type: 'boolean', default: false })
  isLockEnabled: boolean;

  @Column({ name: 'is_biometric_enabled', type: 'boolean', default: false })
  isBiometricEnabled: boolean;

  /** Never selected by default: load it explicitly with addSelect('profile.pinHash'). */
  @Column({ name: 'pin_hash', type: 'varchar', nullable: true, select: false })
  pinHash?: string | null;

  @Column({ name: 'pin_failed_attempts', type: 'int', default: 0, select: false })
  pinFailedAttempts?: number;

  /** Default categories hidden in this profile (design: "Hidden defaults"). */
  @Column('text', {
    name: 'hidden_category_slugs',
    array: true,
    default: () => "'{}'",
    select: false,
  })
  hiddenCategorySlugs?: string[];

  @Column('text', { name: 'hidden_tag_slugs', array: true, default: () => "'{}'", select: false })
  hiddenTagSlugs?: string[];

  @Column({
    name: 'pin_locked_until',
    type: 'timestamp with time zone',
    nullable: true,
    select: false,
  })
  pinLockedUntil?: Date | null;
}
