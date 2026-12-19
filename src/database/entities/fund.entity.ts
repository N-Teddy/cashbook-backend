import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { FundType } from '../../common/enums/fund-type.enum';
import { BaseEntity } from './base.entity';
import { ProfileEntity } from './profile.entity';

@Entity('funds')
export class FundEntity extends BaseEntity {
  @Index()
  @Column({ name: 'profile_id', type: 'uuid' })
  profileId: string;

  @ManyToOne(() => ProfileEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'profile_id' })
  profile: ProfileEntity;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'enum', enum: FundType, default: FundType.PERSONAL })
  type: FundType;

  @Column({ type: 'varchar', length: 100, nullable: true })
  icon?: string | null;

  @Column({ type: 'varchar', length: 30, nullable: true })
  color?: string | null;

  @Column({ name: 'is_default', type: 'boolean', default: false })
  isDefault: boolean;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  /** Savings target; both optional. Decimal comes back as a string, like transaction amounts. */
  @Column({ name: 'goal_amount', type: 'decimal', precision: 15, scale: 3, nullable: true })
  goalAmount?: number | null;

  @Column({ name: 'goal_date', type: 'date', nullable: true })
  goalDate?: string | null;

  @Column({ name: 'sync_status', type: 'varchar', length: 30, default: 'synced' })
  syncStatus: string;

  @Column({ name: 'archived_at', type: 'timestamp with time zone', nullable: true })
  archivedAt?: Date | null;

  currentBalance?: number;

  /** Accounts holding part of this fund (list endpoint only). */
  accountCount?: number;
}
