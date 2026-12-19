import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { CollectionStatus } from '../../common/enums/collection-status.enum';
import { BaseEntity } from './base.entity';
import { ProfileEntity } from './profile.entity';

@Entity('collections')
export class CollectionEntity extends BaseEntity {
  @Index()
  @Column({ name: 'profile_id', type: 'uuid' })
  profileId: string;

  @ManyToOne(() => ProfileEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'profile_id' })
  profile: ProfileEntity;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  image?: string | null;

  @Column({ type: 'varchar', length: 30, nullable: true })
  color?: string | null;

  /** Illustrated cover shown when there is no photo (travel, wedding, construction…). */
  @Column({ type: 'varchar', length: 20, nullable: true })
  cover?: string | null;

  @Column({ type: 'enum', enum: CollectionStatus, default: CollectionStatus.ACTIVE })
  status: CollectionStatus;

  @Column({ name: 'is_focus', type: 'boolean', default: false })
  isFocus: boolean;

  /** When Focus Mode ends by itself; null keeps it on until turned off. */
  @Column({ name: 'focus_until', type: 'timestamp with time zone', nullable: true })
  focusUntil?: Date | null;

  @Column({ name: 'start_date', type: 'timestamp with time zone', nullable: true })
  startDate?: Date | null;

  @Column({ name: 'end_date', type: 'timestamp with time zone', nullable: true })
  endDate?: Date | null;

  @Column({ name: 'sync_status', type: 'varchar', length: 30, default: 'pending_insert' })
  syncStatus: string;

  @Column({ name: 'archived_at', type: 'timestamp with time zone', nullable: true })
  archivedAt?: Date | null;

  /** Computed: live transactions in this collection (list only). */
  transactionCount?: number;
  /** Computed: expenses in this collection (list only). */
  spent?: number;
}
