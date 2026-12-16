import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { GiftDirection, RepaymentDirection, TransactionType } from '../../../common/enums';
import { applyPagination } from '../../../common/utils/pagination.util';
import {
  AccountEntity,
  PersonEntity,
  ProfileEntity,
  TransactionEntity,
} from '../../../database/entities';
import { LedgerService } from '../../ledger/services/ledger.service';
import { CurrencyService } from '../../reference/services/currency.service';
import { QueryTransactionsDto } from '../../transactions/dto';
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
  ) {}

  /**
   * Helper to validate person ownership and retrieve entity
   */
  private async findPersonOrThrow(profileId: string, personId: string): Promise<PersonEntity> {
    const person = await this.personRepository.findOne({
      where: { id: personId, profileId },
    });
    if (!person) {
      throw new NotFoundException(`Person with ID '${personId}' not found`);
    }
    return person;
  }

  /**
   * Helper to validate account ownership and retrieve entity
   */
  private async findAccountOrThrow(profileId: string, accountId: string): Promise<AccountEntity> {
    const account = await this.accountRepository.findOne({
      where: { id: accountId, profileId },
    });
    if (!account) {
      throw new NotFoundException(`Account with ID '${accountId}' not found`);
    }
    return account;
  }

  /**
   * Record money lent to a contact (Cash Outflow, Net Debt Increases)
   */
  async lend(profileId: string, personId: string, dto: LendMoneyDto): Promise<TransactionEntity> {
    const person = await this.findPersonOrThrow(profileId, personId);
    await this.findAccountOrThrow(profileId, dto.accountId);

    return this.transactionRepository.manager.transaction(async (manager) => {
      const account = await manager.findOne(AccountEntity, {
        where: { id: dto.accountId, profileId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!account) {
        throw new NotFoundException(`Account with ID '${dto.accountId}' not found`);
      }

      this.currencyService.assertValidAmount(dto.amount, account.currency);
      dto.amount = this.currencyService.round(dto.amount, account.currency);

      const accountBalance = await this.ledgerService.getAccountBalance(
        profileId,
        dto.accountId,
        manager,
      );
      if (accountBalance < dto.amount) {
        throw new BadRequestException(
          `Insufficient balance in account '${account.name}'. Current: ${accountBalance}, Required: ${dto.amount}`,
        );
      }

      const transaction = manager.create(TransactionEntity, {
        profileId,
        type: TransactionType.DEBT,
        amount: dto.amount,
        currency: account.currency,
        date: dto.date ? new Date(dto.date) : new Date(),
        description: dto.notes || `Lent money to ${person.name}`,
        accountId: dto.accountId,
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
    const account = await this.findAccountOrThrow(profileId, dto.accountId);

    this.currencyService.assertValidAmount(dto.amount, account.currency);
    dto.amount = this.currencyService.round(dto.amount, account.currency);

    const transaction = this.transactionRepository.create({
      profileId,
      type: TransactionType.DEBT,
      amount: -Math.abs(dto.amount),
      currency: account.currency,
      date: dto.date ? new Date(dto.date) : new Date(),
      description: dto.notes || `Borrowed money from ${person.name}`,
      accountId: dto.accountId,
      people: [person],
    });

    return this.transactionRepository.save(transaction);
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
    await this.findAccountOrThrow(profileId, dto.accountId);

    return this.transactionRepository.manager.transaction(async (manager) => {
      const account = await manager.findOne(AccountEntity, {
        where: { id: dto.accountId, profileId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!account) {
        throw new NotFoundException(`Account with ID '${dto.accountId}' not found`);
      }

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
          throw new BadRequestException(
            `Repayment of ${dto.amount} is above the outstanding debt of ${outstanding}. Set overpayment to 'gift' or 'new_debt' to say what the extra ${this.currencyService.round(dto.amount - outstanding, account.currency)} is.`,
          );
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
        const accountBalance = await this.ledgerService.getAccountBalance(
          profileId,
          dto.accountId,
          manager,
        );
        if (accountBalance < dto.amount) {
          throw new BadRequestException(
            `Insufficient balance in account '${account.name}'. Current: ${accountBalance}, Required: ${dto.amount}`,
          );
        }
        amount = -Math.abs(amount);
        description = description || `Repayment paid to ${person.name}`;
      }
      if (received) amount = Math.abs(amount);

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
    await this.findAccountOrThrow(profileId, dto.accountId);

    return this.transactionRepository.manager.transaction(async (manager) => {
      const account = await manager.findOne(AccountEntity, {
        where: { id: dto.accountId, profileId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!account) {
        throw new NotFoundException(`Account with ID '${dto.accountId}' not found`);
      }

      this.currencyService.assertValidAmount(dto.amount, account.currency);
      dto.amount = this.currencyService.round(dto.amount, account.currency);

      let amount = dto.amount;
      let description = dto.notes;

      if (dto.direction === GiftDirection.GIVEN) {
        // User gave gift to contact (Account Outflow)
        const accountBalance = await this.ledgerService.getAccountBalance(
          profileId,
          dto.accountId,
          manager,
        );
        if (accountBalance < dto.amount) {
          throw new BadRequestException(
            `Insufficient balance in account '${account.name}'. Current: ${accountBalance}, Required: ${dto.amount}`,
          );
        }
        amount = Math.abs(dto.amount);
        description = description || `Gift given to ${person.name}`;
      } else {
        // User received gift from contact (Account Inflow)
        amount = -Math.abs(dto.amount);
        description = description || `Gift received from ${person.name}`;
      }

      const transaction = manager.create(TransactionEntity, {
        profileId,
        type: TransactionType.GIFT,
        amount,
        currency: account.currency,
        date: dto.date ? new Date(dto.date) : new Date(),
        description,
        accountId: dto.accountId,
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
      throw new BadRequestException(
        `Person '${person.name}' has no outstanding net debt to write off.`,
      );
    }

    const outstanding = Math.abs(debtSummary.netBalance);
    let writeOffAmount = dto.amount ?? outstanding;
    if (writeOffAmount > outstanding) {
      throw new BadRequestException(
        `Write-off amount (${writeOffAmount}) exceeds outstanding net debt (${outstanding}).`,
      );
    }

    const profile = await this.profileRepository.findOne({ where: { id: profileId } });
    // Cash-neutral, but the row still needs an account: prefer the default, never an archived one.
    const defaultAccount = await this.accountRepository.findOne({
      where: { profileId, archivedAt: IsNull() },
      order: { isDefault: 'DESC', createdAt: 'ASC' },
    });
    if (!defaultAccount) {
      throw new NotFoundException(`No active account found for profile '${profileId}'`);
    }

    const targetCurrency = profile?.currency || defaultAccount.currency || 'XAF';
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

    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const qb = this.transactionRepository
      .createQueryBuilder('transaction')
      .innerJoin('transaction.people', 'person', 'person.id = :personId', { personId })
      .leftJoinAndSelect('transaction.account', 'account')
      .where('transaction.profile_id = :profileId', { profileId });

    if (!query.includeArchived) {
      qb.andWhere('transaction.archived_at IS NULL');
    }

    qb.orderBy('transaction.date', 'DESC').addOrderBy('transaction.createdAt', 'DESC');

    applyPagination(qb, { page, limit });
    const [items, total] = await qb.getManyAndCount();

    return {
      data: items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }
}
