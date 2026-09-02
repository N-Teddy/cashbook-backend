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
import { ProfileEntity } from './profile.entity';
import { TagEntity } from './tag.entity';

@Entity('tag_shares')
@Unique(['tagSlug', 'targetProfileId'])
export class TagShareEntity extends TypeOrmBaseEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ name: 'tag_slug', type: 'varchar', length: 150 })
  tagSlug: string;

  @ManyToOne(() => TagEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'tag_slug', referencedColumnName: 'slug' })
  tag: TagEntity;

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
