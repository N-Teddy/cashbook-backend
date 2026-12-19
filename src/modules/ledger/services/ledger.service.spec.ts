import { DataSource, Repository } from 'typeorm';
import { AccountType } from '../../../common/enums/account-type.enum';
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
  TransactionEntity,
  TransactionSplitSourceEntity,
  UserEntity,
} from '../../../database/entities';
import { CurrencyService } from '../../reference/services/currency.service';
import { LedgerService } from './ledger.service';

/**
 * Integration test against a real Postgres (the ledger is SQL; a mock would test nothing).
 * Run: TEST_DATABASE_URL=postgres://user:pass@localhost:5432/cashbook_test pnpm test ledger
 * The database's schema is dropped and recreated on every run.
 */
// @nestjs/typeorm ships ESM that ts-jest can't require; only its decorator is used here.
jest.mock('@nestjs/typeorm', () => ({ InjectRepository: () => () => undefined }));

const url = process.env.TEST_DATABASE_URL;
const suite = url ? describe : describe.skip;

suite('LedgerService (Postgres)', () => {
  let ds: DataSource;
  let ledger: LedgerService;
  let txRepo: Repository<TransactionEntity>;
  let profileId: string;
  let accountA: string;
  let accountB: string;
  let fundId: string;
  let personId: string;

  const tx = (data: Partial<TransactionEntity>) =>
    txRepo.save(
      txRepo.create({
        profileId,
        currency: 'XAF',
        date: new Date(),
        accountId: accountA,
        ...data,
      }),
    );

  beforeAll(async () => {
    ds = new DataSource({
      type: 'postgres',
      url,
      entities: Object.values(entities).filter((e) => typeof e === 'function'),
      synchronize: true,
      dropSchema: true,
    });
    await ds.initialize();

    txRepo = ds.getRepository(TransactionEntity);
    ledger = new LedgerService(
      txRepo,
      ds.getRepository(TransactionSplitSourceEntity),
      ds.getRepository(PersonEntity),
      ds.getRepository(CollectionEntity),
      ds.getRepository(PlaceEntity),
      ds.getRepository(AccountEntity),
      new CurrencyService(),
    );

    const user = await ds
      .getRepository(UserEntity)
      .save({ email: 'ledger@test.local', providers: ['email_password'] });
    const profile = await ds
      .getRepository(ProfileEntity)
      .save({ userId: user.id, name: 'P', country: 'CM', currency: 'XAF' });
    profileId = profile.id;

    const accounts = ds.getRepository(AccountEntity);
    accountA = (
      await accounts.save({ profileId, name: 'A', type: AccountType.CASH, currency: 'XAF' })
    ).id;
    accountB = (
      await accounts.save({ profileId, name: 'B', type: AccountType.MOMO, currency: 'XAF' })
    ).id;
    fundId = (await ds.getRepository(FundEntity).save({ profileId, name: 'F' })).id;
    personId = (await ds.getRepository(PersonEntity).save({ profileId, name: 'Bob' })).id;
  });

  afterAll(async () => {
    await ds?.destroy();
  });

  beforeEach(async () => {
    await ds.query('TRUNCATE transactions, transaction_split_sources, transaction_people CASCADE');
  });

  const balances = async () => {
    const all = await ledger.getAccountBalances(profileId);
    // The single-account path must agree with the batched one.
    expect(await ledger.getAccountBalance(profileId, accountA)).toBe(all.get(accountA));
    expect(await ledger.getAccountBalance(profileId, accountB)).toBe(all.get(accountB));
    return { a: all.get(accountA), b: all.get(accountB) };
  };

  it('income, expense, contribution and transfer legs', async () => {
    await tx({ type: TransactionType.INCOME, amount: 1000 });
    await tx({ type: TransactionType.EXPENSE, amount: 300 });
    await tx({ type: TransactionType.CONTRIBUTION, amount: 50, accountId: accountB });
    await tx({ type: TransactionType.TRANSFER, amount: 200 });
    await tx({ type: TransactionType.INCOME, amount: 200, accountId: accountB });

    expect(await balances()).toEqual({ a: 500, b: 250 });
  });

  it('split sources charge each funding account, not the primary, and are counted once', async () => {
    await tx({ type: TransactionType.INCOME, amount: 1000 });
    await tx({ type: TransactionType.INCOME, amount: 1000, accountId: accountB });
    const split = await tx({ type: TransactionType.EXPENSE, amount: 600 });
    await ds.getRepository(TransactionSplitSourceEntity).save([
      { transactionId: split.id, accountId: accountA, amount: 100 },
      { transactionId: split.id, accountId: accountB, amount: 500 },
    ]);

    expect(await balances()).toEqual({ a: 900, b: 500 });
  });

  it('an account funded only through splits still shows its outflow', async () => {
    await tx({ type: TransactionType.INCOME, amount: 1000 });
    const split = await tx({ type: TransactionType.EXPENSE, amount: 100 });
    await ds
      .getRepository(TransactionSplitSourceEntity)
      .save({ transactionId: split.id, accountId: accountB, amount: 100 });

    expect(await balances()).toEqual({ a: 1000, b: -100 });
  });

  it('a reversed transaction and its reversal both drop out', async () => {
    await tx({ type: TransactionType.INCOME, amount: 1000, fundId });
    const spend = await tx({
      type: TransactionType.EXPENSE,
      amount: 400,
      fundId,
      isReversed: true,
    });
    await tx({
      type: TransactionType.ADJUSTMENT,
      amount: 400,
      fundId,
      reversesTransactionId: spend.id,
    });

    expect(await balances()).toEqual({ a: 1000, b: 0 });
    expect(await ledger.getFundBalance(profileId, fundId)).toBe(1000);
    expect(await ledger.getFundAccountBreakdown(profileId, fundId)).toEqual(
      new Map([[accountA, 1000]]),
    );
  });

  it('fund balance per account matches the fund total', async () => {
    await tx({ type: TransactionType.CONTRIBUTION, amount: 700, fundId });
    await tx({ type: TransactionType.CONTRIBUTION, amount: 300, fundId, accountId: accountB });
    await tx({ type: TransactionType.EXPENSE, amount: 200, fundId });

    expect(await ledger.getFundBalance(profileId, fundId)).toBe(800);
    expect(await ledger.getFundBalanceInAccount(profileId, fundId, accountA)).toBe(500);
    expect((await ledger.getFundBalances(profileId)).get(fundId)).toBe(800);
  });

  it('allocated per account sums positive fund shares, overspent funds count as zero', async () => {
    const otherId = (await ds.getRepository(FundEntity).save({ profileId, name: 'Other' })).id;
    await tx({ type: TransactionType.CONTRIBUTION, amount: 400, fundId });
    await tx({ type: TransactionType.CONTRIBUTION, amount: 100, fundId, accountId: accountB });
    await tx({ type: TransactionType.EXPENSE, amount: 50, fundId: otherId });

    const allocated = await ledger.getAllocatedBalances(profileId);
    expect(allocated.get(accountA)).toBe(400);
    expect(allocated.get(accountB)).toBe(100);
    expect((await ledger.getAllocatedBalances(profileId, undefined, accountB)).size).toBe(1);
  });

  it('account count per fund ignores accounts the fund has emptied', async () => {
    await tx({ type: TransactionType.CONTRIBUTION, amount: 700, fundId });
    await tx({ type: TransactionType.CONTRIBUTION, amount: 300, fundId, accountId: accountB });
    expect((await ledger.getFundAccountCounts(profileId)).get(fundId)).toBe(2);
    // Released from B: the fund leg leaves, the cash stays in the account without a fund.
    await tx({ type: TransactionType.TRANSFER, amount: 300, fundId, accountId: accountB });
    await tx({ type: TransactionType.CONTRIBUTION, amount: 300, accountId: accountB });
    expect((await ledger.getFundAccountCounts(profileId)).get(fundId)).toBe(1);
    expect(await ledger.getUnassignedBalance(profileId, accountB)).toBe(300);
  });

  it('unassigned cash is the account balance minus what funds hold there', async () => {
    await tx({ type: TransactionType.INCOME, amount: 1000 });
    // 400 of the account's cash is moved into the fund (net zero on the account).
    await tx({ type: TransactionType.TRANSFER, amount: 400 });
    await tx({ type: TransactionType.CONTRIBUTION, amount: 400, fundId });
    expect(await ledger.getAccountBalance(profileId, accountA)).toBe(1000);
    expect(await ledger.getUnassignedBalance(profileId, accountA)).toBe(600);
    expect(await ledger.getUnassignedBalance(profileId, accountB)).toBe(0);
  });

  it('place summary: totals and spending by category within a period, usage per place', async () => {
    const placeId = (await ds.getRepository(PlaceEntity).save({ profileId, name: 'Market' })).id;
    await ds.getRepository(CategoryEntity).save({ slug: 'food-spec', profileId, name: 'Food' });
    const day = (d: string) => new Date(`${d}T12:00:00Z`);
    await tx({
      type: TransactionType.EXPENSE,
      amount: 300,
      placeId,
      categorySlug: 'food-spec',
      date: day('2026-12-02'),
    });
    await tx({
      type: TransactionType.EXPENSE,
      amount: 200,
      placeId,
      categorySlug: 'food-spec',
      date: day('2026-12-05'),
    });
    await tx({ type: TransactionType.EXPENSE, amount: 400, placeId, date: day('2026-12-06') });
    await tx({ type: TransactionType.INCOME, amount: 50, placeId, date: day('2026-12-07') });
    await tx({ type: TransactionType.EXPENSE, amount: 999, placeId, date: day('2026-11-30') });

    const dec = await ledger.getPlaceSummary(profileId, placeId, undefined, {
      startDate: '2026-12-01',
      endDate: '2026-12-31',
    });
    expect(dec).toMatchObject({ totalExpense: 900, totalIncome: 50, transactionCount: 4 });
    expect(dec.byCategory).toEqual([
      { categorySlug: 'food-spec', amount: 500 },
      { categorySlug: null, amount: 400 },
    ]);
    const usage = (await ledger.getUsage(profileId, 'place_id')).get(placeId);
    expect(usage?.count).toBe(5);
    expect(usage?.lastUsedAt.slice(0, 10)).toBe('2026-12-07');
  });

  it('loans, repayments and gifts with a fund move that fund', async () => {
    await tx({ type: TransactionType.CONTRIBUTION, amount: 1000, fundId });
    await tx({ type: TransactionType.DEBT, amount: 300, fundId }); // lent from the fund
    await tx({ type: TransactionType.ADJUSTMENT, amount: 100, fundId }); // repaid into it
    await tx({ type: TransactionType.DEBT, amount: -250, fundId }); // borrowed into it
    await tx({ type: TransactionType.GIFT, amount: 50, fundId }); // gift given from it
    expect(await ledger.getFundBalanceInAccount(profileId, fundId, accountA)).toBe(1000);
    expect(await ledger.getAccountBalance(profileId, accountA)).toBe(1000);
    expect(await ledger.getUnassignedBalance(profileId, accountA)).toBe(0);
  });

  describe('debts', () => {
    const withBob = async (data: Partial<TransactionEntity>) => {
      const saved = await tx(data);
      await ds.query('INSERT INTO transaction_people (transaction_id, person_id) VALUES ($1, $2)', [
        saved.id,
        personId,
      ]);
    };

    it('lend -> repaid -> written off ends at zero; gifts are ignored', async () => {
      await withBob({ type: TransactionType.DEBT, amount: 1000 });
      await withBob({ type: TransactionType.ADJUSTMENT, amount: 600 }); // repayment received
      await withBob({ type: TransactionType.GIFT, amount: 5000 });
      await withBob({ type: TransactionType.WRITE_OFF, amount: 400 });

      const s = await ledger.getPersonDebtSummary(profileId, personId);
      expect(s).toMatchObject({ totalLent: 1000, totalRepaid: 600, totalWrittenOff: 400 });
      expect(s.netBalance).toBe(0);
    });

    it('balances per person carry the net and the live entry count', async () => {
      await withBob({ type: TransactionType.DEBT, amount: -1000 });
      await withBob({ type: TransactionType.GIFT, amount: 200 });

      expect((await ledger.getPeopleBalances(profileId)).get(personId)).toEqual({
        netBalance: -1000,
        transactionCount: 2,
      });
      expect(
        (await ledger.getPeopleBalances(profileId, 'ffffffff-ffff-4fff-bfff-ffffffffffff')).size,
      ).toBe(0);
    });

    it('borrow -> partial write-off (negative, as writeOff now signs it) moves toward zero', async () => {
      await withBob({ type: TransactionType.DEBT, amount: -1000 });
      await withBob({ type: TransactionType.WRITE_OFF, amount: -300 });

      expect((await ledger.getPersonDebtSummary(profileId, personId)).netBalance).toBe(-700);
      expect(await ledger.getAllPeopleDebtSummary(profileId)).toEqual({
        totalOwedToMe: 0,
        totalIOwe: 700,
        netDebt: -700,
      });
    });
  });
});
