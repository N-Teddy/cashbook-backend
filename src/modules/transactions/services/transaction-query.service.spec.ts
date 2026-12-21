import { DataSource, Repository } from 'typeorm';
import { AccountType } from '../../../common/enums/account-type.enum';
import { CategoryPurpose } from '../../../common/enums/category-purpose.enum';
import { TransactionType } from '../../../common/enums/transaction-type.enum';
import * as entities from '../../../database/entities';
import {
  AccountEntity,
  CategoryEntity,
  ProfileEntity,
  TagEntity,
  TransactionEntity,
  UserEntity,
} from '../../../database/entities';
import { CategoriesService } from '../../categories-tags/services/categories.service';
import { TagsService } from '../../categories-tags/services/tags.service';
import { TransactionQueryService } from './transaction-query.service';

/**
 * Integration test against a real Postgres: label filters, totals and usage counts are SQL.
 * Run: TEST_DATABASE_URL=postgres://user:pass@localhost:5432/cashbook_test pnpm test transaction-query
 * Uses its own schema so it can run next to the ledger spec.
 */
jest.mock('@nestjs/typeorm', () => ({ InjectRepository: () => () => undefined }));

const url = process.env.TEST_DATABASE_URL;
const suite = url ? describe : describe.skip;
const SCHEMA = 'labels_spec';

suite('Transaction labels (Postgres)', () => {
  let ds: DataSource;
  let query: TransactionQueryService;
  let categories: CategoriesService;
  let tags: TagsService;
  let txRepo: Repository<TransactionEntity>;
  let profileId: string;
  let accountId: string;

  const tx = (data: Partial<TransactionEntity>) =>
    txRepo.save(
      txRepo.create({ profileId, currency: 'XAF', date: new Date(), accountId, ...data }),
    );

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

    txRepo = ds.getRepository(TransactionEntity);
    const profiles = ds.getRepository(ProfileEntity);
    query = new TransactionQueryService(txRepo);
    categories = new CategoriesService(ds.getRepository(CategoryEntity), profiles);
    tags = new TagsService(ds.getRepository(TagEntity), profiles);

    const user = await ds
      .getRepository(UserEntity)
      .save({ email: 'labels@test.local', providers: ['email_password'] });
    profileId = (
      await profiles.save({ userId: user.id, name: 'P', country: 'CM', currency: 'XAF' })
    ).id;
    accountId = (
      await ds
        .getRepository(AccountEntity)
        .save({ profileId, name: 'Cash', type: AccountType.CASH, currency: 'XAF' })
    ).id;

    await ds.getRepository(CategoryEntity).save([
      { slug: 'food', name: 'Food', profileId: null },
      { slug: 'salary', name: 'Salary', profileId: null, purpose: CategoryPurpose.INCOME },
    ]);
    const [family, weekend] = await ds.getRepository(TagEntity).save([
      { slug: 'family', name: 'Family', profileId: null },
      { slug: 'weekend', name: 'Weekend', profileId: null },
    ]);

    await tx({ type: TransactionType.EXPENSE, amount: 1000, categorySlug: 'food', tags: [family] });
    await tx({
      type: TransactionType.EXPENSE,
      amount: 2500,
      categorySlug: 'food',
      tags: [family, weekend],
    });
    await tx({
      type: TransactionType.EXPENSE,
      amount: 400,
      categorySlug: 'food',
      isReversed: true,
    });
    await tx({ type: TransactionType.INCOME, amount: 9000, categorySlug: 'salary' });
    await tx({ type: TransactionType.EXPENSE, amount: 600 });
    // The outgoing half of a transfer: never "uncategorized", never in the totals.
    await tx({ type: TransactionType.TRANSFER, amount: 700 });
  });

  afterAll(async () => {
    await ds?.destroy();
  });

  const amounts = async (filters: object) =>
    (await query.findAll(profileId, { limit: 50, ...filters })).data
      .map((t) => Number(t.amount))
      .sort((a, b) => a - b);

  it('tagSlugs keeps entries that carry every listed tag', async () => {
    expect(await amounts({ tagSlugs: ['family'] })).toEqual([1000, 2500]);
    expect(await amounts({ tagSlugs: ['family', 'weekend'] })).toEqual([2500]);
  });

  it('uncategorized is income and expenses without a category; untagged has no tag', async () => {
    expect(await amounts({ uncategorized: true })).toEqual([600]);
    expect(await amounts({ untagged: true })).toEqual([400, 600, 700, 9000]);
  });

  it('search reads the note, the category and the account, in the list and the totals', async () => {
    expect(await amounts({ search: 'FOO' })).toEqual([400, 1000, 2500]);
    expect(await amounts({ search: 'cash' })).toHaveLength(6);
    expect((await query.summary(profileId, { search: 'cash' })).count).toBe(6);
    expect(await amounts({ search: 'nothing' })).toEqual([]);
  });

  it('summary counts every match but totals only standing income and expenses', async () => {
    expect(await query.summary(profileId, { categorySlug: 'food' })).toEqual({
      count: 3,
      income: 0,
      expense: 3500,
    });
    expect(await query.summary(profileId, {})).toEqual({ count: 6, income: 9000, expense: 4100 });
  });

  it('lists carry usage counts, and a hidden default is flagged for this profile only', async () => {
    const food = (await categories.findAll(profileId, {})).find((c) => c.slug === 'food');
    expect(food).toMatchObject({ transactionCount: 3, hidden: false, purpose: 'expense' });
    expect((await tags.findAll(profileId, {})).map((t) => [t.slug, t.transactionCount])).toEqual([
      ['family', 2],
      ['weekend', 1],
    ]);

    await categories.setHidden(profileId, 'food', true);
    await tags.setHidden(profileId, 'weekend', true);
    expect((await categories.findAll(profileId, {})).find((c) => c.slug === 'food')?.hidden).toBe(
      true,
    );
    expect((await tags.findAll(profileId, {})).find((t) => t.slug === 'weekend')?.hidden).toBe(
      true,
    );
    await categories.setHidden(profileId, 'food', false);
    expect((await categories.findAll(profileId, {})).find((c) => c.slug === 'food')?.hidden).toBe(
      false,
    );
  });

  it('only defaults can be hidden', async () => {
    const mine = await categories.create(profileId, { name: 'Pet care' });
    await expect(categories.setHidden(profileId, mine.slug, true)).rejects.toMatchObject({
      errorCode: 'ERR_CATEGORY_NOT_DEFAULT',
    });
  });
});
