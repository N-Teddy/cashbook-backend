import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  BaseEntity as TypeOrmBaseEntity,
  UpdateDateColumn,
} from 'typeorm';
import { CategoryPurpose } from '../../common/enums/category-purpose.enum';
import { CategoryType } from '../../common/enums/category-type.enum';
import { ProfileEntity } from './profile.entity';

@Entity('categories')
export class CategoryEntity extends TypeOrmBaseEntity {
  @PrimaryColumn({ type: 'varchar', length: 150 })
  slug: string;

  @Index()
  @Column({ name: 'profile_id', type: 'uuid', nullable: true })
  profileId?: string | null;

  @ManyToOne(() => ProfileEntity, { onDelete: 'CASCADE', nullable: true })
  @JoinColumn({ name: 'profile_id' })
  profile?: ProfileEntity | null;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'enum', enum: CategoryType, default: CategoryType.OPTIONAL })
  type: CategoryType;

  @Column({ type: 'varchar', length: 10, default: CategoryPurpose.EXPENSE })
  purpose: CategoryPurpose;

  @Column({ type: 'varchar', length: 100, nullable: true })
  icon?: string | null;

  @Column({ type: 'varchar', length: 30, nullable: true })
  color?: string | null;

  @Column({ name: 'sync_status', type: 'varchar', length: 30, default: 'synced' })
  syncStatus: string;

  @CreateDateColumn({
    name: 'created_at',
    type: 'timestamp with time zone',
    default: () => 'CURRENT_TIMESTAMP',
  })
  createdAt: Date;

  @UpdateDateColumn({
    name: 'updated_at',
    type: 'timestamp with time zone',
    default: () => 'CURRENT_TIMESTAMP',
  })
  updatedAt: Date;

  @Column({ name: 'archived_at', type: 'timestamp with time zone', nullable: true })
  archivedAt?: Date | null;

  @DeleteDateColumn({ name: 'deleted_at', type: 'timestamp with time zone', nullable: true })
  deletedAt?: Date | null;
}
