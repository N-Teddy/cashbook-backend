import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, IsNull, Repository } from 'typeorm';
import { ErrorCode } from '../../../common/constants/error-codes';
import { GiftDirection, RepaymentDirection, TransactionType } from '../../../common/enums';
import {
  BadRequestAppException,
  NotFoundAppException,
} from '../../../common/exceptions/app.exception';
import {
  AccountEntity,
  FundEntity,
  PersonEntity,
  ProfileEntity,
  TransactionEntity,
} from '../../../database/entities';
import { BalanceGuardService } from '../../ledger/services/balance-guard.service';
import { LedgerService } from '../../ledger/services/ledger.service';
import { CurrencyService } from '../../reference/services/currency.service';
import { QueryTransactionsDto } from '../../transactions/dto';
import { TransactionQueryService } from '../../transactions/services/transaction-query.service';
import {
  BorrowMoneyDto,
  LendMoneyDto,
  RecordGiftDto,
  RecordRepaymentDto,
  RepaymentOverpayment,
  WriteOffDebtDto,
} from '../dto';

@Injectable()
export class PeopleTransactionsService {
  constructor(
    @InjectRepository(TransactionEntity)
    private readonly transactionRepository: Repository<TransactionEntity>,
    @InjectRepository(PersonEntity)
    private readonly personRepository: Repository<PersonEntity>,
    @InjectRepository(AccountEntity)
    private readonly accountRepository: Repository<AccountEntity>,
    @InjectRepository(ProfileEntity)
    private readonly profileRepository: Repository<ProfileEntity>,
    private readonly ledgerService: LedgerService,
    private readonly currencyService: CurrencyService,
    private readonly balanceGuard: BalanceGuardService,
    private readonly transactionQueryService: TransactionQueryService,
  ) {}

  /**
   * Helper to validate person ownership and retrieve entity
   */
  private async findPersonOrThrow(profileId: string, personId: string): Promise<PersonEntity> {
    const person = await this.personRepository.findOne({
      where: { id: personId, profileId },
    });
    if (!person) {
      throw new NotFoundAppException(ErrorCode.PERSON_NOT_FOUND);
    }
    return person;
  }

  /**
   * Checks the optional fund of a people entry. Outgoing money must not exceed what the fund
   * holds in the account; incoming money is simply allocated to it.
   */
  private async fundFor(
    manager: EntityManager,
    profileId: string,
    fundId: string | undefined,
    account: AccountEntity,
    outflow: number,
  ): Promise<string | undefined> {
    if (!fundId) return undefined;
    const fund = await manager.findOne(FundEntity, {
      where: { id: fundId, profileId, archivedAt: IsNull() },
    });
    if (!fund) throw new NotFoundAppException(ErrorCode.FUND_NOT_FOUND);
    if (outflow > 0) {
      const available = await this.ledgerService.getFundBalanceInAccount(
        profileId,
        fund.id,
        account.id,
        manager,
      );
      if (available < outflow) {
        throw new BadRequestAppException(ErrorCode.FUND_INSUFFICIENT_BALANCE_IN_ACCOUNT, {
          fund: fund.name,
          account: account.name,
          available,
          currency: account.currency,
        });
      }
    }
    return fund.id;
  }

  /**
   * Record money lent to a contact (Cash Outflow, Net Debt Increases)
   */
  async lend(profileId: string, personId: string, dto: LendMoneyDto): Promise<TransactionEntity> {
    const person = await this.findPersonOrThrow(profileId, personId);

    return this.transactionRepository.manager.transaction(async (manager) => {
      const account = await this.balanceGuard.lockActiveAccount(manager, profileId, dto.accountId);
      this.currencyService.assertValidAmount(dto.amount, account.currency);
      dto.amount = this.currencyService.round(dto.amount, account.currency);
      await this.balanceGuard.assertSpendable(manager, profileId, account, dto.amount);
      const fundId = await this.fundFor(manager, profileId, dto.fundId, account, dto.amount);

      const transaction = manager.create(TransactionEntity, {
        profileId,
        type: TransactionType.DEBT,
        amount: dto.amount,
        currency: account.currency,
        date: dto.date ? new Date(dto.date) : new Date(),
        description: dto.notes || `Lent money to ${person.name}`,
        accountId: dto.accountId,
        fundId,
        people: [person],
      });

      return manager.save(TransactionEntity, transaction);
    });
  }

