import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  BaseEntity as TypeOrmBaseEntity,
  Unique,
} from 'typeorm';
import { CategoryEntity } from './category.entity';
import { ProfileEntity } from './profile.entity';

@Entity('category_shares')
@Unique(['categorySlug', 'targetProfileId'])
export class CategoryShareEntity extends TypeOrmBaseEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ name: 'category_slug', type: 'varchar', length: 150 })
  categorySlug: string;

  @ManyToOne(() => CategoryEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'category_slug', referencedColumnName: 'slug' })
  category: CategoryEntity;

  @Index()
  @Column({ name: 'target_profile_id', type: 'uuid' })
  targetProfileId: string;

  @ManyToOne(() => ProfileEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'target_profile_id' })
  targetProfile: ProfileEntity;

  @CreateDateColumn({
    name: 'created_at',
    type: 'timestamp with time zone',
    default: () => 'CURRENT_TIMESTAMP',
  })
  createdAt: Date;
}
