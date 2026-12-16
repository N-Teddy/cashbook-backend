import { DeepPartial, EntityManager } from 'typeorm';
import { DEFAULT_SYNC_STATUS } from '../../common/constants/sync-status.constants';
import { TransactionEntity } from '../../database/entities';

/**
 * Saves the two legs of a self-transfer and links them both ways.
 * TransactionReversalService reverses a leg together with its linked partner,
 * so a pair written any other way could create or destroy money on reversal.
 */
export async function saveLinkedPair(
  manager: EntityManager,
  outflow: DeepPartial<TransactionEntity>,
  inflow: DeepPartial<TransactionEntity>,
): Promise<[TransactionEntity, TransactionEntity]> {
  const savedOut = await manager.save(
    manager.create(TransactionEntity, { syncStatus: DEFAULT_SYNC_STATUS, ...outflow }),
  );
  const savedIn = await manager.save(
    manager.create(TransactionEntity, {
      syncStatus: DEFAULT_SYNC_STATUS,
      ...inflow,
      linkedTransactionId: savedOut.id,
    }),
  );
  savedOut.linkedTransactionId = savedIn.id;
  await manager.save(savedOut);
  return [savedOut, savedIn];
}
