import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import Decimal from 'decimal.js';
import { DataSource, EntityManager, IsNull, Repository } from 'typeorm';
import { ErrorCode } from '../../../common/constants/error-codes';
import { DEFAULT_SYNC_STATUS } from '../../../common/constants/sync-status.constants';
import { TransactionType } from '../../../common/enums/transaction-type.enum';
import {
  BadRequestAppException,
  NotFoundAppException,
} from '../../../common/exceptions/app.exception';
import {
  AccountEntity,
  FundEntity,
  PersonEntity,
  TransactionEntity,
} from '../../../database/entities';
import { saveLinkedPair } from '../../ledger/linked-pair.util';
import { BalanceGuardService } from '../../ledger/services/balance-guard.service';
import { LedgerService } from '../../ledger/services/ledger.service';
import { CurrencyService } from '../../reference/services/currency.service';
import { TransactionRefsService } from '../../transactions/services/transaction-refs.service';
import { DepositFundDto, MoveFundCashDto, TransferFundBalanceDto, WithdrawFundDto } from '../dto';

/** The accounts a fund payment is taken from: the one given, or each split, which must add up. */
export function splitSources(
  dto: Pick<WithdrawFundDto, 'accountId' | 'amount' | 'splits'>,
): { accountId: string; amount: number }[] {
  if (!dto.splits?.length) return [{ accountId: dto.accountId, amount: dto.amount }];
  if (new Set(dto.splits.map((s) => s.accountId)).size !== dto.splits.length)
    throw new BadRequestAppException(ErrorCode.TRANSACTION_SPLIT_DUPLICATE_ACCOUNT);
  const total = dto.splits.reduce((sum, s) => sum.plus(s.amount), new Decimal(0));
  if (!total.eq(dto.amount))
    throw new BadRequestAppException(ErrorCode.TRANSACTION_SPLIT_SUM_MISMATCH, {
      total: total.toString(),
      amount: String(dto.amount),
    });
  return dto.splits;
}

@Injectable()
export class FundsTransactionsService {
  constructor(
    @InjectRepository(FundEntity)
    private readonly fundRepository: Repository<FundEntity>,
    @InjectRepository(AccountEntity)
    private readonly accountRepository: Repository<AccountEntity>,
    @InjectRepository(TransactionEntity)
    private readonly transactionRepository: Repository<TransactionEntity>,
    @InjectRepository(PersonEntity)
    private readonly personRepository: Repository<PersonEntity>,
    private readonly ledgerService: LedgerService,
    private readonly dataSource: DataSource,
    private readonly currencyService: CurrencyService,
    private readonly balanceGuard: BalanceGuardService,
    private readonly refs: TransactionRefsService,
  ) {}

  /**
   * Transfer balance between two logical funds (UC-703).
   * Supports both Intra-Account transfers (fromAccountId === toAccountId) and Inter-Account transfers.
   * The same fund on both sides is allowed across two accounts: the fund keeps its money, in another account.
   */
  async transferPurpose(
    profileId: string,
    dto: TransferFundBalanceDto,
    outerManager?: EntityManager,
  ): Promise<{ outflowTransaction: TransactionEntity; inflowTransaction: TransactionEntity }> {
    if (dto.fromFundId === dto.toFundId && dto.fromAccountId === dto.toAccountId) {
      throw new BadRequestAppException(ErrorCode.FUND_TRANSFER_SAME_FUND);
    }

    const txDate = dto.date ? new Date(dto.date) : new Date();

    // Callers moving money in several steps pass their manager so every step commits together.
    const run = async (manager: EntityManager) => {
      // Deterministic lock acquisition to eliminate deadlocks
      const [firstAccId, secondAccId] = [dto.fromAccountId, dto.toAccountId].sort();
      await manager.findOne(AccountEntity, {
        where: { id: firstAccId, profileId },
        lock: { mode: 'pessimistic_write' },
      });
      if (firstAccId !== secondAccId) {
        await manager.findOne(AccountEntity, {
          where: { id: secondAccId, profileId },
          lock: { mode: 'pessimistic_write' },
        });
      }

      const fromFund = await manager.findOne(FundEntity, {
        where: { id: dto.fromFundId, profileId, archivedAt: IsNull() },
      });
      if (!fromFund) {
        throw new NotFoundAppException(ErrorCode.FUND_NOT_FOUND);
      }

      const toFund = await manager.findOne(FundEntity, {
        where: { id: dto.toFundId, profileId, archivedAt: IsNull() },
      });
      if (!toFund) {
        throw new NotFoundAppException(ErrorCode.FUND_NOT_FOUND);
      }

      const fromAccount = await manager.findOne(AccountEntity, {
        where: { id: dto.fromAccountId, profileId, archivedAt: IsNull() },
      });
      if (!fromAccount) {
        throw new NotFoundAppException(ErrorCode.ACCOUNT_NOT_FOUND);
      }

      const toAccount = await manager.findOne(AccountEntity, {
        where: { id: dto.toAccountId, profileId, archivedAt: IsNull() },
      });
      if (!toAccount) {
        throw new NotFoundAppException(ErrorCode.ACCOUNT_NOT_FOUND);
      }

      this.currencyService.assertValidAmount(dto.amount, fromAccount.currency);
      dto.amount = this.currencyService.round(dto.amount, fromAccount.currency);

      // Verify fund balance in source account inside transaction
      const fundBalanceInSourceAccount = await this.ledgerService.getFundBalanceInAccount(
        profileId,
        fromFund.id,
        fromAccount.id,
        manager,
      );
      if (fundBalanceInSourceAccount < dto.amount) {
        throw new BadRequestAppException(ErrorCode.FUND_INSUFFICIENT_BALANCE_IN_ACCOUNT, {
          fund: fromFund.name,
          account: fromAccount.name,
          available: fundBalanceInSourceAccount,
          currency: fromAccount.currency,
        });
      }

      // If inter-account transfer, check physical source account balance
      if (fromAccount.id !== toAccount.id) {
        await this.balanceGuard.assertSpendable(manager, profileId, fromAccount, dto.amount);

        if (fromAccount.currency !== toAccount.currency) {
          throw new BadRequestAppException(ErrorCode.ACCOUNT_TRANSFER_CURRENCY_MISMATCH, {
            from: fromAccount.currency,
            to: toAccount.currency,
          });
        }
      }

      const description =
        dto.description ||
        (fromFund.id === toFund.id
          ? `Fund '${fromFund.name}' moved from '${fromAccount.name}' to '${toAccount.name}'`
          : `Purpose transfer from fund '${fromFund.name}' to '${toFund.name}'`);
      // Outflow from the source fund & account, inflow into the destination fund & account.
      const [savedOutflow, savedInflow] = await saveLinkedPair(
        manager,
        {
          profileId,
          accountId: fromAccount.id,
          fundId: fromFund.id,
          type: TransactionType.TRANSFER,
          amount: dto.amount,
          currency: fromAccount.currency,
          date: txDate,
          description,
        },
        {
          profileId,
          accountId: toAccount.id,
          fundId: toFund.id,
          type: TransactionType.CONTRIBUTION,
          amount: dto.amount,
          currency: toAccount.currency,
          date: txDate,
          description,
        },
      );

      return { outflowTransaction: savedOutflow, inflowTransaction: savedInflow };
    };
    return outerManager ? run(outerManager) : this.dataSource.transaction(run);
  }

