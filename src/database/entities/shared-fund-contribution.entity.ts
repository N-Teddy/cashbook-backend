import { Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { SharedFundEntryType } from '../../common/enums/shared-fund-entry-type.enum';
import { AccountEntity } from './account.entity';
import { BaseEntity } from './base.entity';
import { PersonEntity } from './person.entity';
import { ProfileEntity } from './profile.entity';
import { SharedFundEntity } from './shared-fund.entity';

@Entity('shared_fund_contributions')
export class SharedFundContributionEntity extends BaseEntity {
  @Index()
  @Column({ name: 'shared_fund_id', type: 'uuid' })
  sharedFundId: string;

  @ManyToOne(
    () => SharedFundEntity,
    (sf) => sf.contributions,
    { onDelete: 'CASCADE' },
  )
  @JoinColumn({ name: 'shared_fund_id' })
  sharedFund: Relation<SharedFundEntity>;

  @Index()
  @Column({ name: 'person_id', type: 'uuid', nullable: true })
  personId?: string | null;

  @ManyToOne(() => PersonEntity, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'person_id' })
  person?: PersonEntity | null;

  @Index()
  @Column({ name: 'contributor_profile_id', type: 'uuid', nullable: true })
  contributorProfileId?: string | null;

  @ManyToOne(() => ProfileEntity, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'contributor_profile_id' })
  contributorProfile?: ProfileEntity | null;

  @Column({ name: 'temp_contributor_name', type: 'varchar', length: 100, nullable: true })
  tempContributorName?: string | null;

  @Column({
    type: 'enum',
    enum: SharedFundEntryType,
    default: SharedFundEntryType.CONTRIBUTION,
  })
  type: SharedFundEntryType;

  @Index()
  @Column({ name: 'account_id', type: 'uuid', nullable: true })
  accountId?: string | null;

  @ManyToOne(() => AccountEntity, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'account_id' })
  account?: AccountEntity | null;

  // Unique: a contribution can be refunded at most once (NULLs don't collide in Postgres).
  @Index({ unique: true })
  @Column({ name: 'refunded_contribution_id', type: 'uuid', nullable: true })
  refundedContributionId?: string | null;

  @Column({ type: 'decimal', precision: 15, scale: 3 })
  amount: number;

  @Column({ type: 'varchar', length: 10 })
  currency: string;

  @Column({ type: 'text', nullable: true })
  note?: string | null;

  /** Withdrawals: what the money was used for. */
  @Column({ type: 'varchar', length: 200, nullable: true })
  purpose?: string | null;

  /** Withdrawals: handed to a beneficiary (person fields) rather than spent. */
  @Column({ type: 'boolean', default: false })
  handoff: boolean;

  @Column({ name: 'sync_status', type: 'varchar', length: 30, default: 'synced' })
  syncStatus: string;
}
