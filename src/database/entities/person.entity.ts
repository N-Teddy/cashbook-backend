import {
  AfterInsert,
  AfterLoad,
  AfterUpdate,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
} from 'typeorm';
import { avatarPath } from '../../common/utils/avatar.util';
import { BaseEntity } from './base.entity';
import { ProfileEntity } from './profile.entity';

@Entity('people')
export class PersonEntity extends BaseEntity {
  @Index()
  @Column({ name: 'profile_id', type: 'uuid' })
  profileId: string;

  @ManyToOne(() => ProfileEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'profile_id' })
  profile: ProfileEntity;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  image?: string | null;

  @Column({ type: 'varchar', length: 50, nullable: true })
  relationship?: string | null;

  @Column({ type: 'varchar', length: 30, nullable: true })
  phone?: string | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @Column({ name: 'sync_status', type: 'varchar', length: 30, default: 'pending_insert' })
  syncStatus: string;

  @Column({ name: 'archived_at', type: 'timestamp with time zone', nullable: true })
  archivedAt?: Date | null;

  /** Positive: they owe you; negative: you owe them (computed on reads, not stored). */
  netBalance?: number;

  /** Live ledger entries with this person (computed on reads, not stored). */
  transactionCount?: number;

  /** Path of the drawn avatar that stands in for a missing photo (computed, not stored). */
  avatar?: string | null;

  @AfterLoad()
  @AfterInsert()
  @AfterUpdate()
  setAvatar() {
    this.avatar = this.image ? null : avatarPath(this.id);
  }
}