  /**
   * Moves cash of one account between a fund and the money no fund holds. 'in' sets unassigned
   * cash aside in the fund, 'out' releases it. Net zero on the account: a linked pair, so a
   * reversal undoes both legs.
   */
  async moveUnassigned(
    profileId: string,
    fundId: string,
    dto: MoveFundCashDto,
    direction: 'in' | 'out',
    outerManager?: EntityManager,
  ): Promise<{ outflowTransaction: TransactionEntity; inflowTransaction: TransactionEntity }> {
    const run = async (manager: EntityManager) => {
      const fund = await manager.findOne(FundEntity, {
        where: { id: fundId, profileId, archivedAt: IsNull() },
      });
      if (!fund) {
        throw new NotFoundAppException(ErrorCode.FUND_NOT_FOUND);
      }
      const account = await this.balanceGuard.lockActiveAccount(manager, profileId, dto.accountId);
      this.currencyService.assertValidAmount(dto.amount, account.currency);
      const amount = this.currencyService.round(dto.amount, account.currency);

      const available =
        direction === 'in'
          ? await this.ledgerService.getUnassignedBalance(profileId, account.id, manager)
          : await this.ledgerService.getFundBalanceInAccount(
              profileId,
              fund.id,
              account.id,
              manager,
            );
      if (available < amount) {
        throw new BadRequestAppException(
          direction === 'in'
            ? ErrorCode.FUND_INSUFFICIENT_UNASSIGNED_CASH
            : ErrorCode.FUND_INSUFFICIENT_BALANCE_IN_ACCOUNT,
          { fund: fund.name, account: account.name, available, currency: account.currency },
        );
      }

      const leg = {
        profileId,
        accountId: account.id,
        amount,
        currency: account.currency,
        date: dto.date ? new Date(dto.date) : new Date(),
        description:
          dto.description ||
          (direction === 'in'
            ? `Money set aside in fund '${fund.name}'`
            : `Money released from fund '${fund.name}'`),
      };
      const [outflowTransaction, inflowTransaction] = await saveLinkedPair(
        manager,
        { ...leg, fundId: direction === 'in' ? null : fund.id, type: TransactionType.TRANSFER },
        { ...leg, fundId: direction === 'in' ? fund.id : null, type: TransactionType.CONTRIBUTION },
      );
      return { outflowTransaction, inflowTransaction };
    };
    return outerManager ? run(outerManager) : this.dataSource.transaction(run);
  }

