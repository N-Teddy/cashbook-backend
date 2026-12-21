import { splitSources } from './funds-transactions.service';

jest.mock('@nestjs/typeorm', () => ({ InjectRepository: () => () => undefined }));

describe('splitSources', () => {
  const dto = { accountId: 'a', amount: 75 };

  it('takes a payment from its one account when it is not split', () => {
    expect(splitSources(dto)).toEqual([{ accountId: 'a', amount: 75 }]);
  });

  it('takes each part from its own account', () => {
    const splits = [
      { accountId: 'a', amount: 50.1 },
      { accountId: 'b', amount: 24.9 },
    ];
    expect(splitSources({ ...dto, splits })).toEqual(splits);
  });

  it('refuses parts that do not add up, or an account used twice', () => {
    expect(() =>
      splitSources({
        ...dto,
        splits: [
          { accountId: 'a', amount: 50 },
          { accountId: 'b', amount: 20 },
        ],
      }),
    ).toThrow();
    expect(() =>
      splitSources({
        ...dto,
        splits: [
          { accountId: 'a', amount: 50 },
          { accountId: 'a', amount: 25 },
        ],
      }),
    ).toThrow();
  });
});
