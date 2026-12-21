import { DataSource } from 'typeorm';
import { AccountType } from '../../../common/enums/account-type.enum';
import { CollectionStatus } from '../../../common/enums/collection-status.enum';
import { TransactionType } from '../../../common/enums/transaction-type.enum';
import * as entities from '../../../database/entities';
import {
  AccountEntity,
  CategoryEntity,
  CollectionEntity,
  FundEntity,
  PersonEntity,
  PlaceEntity,
  ProfileEntity,
  TagEntity,
  TransactionEntity,
  TransactionSplitSourceEntity,
  UserEntity,
} from '../../../database/entities';
import { AccountsTransactionsService } from '../../accounts/services/accounts-transactions.service';
import { BalanceGuardService } from '../../ledger/services/balance-guard.service';
import { LedgerService } from '../../ledger/services/ledger.service';
import { CurrencyService } from '../../reference/services/currency.service';
import type { TransactionQueryService } from '../../transactions/services/transaction-query.service';
import { TransactionRefsService } from '../../transactions/services/transaction-refs.service';
import type { UploadService } from '../../upload/services/upload.service';
import { CollectionsService } from './collections.service';

/**
 * Integration test against a real Postgres, in its own schema so it can run next to the others.
 * Run: TEST_DATABASE_URL=postgres://user:pass@localhost:5432/cashbook_test pnpm test collections
 */
jest.mock('@nestjs/typeorm', () => ({ InjectRepository: () => () => undefined }));
// Uploads need app config; these tests never upload.
jest.mock('../../upload/services/upload.service', () => ({ UploadService: class {} }));

const SCHEMA = 'collections_spec';
const url = process.env.TEST_DATABASE_URL;
const suite = url ? describe : describe.skip;