  /**
   * Deposit money into a fund via a physical account (UC-702 Inflow).
   * Optionally attaches a person/contact and a category.
   */
  async deposit(
    profileId: string,
    fundId: string,
    dto: DepositFundDto,
  ): Promise<TransactionEntity> {
    const fund = await this.fundRepository.findOne({
      where: { id: fundId, profileId, archivedAt: IsNull() },
    });
    if (!fund) {
      throw new NotFoundAppException(ErrorCode.FUND_NOT_FOUND);
    }

    const account = await this.accountRepository.findOne({
      where: { id: dto.accountId, profileId, archivedAt: IsNull() },
    });
    if (!account) {
      throw new NotFoundAppException(ErrorCode.ACCOUNT_NOT_FOUND);
    }

    let person: PersonEntity | undefined;
    if (dto.personId) {
      const foundPerson = await this.personRepository.findOne({
        where: { id: dto.personId, profileId },
      });
      if (!foundPerson) {
        throw new NotFoundAppException(ErrorCode.PERSON_NOT_FOUND);
      }
      person = foundPerson;
    }

    const category = dto.categorySlug
      ? await this.refs.category(profileId, dto.categorySlug)
      : undefined;
    if (dto.placeId) await this.refs.place(profileId, dto.placeId);
    if (dto.collectionId) await this.refs.openCollection(profileId, dto.collectionId);

    this.currencyService.assertValidAmount(dto.amount, account.currency);
    const validAmount = this.currencyService.round(dto.amount, account.currency);

    const transaction = this.transactionRepository.create({
      profileId,
      accountId: account.id,
      fundId: fund.id,
      type: TransactionType.CONTRIBUTION,
      amount: validAmount,
      currency: account.currency,
      categorySlug: category?.slug,
      placeId: dto.placeId ?? null,
      collectionId: dto.collectionId ?? null,
      date: dto.date ? new Date(dto.date) : new Date(),
      description: dto.description || `Deposit to fund '${fund.name}'`,
      people: person ? [person] : undefined,
      tags: await this.refs.tags(profileId, dto.tagSlugs ?? []),
      syncStatus: DEFAULT_SYNC_STATUS,
    });

    return await this.transactionRepository.save(transaction);
  }

  /**
   * Withdraw / Spend money from a fund via a physical account (UC-702 Outflow).
   * Validates both physical account balance and fund balance in account. A payment split over
   * several accounts saves one expense per account, together or not at all: the fund's share of
   * each account is read from the entries themselves. Returns the first one.
   */
  async withdraw(
    profileId: string,
    fundId: string,
    dto: WithdrawFundDto,
  ): Promise<TransactionEntity> {
    return await this.dataSource.transaction(async (manager) => {
      const fund = await manager.findOne(FundEntity, {
        where: { id: fundId, profileId, archivedAt: IsNull() },
      });
      if (!fund) {
        throw new NotFoundAppException(ErrorCode.FUND_NOT_FOUND);
      }

      const sources = splitSources(dto);
      const parts: { account: AccountEntity; amount: number }[] = [];
      // Sorted lock order, like transfers, so two split payments can't deadlock each other.
      for (const source of [...sources].sort((a, b) => a.accountId.localeCompare(b.accountId))) {
        const account = await this.balanceGuard.lockActiveAccount(
          manager,
          profileId,
          source.accountId,
        );
        this.currencyService.assertValidAmount(source.amount, account.currency);
        const amount = this.currencyService.round(source.amount, account.currency);
        await this.balanceGuard.assertSpendable(manager, profileId, account, amount);
        const available = await this.ledgerService.getFundBalanceInAccount(
          profileId,
          fund.id,
          account.id,
          manager,
        );
        if (available < amount) {
          throw new BadRequestAppException(ErrorCode.FUND_INSUFFICIENT_BALANCE_IN_ACCOUNT, {
            fund: fund.name,
            account: account.name,
            available,
            currency: account.currency,
          });
        }
        parts.push({ account, amount });
      }

      let person: PersonEntity | undefined;
      if (dto.personId) {
        const foundPerson = await manager.findOne(PersonEntity, {
          where: { id: dto.personId, profileId },
        });
        if (!foundPerson) {
          throw new NotFoundAppException(ErrorCode.PERSON_NOT_FOUND);
        }
        person = foundPerson;
      }

      const category = dto.categorySlug
        ? await this.refs.category(profileId, dto.categorySlug, manager)
        : undefined;
      if (dto.placeId) await this.refs.place(profileId, dto.placeId);
      if (dto.collectionId) await this.refs.openCollection(profileId, dto.collectionId);

      const shared = {
        profileId,
        fundId: fund.id,
        type: TransactionType.EXPENSE,
        categorySlug: category?.slug,
        placeId: dto.placeId ?? null,
        collectionId: dto.collectionId ?? null,
        date: dto.date ? new Date(dto.date) : new Date(),
        description: dto.description || `Expense from fund '${fund.name}'`,
        people: person ? [person] : undefined,
        tags: await this.refs.tags(profileId, dto.tagSlugs ?? []),
        syncStatus: DEFAULT_SYNC_STATUS,
      };
      const [first] = await manager.save(
        TransactionEntity,
        parts.map(({ account, amount }) =>
          manager.create(TransactionEntity, {
            ...shared,
            accountId: account.id,
            amount,
            currency: account.currency,
          }),
        ),
      );
      return first;
    });
  }
}
