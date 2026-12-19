import { Column, Entity, Index, JoinColumn, ManyToOne, OneToMany } from 'typeorm';
import { SharedFundStatus } from '../../common/enums/shared-fund-status.enum';
import { AccountEntity } from './account.entity';
import { BaseEntity } from './base.entity';
import { FundEntity } from './fund.entity';
import { ProfileEntity } from './profile.entity';
import { SharedFundContributionEntity } from './shared-fund-contribution.entity';

@Entity('shared_funds')
export class SharedFundEntity extends BaseEntity {
  @Index()
  @Column({ name: 'creator_profile_id', type: 'uuid' })
  creatorProfileId: string;

  @ManyToOne(() => ProfileEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'creator_profile_id' })
  creatorProfile: ProfileEntity;

  @Index()
  @Column({ name: 'fund_id', type: 'uuid', nullable: true })
  fundId?: string | null;

  @ManyToOne(() => FundEntity, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'fund_id' })
  fund?: FundEntity | null;

  @Index()
  @Column({ name: 'default_account_id', type: 'uuid', nullable: true })
  defaultAccountId?: string | null;

  @ManyToOne(() => AccountEntity, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'default_account_id' })
  defaultAccount?: AccountEntity | null;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  icon?: string | null;

  @Column({ type: 'varchar', length: 30, nullable: true })
  color?: string | null;

  @Column({ name: 'target_amount', type: 'decimal', precision: 15, scale: 3, nullable: true })
  targetAmount?: number | null;

  @Column({ name: 'is_refundable', type: 'boolean', default: true })
  isRefundable: boolean;

  @Column({ name: 'allow_withdrawals', type: 'boolean', default: true })
  allowWithdrawals: boolean;

  @Column({ type: 'enum', enum: SharedFundStatus, default: SharedFundStatus.DRAFT })
  status: SharedFundStatus;

  @Column({ name: 'sync_status', type: 'varchar', length: 30, default: 'synced' })
  syncStatus: string;

  @Column({ name: 'archived_at', type: 'timestamp with time zone', nullable: true })
  archivedAt?: Date | null;

  @OneToMany(
    () => SharedFundContributionEntity,
    (contribution) => contribution.sharedFund,
  )
  contributions: SharedFundContributionEntity[];

  currentBalance?: number;
  totalCollected?: number;
  totalWithdrawn?: number;
  totalRefunded?: number;
  contributorCount?: number;
}
