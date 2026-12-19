import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { PlaceType } from '../../common/enums/place-type.enum';
import { BaseEntity } from './base.entity';
import { ProfileEntity } from './profile.entity';

@Entity('places')
export class PlaceEntity extends BaseEntity {
  @Index()
  @Column({ name: 'profile_id', type: 'uuid' })
  profileId: string;

  @ManyToOne(() => ProfileEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'profile_id' })
  profile: ProfileEntity;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'enum', enum: PlaceType, nullable: true, default: PlaceType.CUSTOM })
  type?: PlaceType | null;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  image?: string | null;

  @Column({ type: 'varchar', length: 30, nullable: true })
  color?: string | null;

  @Column({ name: 'sync_status', type: 'varchar', length: 30, default: 'pending_insert' })
  syncStatus: string;

  @Column({ name: 'archived_at', type: 'timestamp with time zone', nullable: true })
  archivedAt?: Date | null;

  /** Computed: live transactions at this place (list only). */
  transactionCount?: number;
  /** Computed: date of the latest transaction here (list only). */
  lastUsedAt?: string | null;
}