  /**
   * Record money borrowed from a contact (Cash Inflow, Net Debt Decreases into negative)
   */
  async borrow(
    profileId: string,
    personId: string,
    dto: BorrowMoneyDto,
  ): Promise<TransactionEntity> {
    const person = await this.findPersonOrThrow(profileId, personId);

    return this.transactionRepository.manager.transaction(async (manager) => {
      // An inflow needs no balance check, but must not land in an archived account.
      const account = await this.balanceGuard.lockActiveAccount(manager, profileId, dto.accountId);
      this.currencyService.assertValidAmount(dto.amount, account.currency);
      dto.amount = this.currencyService.round(dto.amount, account.currency);
      const fundId = await this.fundFor(manager, profileId, dto.fundId, account, 0);

      const transaction = manager.create(TransactionEntity, {
        profileId,
        type: TransactionType.DEBT,
        amount: -Math.abs(dto.amount),
        currency: account.currency,
        date: dto.date ? new Date(dto.date) : new Date(),
        description: dto.notes || `Borrowed money from ${person.name}`,
        accountId: dto.accountId,
        fundId,
        people: [person],
      });

      return manager.save(TransactionEntity, transaction);
    });
  }

  /**
   * Record repayment for lent or borrowed money
   */
  async repay(
    profileId: string,
    personId: string,
    dto: RecordRepaymentDto,
  ): Promise<TransactionEntity> {
    const person = await this.findPersonOrThrow(profileId, personId);

    return this.transactionRepository.manager.transaction(async (manager) => {
      const account = await this.balanceGuard.lockActiveAccount(manager, profileId, dto.accountId);
      this.currencyService.assertValidAmount(dto.amount, account.currency);
      dto.amount = this.currencyService.round(dto.amount, account.currency);

      const received = dto.direction === RepaymentDirection.RECEIVED;
      const { netBalance } = await this.ledgerService.getPersonDebtSummary(
        profileId,
        personId,
        manager,
      );
      // Positive net = contact owes user; a repayment can only settle the side that owes.
      const outstanding = Math.max(0, received ? netBalance : -netBalance);
      let giftExcess = 0;
      if (dto.amount > outstanding) {
        if (!dto.overpayment) {
          throw new BadRequestAppException(ErrorCode.PERSON_REPAYMENT_EXCEEDS_DEBT, {
            amount: dto.amount,
            outstanding,
            extra: this.currencyService.round(dto.amount - outstanding, account.currency),
          });
        }
        if (dto.overpayment === RepaymentOverpayment.GIFT) {
          giftExcess = this.currencyService.round(dto.amount - outstanding, account.currency);
        }
      }

      let amount = dto.amount - giftExcess;
      let description = dto.notes;

      if (received) {
        // Contact pays back money owed to user (Account Inflow)
        description = description || `Repayment received from ${person.name}`;
      } else {
        // User pays back money owed to contact (Account Outflow)
        await this.balanceGuard.assertSpendable(manager, profileId, account, dto.amount);
        amount = -Math.abs(amount);
        description = description || `Repayment paid to ${person.name}`;
      }
      if (received) amount = Math.abs(amount);
      const fundId = await this.fundFor(
        manager,
        profileId,
        dto.fundId,
        account,
        received ? 0 : dto.amount,
      );

      const date = dto.date ? new Date(dto.date) : new Date();
      let saved: TransactionEntity | null = null;
      if (amount !== 0) {
        saved = await manager.save(
          manager.create(TransactionEntity, {
            profileId,
            type: TransactionType.ADJUSTMENT,
            amount,
            currency: account.currency,
            date,
            description,
            accountId: dto.accountId,
            fundId,
            people: [person],
          }),
        );
      }
      if (giftExcess > 0) {
        // Same sign convention as gift(): given = positive outflow, received = negative inflow.
        const gift = await manager.save(
          manager.create(TransactionEntity, {
            profileId,
            type: TransactionType.GIFT,
            amount: received ? -giftExcess : giftExcess,
            currency: account.currency,
            date,
            description: received
              ? `Overpayment from ${person.name} kept as a gift`
              : `Overpayment to ${person.name} given as a gift`,
            accountId: dto.accountId,
            fundId,
            people: [person],
          }),
        );
        saved ??= gift;
      }
      return saved as TransactionEntity;
    });
  }

