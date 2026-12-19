import {
  Column,
  Entity,
  Index,
  JoinColumn,
  JoinTable,
  ManyToMany,
  ManyToOne,
  OneToMany,
} from 'typeorm';
import { TransactionType } from '../../common/enums/transaction-type.enum';
import { AccountEntity } from './account.entity';
import { AttachmentEntity } from './attachment.entity';
import { BaseEntity } from './base.entity';
import { CategoryEntity } from './category.entity';
import { CollectionEntity } from './collection.entity';
import { FundEntity } from './fund.entity';
import { PersonEntity } from './person.entity';
import { PlaceEntity } from './place.entity';
import { ProfileEntity } from './profile.entity';
import { TagEntity } from './tag.entity';
import { TransactionSplitSourceEntity } from './transaction-split-source.entity';

@Entity('transactions')
export class TransactionEntity extends BaseEntity {
  @Index()
  @Column({ name: 'profile_id', type: 'uuid' })
  profileId: string;

  @ManyToOne(() => ProfileEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'profile_id' })
  profile: ProfileEntity;

  @Column({ type: 'enum', enum: TransactionType })
  type: TransactionType;

  @Column({ type: 'decimal', precision: 15, scale: 3 })
  amount: number;

  @Column({ type: 'varchar', length: 10 })
  currency: string;

  @Column({ type: 'timestamp with time zone' })
  date: Date;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  @Index()
  @Column({ name: 'account_id', type: 'uuid' })
  accountId: string;

  @ManyToOne(() => AccountEntity, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'account_id' })
  account: AccountEntity;

  @Index()
  @Column({ name: 'fund_id', type: 'uuid', nullable: true })
  fundId?: string | null;

  @ManyToOne(() => FundEntity, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'fund_id' })
  fund?: FundEntity | null;

  @Index()
  @Column({ name: 'collection_id', type: 'uuid', nullable: true })
  collectionId?: string | null;

  /** The template this entry was recorded from, for its usage history. */
  @Index()
  @Column({ name: 'template_id', type: 'uuid', nullable: true })
  templateId?: string | null;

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

  @Index()
  @Column({ name: 'reverses_transaction_id', type: 'uuid', nullable: true })
  reversesTransactionId?: string | null;

  @ManyToOne(() => TransactionEntity, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'reverses_transaction_id' })
  reversesTransaction?: TransactionEntity | null;

  @Column({ name: 'is_reversed', type: 'boolean', default: false })
  isReversed: boolean;

  /** Other leg of a two-record transfer; both legs are reversed together. */
  @Column({ name: 'linked_transaction_id', type: 'uuid', nullable: true })
  linkedTransactionId?: string | null;

  @Column({ name: 'sync_status', type: 'varchar', length: 30, default: 'synced' })
  syncStatus: string;

  @Column({ name: 'archived_at', type: 'timestamp with time zone', nullable: true })
  archivedAt?: Date | null;

  @OneToMany(
    () => TransactionSplitSourceEntity,
    (split) => split.transaction,
    {
      cascade: true,
    },
  )
  splitSources?: TransactionSplitSourceEntity[];

  @OneToMany(
    () => AttachmentEntity,
    (attachment) => attachment.transaction,
    {
      cascade: true,
    },
  )
  attachments?: AttachmentEntity[];

  @ManyToMany(() => PersonEntity)
  @JoinTable({
    name: 'transaction_people',
    joinColumn: { name: 'transaction_id', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'person_id', referencedColumnName: 'id' },
  })
  people?: PersonEntity[];

  @ManyToMany(() => TagEntity)
  @JoinTable({
    name: 'transaction_tags',
    joinColumn: { name: 'transaction_id', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'tag_slug', referencedColumnName: 'slug' },
  })
  tags?: TagEntity[];
}
