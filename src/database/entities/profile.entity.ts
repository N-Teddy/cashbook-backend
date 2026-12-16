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

  @Column({ name: 'pin_hash', type: 'varchar', nullable: true })
  pinHash?: string | null;
}
