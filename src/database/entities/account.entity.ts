import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { AccountType } from '../../common/enums/account-type.enum';
import { BaseEntity } from './base.entity';
import { ProfileEntity } from './profile.entity';

@Entity('accounts')
export class AccountEntity extends BaseEntity {
  @Index()
  @Column({ name: 'profile_id', type: 'uuid' })
  profileId: string;

  @ManyToOne(() => ProfileEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'profile_id' })
  profile: ProfileEntity;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'enum', enum: AccountType })
  type: AccountType;

  @Column({ type: 'varchar', length: 10 })
  currency: string;

  @Column({ name: 'account_number', type: 'varchar', length: 100, nullable: true })
  accountNumber?: string | null;

  @Column({ name: 'institution_name', type: 'varchar', length: 100, nullable: true })
  institutionName?: string | null;

  @Column({ name: 'is_default', type: 'boolean', default: false })
  isDefault: boolean;

  @Column({ type: 'varchar', length: 100, nullable: true })
  icon?: string | null;

  @Column({ type: 'varchar', length: 30, nullable: true })
  color?: string | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @Column({ name: 'sync_status', type: 'varchar', length: 30, default: 'synced' })
  syncStatus: string;

  @Column({ name: 'archived_at', type: 'timestamp with time zone', nullable: true })
  archivedAt?: Date | null;

  currentBalance?: number;

  /** Part of currentBalance set aside in funds (computed on reads, not stored). */
  allocatedBalance?: number;
}
