import { GiftDirection } from '../../../common/enums/gift-direction.enum';
import { TransactionType } from '../../../common/enums/transaction-type.enum';
import type { TemplateEntity } from '../../../database/entities/template.entity';
import { TemplatesService } from './templates.service';

jest.mock('@nestjs/typeorm', () => ({ InjectRepository: () => () => undefined }));
// The people and accounts services pull in uploads, which need app config; they are mocked here.
jest.mock('../../upload/services/upload.service', () => ({ UploadService: class {} }));

const PROFILE = 'profile-1';

function setup(template: Partial<TemplateEntity>, focusId: string | null = null) {
  const saved = (x: object) => Promise.resolve({ id: 'tx-1', ...x });
  const manager = {
    findOne: jest.fn().mockResolvedValue(focusId ? { id: focusId } : null),
    update: jest.fn().mockResolvedValue(undefined),
    exists: jest.fn().mockResolvedValue(true),
  };
  const templates = {
    findOne: jest.fn().mockResolvedValue({
      id: 'tpl-1',
      name: 'Transport',
      type: TransactionType.EXPENSE,
      amount: 500,
      accountId: 'acc-1',
      collectionPolicy: 'focus',
      archivedAt: null,
      ...template,
    }),
    manager,
    create: (x: object) => x,
    save: (x: object) => Promise.resolve(x),
  };
  const transactions = { create: jest.fn((_p: string, dto: object) => saved(dto)) };
  const people = { gift: jest.fn(() => saved({})) };
  const accounts = {
    transfer: jest.fn(() =>
      Promise.resolve({ outboundTransaction: { id: 'out' }, inboundTransaction: { id: 'in' } }),
    ),
  };
  const metadata = {
    updateMetadata: jest.fn((_p: string, id: string, dto: object) => saved({ id, ...dto })),
  };
  const ledger = { getUsage: jest.fn().mockResolvedValue(new Map()) };
  const service = new TemplatesService(
    templates as never,
    { findOne: () => Promise.resolve({ id: PROFILE, currency: 'XAF' }) } as never,
    transactions as never,
    people as never,
    accounts as never,
    metadata as never,
    { tags: jest.fn() } as never,
    ledger as never,
  );
  return { service, transactions, people, accounts, metadata, manager };
}

describe('TemplatesService.execute', () => {
  it('records an expense in the collection in focus and marks it with the template', async () => {
    const { service, transactions, manager } = setup({}, 'col-focus');
    await service.execute(PROFILE, 'tpl-1', {});
    expect(transactions.create).toHaveBeenCalledWith(
      PROFILE,
      expect.objectContaining({ amount: 500, accountId: 'acc-1', collectionId: 'col-focus' }),
    );
    expect(manager.update).toHaveBeenCalledWith(expect.anything(), ['tx-1'], {
      templateId: 'tpl-1',
    });
  });

  it('follows the template setting unless the app chooses: none, specific, or a null override', async () => {
    const none = setup({ collectionPolicy: 'none' }, 'col-focus');
    await none.service.execute(PROFILE, 'tpl-1', {});
    expect(none.transactions.create.mock.calls[0][1]).toMatchObject({ collectionId: undefined });

    const specific = setup({ collectionPolicy: 'specific', collectionId: 'col-2' }, 'col-focus');
    await specific.service.execute(PROFILE, 'tpl-1', {});
    expect(specific.transactions.create.mock.calls[0][1]).toMatchObject({ collectionId: 'col-2' });

    const skipped = setup({}, 'col-focus');
    await skipped.service.execute(PROFILE, 'tpl-1', { collectionId: null });
    expect(skipped.transactions.create.mock.calls[0][1]).toMatchObject({
      collectionId: undefined,
    });
  });

  it('records a received gift through the person and adds its labels', async () => {
    const { service, people, metadata } = setup({
      type: TransactionType.GIFT,
      personId: 'p-1',
      received: true,
      categorySlug: 'gifts',
      collectionPolicy: 'none',
    });
    await service.execute(PROFILE, 'tpl-1', { amount: 2000 });
    expect(people.gift).toHaveBeenCalledWith(
      PROFILE,
      'p-1',
      expect.objectContaining({ amount: 2000, direction: GiftDirection.RECEIVED }),
    );
    expect(metadata.updateMetadata).toHaveBeenCalledWith(PROFILE, 'tx-1', {
      categorySlug: 'gifts',
    });
  });

  it('records a transfer and marks its outgoing side', async () => {
    const { service, accounts, manager } = setup({
      type: TransactionType.TRANSFER,
      toAccountId: 'acc-2',
      collectionPolicy: 'none',
    });
    await service.execute(PROFILE, 'tpl-1', {});
    expect(accounts.transfer).toHaveBeenCalledWith(
      PROFILE,
      expect.objectContaining({ fromAccountId: 'acc-1', toAccountId: 'acc-2', amount: 500 }),
    );
    expect(manager.update).toHaveBeenCalledWith(expect.anything(), ['out'], {
      templateId: 'tpl-1',
    });
  });

  it('asks for what the template leaves open', async () => {
    const open = setup({ amount: null, type: TransactionType.GIFT, personId: null });
    await expect(open.service.execute(PROFILE, 'tpl-1', {})).rejects.toMatchObject({
      response: { errorCode: 'ERR_TEMPLATE_AMOUNT_REQUIRED' },
    });
    await expect(open.service.execute(PROFILE, 'tpl-1', { amount: 10 })).rejects.toMatchObject({
      response: { errorCode: 'ERR_TEMPLATE_PERSON_REQUIRED' },
    });
  });
});
