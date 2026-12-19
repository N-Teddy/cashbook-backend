import { DataSource } from 'typeorm';
import { SharedFundEntryType } from '../../../common/enums/shared-fund-entry-type.enum';
import * as entities from '../../../database/entities';
import {
  AccountEntity,
  PersonEntity,
  ProfileEntity,
  SharedFundContributionEntity,
  SharedFundEntity,
  UserEntity,
} from '../../../database/entities';
import { CurrencyService } from '../../reference/services/currency.service';
import { SharedFundsService } from './shared-funds.service';
import { SharedFundsTransactionsService } from './shared-funds-transactions.service';

/**
 * Integration test against a real Postgres, in its own schema so it can run next to the others.
 * Run: TEST_DATABASE_URL=postgres://user:pass@localhost:5432/cashbook_test pnpm test shared-funds
 */
jest.mock('@nestjs/typeorm', () => ({ InjectRepository: () => () => undefined }));

const SCHEMA = 'shared_funds_spec';
const url = process.env.TEST_DATABASE_URL;
const suite = url ? describe : describe.skip;

suite('SharedFundsTransactionsService (Postgres)', () => {
  let ds: DataSource;
  let service: SharedFundsTransactionsService;
  let funds: SharedFundsService;
  let profileId: string;
  let personId: string;
  let fundId: string;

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

    const contributions = ds.getRepository(SharedFundContributionEntity);
    funds = new SharedFundsService(ds.getRepository(SharedFundEntity), contributions);
    service = new SharedFundsTransactionsService(
      contributions,
      ds.getRepository(AccountEntity),
      ds.getRepository(PersonEntity),
      funds,
      new CurrencyService(),
    );
    const user = await ds
      .getRepository(UserEntity)
      .save({ email: 'shared@test.local', providers: ['email_password'] });
    profileId = (
      await ds
        .getRepository(ProfileEntity)
        .save({ userId: user.id, name: 'P', country: 'CM', currency: 'XAF' })
    ).id;
    personId = (await ds.getRepository(PersonEntity).save({ profileId, name: 'Ada' })).id;
  });

  afterAll(async () => {
    await ds?.destroy();
  });

  beforeEach(async () => {
    fundId = (await funds.create(profileId, { name: 'Trip', icon: 'plane', color: 'sky' })).id;
  });

  it('refunds part of a contributor’s money, then refuses more than is left', async () => {
    await service.addContribution(profileId, fundId, { amount: 300, currency: 'XAF', personId });
    await service.addContribution(profileId, fundId, { amount: 200, currency: 'XAF', personId });
    await service.addContribution(profileId, fundId, {
      amount: 100,
      currency: 'XAF',
      tempContributorName: 'Tom',
    });

    await service.refundContributor(profileId, fundId, { personId, amount: 350 });
    await expect(
      service.refundContributor(profileId, fundId, { personId, amount: 151 }),
    ).rejects.toMatchObject({
      response: { errorCode: 'ERR_SHARED_FUND_REFUND_ABOVE_CONTRIBUTED' },
    });
    // Names match case-insensitively.
    await service.refundContributor(profileId, fundId, { tempContributorName: 'tom', amount: 100 });

    const fund = await funds.findOne(profileId, fundId);
    expect(fund.currentBalance).toBe(150);
    expect(fund.totalRefunded).toBe(450);
    expect(fund.icon).toBe('plane');
  });

  it('a withdrawal keeps its recipient and purpose and is capped by the balance', async () => {
    await service.addContribution(profileId, fundId, { amount: 500, currency: 'XAF', personId });
    await service.recordWithdrawal(profileId, fundId, {
      amount: 200,
      currency: 'XAF',
      purpose: 'Hotel',
      handoff: true,
      tempContributorName: 'Ben',
    });
    await expect(
      service.recordWithdrawal(profileId, fundId, { amount: 301, currency: 'XAF' }),
    ).rejects.toMatchObject({ response: { errorCode: 'ERR_SHARED_FUND_INSUFFICIENT_BALANCE' } });

    const fund = await funds.findOne(profileId, fundId);
    const out = fund.contributions.find((c) => c.type === SharedFundEntryType.WITHDRAWAL);
    expect(out).toMatchObject({ purpose: 'Hotel', handoff: true, tempContributorName: 'Ben' });
    expect(fund.currentBalance).toBe(300);
    // The recipient is not a contributor.
    expect(fund.contributorCount).toBe(1);
  });
});