suite('CollectionsService (Postgres)', () => {
  let ds: DataSource;
  let service: CollectionsService;
  let ledger: LedgerService;
  let accountMoves: AccountsTransactionsService;
  let profileId: string;
  let cash: string;
  let momo: string;

  const tx = (data: Partial<TransactionEntity>) =>
    ds.getRepository(TransactionEntity).save({
      profileId,
      currency: 'XAF',
      date: new Date(),
      accountId: cash,
      type: TransactionType.EXPENSE,
      ...data,
    });
  const make = (name: string) => service.create(profileId, { name });

  beforeAll(async () => {
    const setup = new DataSource({ type: 'postgres', url });
    await setup.initialize();
    await setup.query(`CREATE SCHEMA IF NOT EXISTS ${SCHEMA}`);
    await setup.destroy();
    ds = new DataSource({
      type: 'postgres',
      url,
      extra: { options: `-c search_path=${SCHEMA},public` },
      entities: Object.values(entities).filter((e) => typeof e === 'function'),
      synchronize: true,
      dropSchema: true,
    });
    await ds.initialize();
    const repo = <T extends object>(e: new () => T) => ds.getRepository(e);
    ledger = new LedgerService(
      repo(TransactionEntity),
      repo(TransactionSplitSourceEntity),
      repo(PersonEntity),
      repo(CollectionEntity),
      repo(PlaceEntity),
      repo(AccountEntity),
      new CurrencyService(),
    );
    const refs = new TransactionRefsService(
      repo(FundEntity),
      repo(CollectionEntity),
      repo(PlaceEntity),
      repo(PersonEntity),
      repo(CategoryEntity),
      repo(TagEntity),
    );
    service = new CollectionsService(
      repo(CollectionEntity),
      repo(TransactionEntity),
      ledger,
      {} as UploadService,
      refs,
    );
    accountMoves = new AccountsTransactionsService(
      repo(AccountEntity),
      repo(TransactionEntity),
      ledger,
      new CurrencyService(),
      new BalanceGuardService(ledger),
      {} as TransactionQueryService,
      refs,
    );
    const user = await repo(UserEntity).save({
      email: 'collections@test.local',
      providers: ['email_password'],
    });
    profileId = (
      await repo(ProfileEntity).save({ userId: user.id, name: 'P', country: 'CM', currency: 'XAF' })
    ).id;
    const accounts = repo(AccountEntity);
    cash = (
      await accounts.save({ profileId, name: 'Cash', type: AccountType.CASH, currency: 'XAF' })
    ).id;
    momo = (
      await accounts.save({ profileId, name: 'MoMo', type: AccountType.MOMO, currency: 'XAF' })
    ).id;
  });

  afterAll(async () => {
    await ds?.destroy();
  });

  it('adds entries (moving them from another collection), removes them, and counts them', async () => {
    const trip = await make('Trip');
    const party = await make('Party');
    const a = await tx({ amount: 300, collectionId: party.id });
    const b = await tx({ amount: 200, accountId: momo });
    const c = await tx({ type: TransactionType.INCOME, amount: 50 });

    expect(await service.addEntries(profileId, trip.id, [a.id, b.id, c.id])).toBe(3);
    const list = await service.findAll(profileId, {});
    const counted = (id: string) => list.find((x) => x.id === id);
    expect(counted(trip.id)).toMatchObject({ transactionCount: 3, spent: 500 });
    expect(counted(party.id)).toMatchObject({ transactionCount: 0, spent: 0 });

    const sum = await ledger.getCollectionSummary(profileId, trip.id);
    expect(sum.byAccount).toEqual([
      { accountId: cash, amount: 300 },
      { accountId: momo, amount: 200 },
    ]);
    expect(sum.incomeByAccount).toEqual([{ accountId: cash, amount: 50 }]);
    expect(sum.byPlace).toEqual([{ placeId: null, amount: 500 }]);

    // Only entries of this collection are taken out.
    expect(await service.removeEntries(profileId, party.id, [a.id])).toBe(0);
    expect(await service.removeEntries(profileId, trip.id, [a.id, b.id])).toBe(2);

    // A closed collection takes no entries.
    await service.update(profileId, party.id, { status: CollectionStatus.CLOSED });
    await expect(service.addEntries(profileId, party.id, [a.id])).rejects.toMatchObject({
      response: { errorCode: 'ERR_COLLECTION_NOT_OPEN' },
    });
  });

  it('focus ends at its date, on close, and only one collection is in focus', async () => {
    const first = await make('First');
    const second = await make('Second');
    await service.setFocus(profileId, first.id);
    await service.setFocus(profileId, second.id, new Date(Date.now() + 60_000));
    expect((await service.findActiveFocus(profileId))?.id).toBe(second.id);
    expect((await service.findOne(profileId, first.id)).isFocus).toBe(false);

    await expect(
      service.setFocus(profileId, first.id, new Date(Date.now() - 1000)),
    ).rejects.toMatchObject({ response: { errorCode: 'ERR_COLLECTION_FOCUS_UNTIL_PAST' } });

    // The end date passes: nothing is in focus any more.
    await ds
      .getRepository(CollectionEntity)
      .update(second.id, { focusUntil: new Date(Date.now() - 1000) });
    expect(await service.findActiveFocus(profileId)).toBeNull();

    await service.setFocus(profileId, first.id);
    await service.update(profileId, first.id, { status: CollectionStatus.CANCELLED });
    expect(await service.findActiveFocus(profileId)).toBeNull();
    await expect(service.setFocus(profileId, first.id)).rejects.toMatchObject({
      response: { errorCode: 'ERR_COLLECTION_NOT_OPEN' },
    });
  });

  it('a transfer counts once in its collection, and refuses a closed one', async () => {
    const move = await make('Moving house');
    await tx({ type: TransactionType.INCOME, amount: 5000 });
    const dto = { fromAccountId: cash, toAccountId: momo, amount: 100, collectionId: move.id };
    const { outboundTransaction, inboundTransaction } = await accountMoves.transfer(profileId, dto);
    expect(outboundTransaction.collectionId).toBe(move.id);
    expect(inboundTransaction.collectionId ?? null).toBeNull();
    const counted = (await service.findAll(profileId, {})).find((x) => x.id === move.id);
    expect(counted).toMatchObject({ transactionCount: 1, spent: 0 });

    await ds.getRepository(CollectionEntity).update(move.id, { status: CollectionStatus.CLOSED });
    await expect(accountMoves.transfer(profileId, dto)).rejects.toMatchObject({
      errorCode: 'ERR_COLLECTION_NOT_OPEN',
    });
  });
});
