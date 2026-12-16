import { Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { BaseEntity } from './base.entity';
import { TransactionEntity } from './transaction.entity';

@Entity('attachments')
export class AttachmentEntity extends BaseEntity {
  @Index()
  @Column({ name: 'transaction_id', type: 'uuid' })
  transactionId: string;

  @ManyToOne(
    () => TransactionEntity,
    (t) => t.attachments,
    { onDelete: 'CASCADE' },
  )
  @JoinColumn({ name: 'transaction_id' })
  transaction: Relation<TransactionEntity>;

  @Column({ name: 'file_url', type: 'varchar', length: 500 })
  fileUrl: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  type?: string | null;

  @Column({ name: 'sync_status', type: 'varchar', length: 30, default: 'synced' })
  syncStatus: string;
}
