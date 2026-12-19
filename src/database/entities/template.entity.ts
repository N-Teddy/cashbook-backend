import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { TransactionType } from '../../common/enums/transaction-type.enum';
import { AccountEntity } from './account.entity';
import { BaseEntity } from './base.entity';
import { CategoryEntity } from './category.entity';
import { CollectionEntity } from './collection.entity';
import { FundEntity } from './fund.entity';
import { PersonEntity } from './person.entity';
import { PlaceEntity } from './place.entity';
import { ProfileEntity } from './profile.entity';

@Entity('templates')
export class TemplateEntity extends BaseEntity {
  @Index()
  @Column({ name: 'profile_id', type: 'uuid' })
  profileId: string;

  @ManyToOne(() => ProfileEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'profile_id' })
  profile: ProfileEntity;

  @Column({ type: 'varchar', length: 150 })
  name: string;

  @Column({ type: 'enum', enum: TransactionType, default: TransactionType.EXPENSE })
  type: TransactionType;

  @Column({ type: 'decimal', precision: 15, scale: 3, nullable: true })
  amount?: number | null;

  @Column({ type: 'varchar', length: 10, nullable: true })
  currency?: string | null;

  @Index()
  @Column({ name: 'account_id', type: 'uuid', nullable: true })
  accountId?: string | null;

  @ManyToOne(() => AccountEntity, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'account_id' })
  account?: AccountEntity | null;

  @Index()
  @Column({ name: 'fund_id', type: 'uuid', nullable: true })
  fundId?: string | null;

  @ManyToOne(() => FundEntity, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'fund_id' })
  fund?: FundEntity | null;

  @Index()
  @Column({ name: 'collection_id', type: 'uuid', nullable: true })
  collectionId?: string | null;

  @ManyToOne(() => CollectionEntity, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'collection_id' })
  collection?: CollectionEntity | null;

  @Index()
  @Column({ name: 'place_id', type: 'uuid', nullable: true })
  placeId?: string | null;

  @ManyToOne(() => PlaceEntity, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'place_id' })
  place?: PlaceEntity | null;

  @Index()
  @Column({ name: 'category_slug', type: 'varchar', length: 150, nullable: true })
  categorySlug?: string | null;

  @ManyToOne(() => CategoryEntity, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'category_slug' })
  category?: CategoryEntity | null;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  /** Transfer templates: the destination account. */
  @Column({ name: 'to_account_id', type: 'uuid', nullable: true })
  toAccountId?: string | null;

  @ManyToOne(() => AccountEntity, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'to_account_id' })
  toAccount?: AccountEntity | null;

  /** Gift templates: who gives or receives. */
  @Column({ name: 'person_id', type: 'uuid', nullable: true })
  personId?: string | null;

  @ManyToOne(() => PersonEntity, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'person_id' })
  person?: PersonEntity | null;

  /** Gift templates: true when the gift is received. */
  @Column({ type: 'boolean', default: false })
  received: boolean;

  @Column({ type: 'boolean', default: false })
  favorite: boolean;

  /** focus: the collection in focus when used; specific: collectionId; none: no collection. */
  @Column({ name: 'collection_policy', type: 'varchar', length: 10, default: 'focus' })
  collectionPolicy: string;

  @Column({ name: 'tag_slugs', type: 'simple-json', nullable: true })
  tagSlugs?: string[] | null;

  /** Computed by the list: how many live entries were recorded from it, and the latest date. */
  useCount?: number;
  lastUsedAt?: Date | null;

  @Column({ name: 'sync_status', type: 'varchar', length: 30, default: 'synced' })
  syncStatus: string;

  @Column({ name: 'archived_at', type: 'timestamp with time zone', nullable: true })
  archivedAt?: Date | null;
}