  /**
   * Record a financial gift given to or received from a contact (Debt Neutral)
   */
  async gift(profileId: string, personId: string, dto: RecordGiftDto): Promise<TransactionEntity> {
    const person = await this.findPersonOrThrow(profileId, personId);

    return this.transactionRepository.manager.transaction(async (manager) => {
      const account = await this.balanceGuard.lockActiveAccount(manager, profileId, dto.accountId);
      this.currencyService.assertValidAmount(dto.amount, account.currency);
      dto.amount = this.currencyService.round(dto.amount, account.currency);

      let amount = dto.amount;
      let description = dto.notes;

      if (dto.direction === GiftDirection.GIVEN) {
        // User gave gift to contact (Account Outflow)
        await this.balanceGuard.assertSpendable(manager, profileId, account, dto.amount);
        amount = Math.abs(dto.amount);
        description = description || `Gift given to ${person.name}`;
      } else {
        // User received gift from contact (Account Inflow)
        amount = -Math.abs(dto.amount);
        description = description || `Gift received from ${person.name}`;
      }
      const fundId = await this.fundFor(
        manager,
        profileId,
        dto.fundId,
        account,
        dto.direction === GiftDirection.GIVEN ? dto.amount : 0,
      );

      const transaction = manager.create(TransactionEntity, {
        profileId,
        type: TransactionType.GIFT,
        amount,
        currency: account.currency,
        date: dto.date ? new Date(dto.date) : new Date(),
        description,
        accountId: dto.accountId,
        fundId,
        people: [person],
      });

      return manager.save(TransactionEntity, transaction);
    });
  }

  /**
   * Forgive or write off outstanding debt for a contact (Cash Neutral)
   */
  async writeOff(
    profileId: string,
    personId: string,
    dto: WriteOffDebtDto,
  ): Promise<TransactionEntity> {
    const person = await this.findPersonOrThrow(profileId, personId);
    const debtSummary = await this.ledgerService.getPersonDebtSummary(profileId, personId);

    if (debtSummary.netBalance === 0) {
      throw new BadRequestAppException(ErrorCode.PERSON_NO_DEBT_TO_WRITE_OFF, {
        name: person.name,
      });
    }

    const outstanding = Math.abs(debtSummary.netBalance);
    let writeOffAmount = dto.amount ?? outstanding;
    if (writeOffAmount > outstanding) {
      throw new BadRequestAppException(ErrorCode.PERSON_WRITE_OFF_EXCEEDS_DEBT, {
        amount: writeOffAmount,
        outstanding,
      });
    }

    const profile = await this.profileRepository.findOneOrFail({ where: { id: profileId } });
    // Cash-neutral, but the row still needs an account: prefer the default, never an archived one.
    const defaultAccount = await this.accountRepository.findOne({
      where: { profileId, archivedAt: IsNull() },
      order: { isDefault: 'DESC', createdAt: 'ASC' },
    });
    if (!defaultAccount) {
      throw new NotFoundAppException(ErrorCode.PERSON_NO_ACTIVE_ACCOUNT);
    }

    const targetCurrency = profile.currency;
    this.currencyService.assertValidAmount(writeOffAmount, targetCurrency);
    writeOffAmount = this.currencyService.round(writeOffAmount, targetCurrency);

    const transaction = this.transactionRepository.create({
      profileId,
      type: TransactionType.WRITE_OFF,
      // Signed like the net balance, so forgiving moves it toward zero in both directions.
      amount: Math.sign(debtSummary.netBalance) * writeOffAmount,
      currency: targetCurrency,
      date: dto.date ? new Date(dto.date) : new Date(),
      description: dto.notes,
      accountId: defaultAccount.id,
      people: [person],
    });

    return this.transactionRepository.save(transaction);
  }

  /**
   * Get paginated transaction history for a specific contact
   */
  async getPersonTransactions(profileId: string, personId: string, query: QueryTransactionsDto) {
    await this.findPersonOrThrow(profileId, personId);
    // Same list, filters and relations as GET /transactions, pinned to this contact.
    return this.transactionQueryService.findAll(profileId, { ...query, personId });
  }
}
