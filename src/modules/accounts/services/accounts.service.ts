import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { ErrorCode } from '../../../common/constants/error-codes';
import { DEFAULT_SYNC_STATUS } from '../../../common/constants/sync-status.constants';
import { TransactionType } from '../../../common/enums/transaction-type.enum';
import {
  BadRequestAppException,
  NotFoundAppException,
} from '../../../common/exceptions/app.exception';
import {
  AccountEntity,
  ProfileEntity,
  TransactionEntity,
  TransactionSplitSourceEntity,
} from '../../../database/entities';
import { LedgerService } from '../../ledger/services/ledger.service';
import { CurrencyService } from '../../reference/services/currency.service';
import { CreateAccountDto } from '../dto/create-account.dto';
import { QueryAccountsDto } from '../dto/query-accounts.dto';
import { UpdateAccountDto } from '../dto/update-account.dto';

@Injectable()
export class AccountsService {
  constructor(
    @InjectRepository(AccountEntity)
    private readonly accountRepository: Repository<AccountEntity>,
    @InjectRepository(ProfileEntity)
    private readonly profileRepository: Repository<ProfileEntity>,
    private readonly ledgerService: LedgerService,
    private readonly currencyService: CurrencyService,
  ) {}

  /**
   * Retrieves accounts for the active profile with optional filtering.
   */
  async findAll(profileId: string, query: QueryAccountsDto): Promise<AccountEntity[]> {
    const qb = this.accountRepository
      .createQueryBuilder('account')
      .where('account.profile_id = :profileId', { profileId });

    if (!query.includeArchived) {
      qb.andWhere('account.archived_at IS NULL');
    }

    if (query.type) {
      qb.andWhere('account.type = :type', { type: query.type });
    }

    qb.orderBy('account.is_default', 'DESC').addOrderBy('account.name', 'ASC');

    const accounts = await qb.getMany();
    const [balanceMap, allocatedMap] = await Promise.all([
      this.ledgerService.getAccountBalances(profileId),
      this.ledgerService.getAllocatedBalances(profileId),
    ]);

    return accounts.map((account) => {
      account.currentBalance = balanceMap.get(account.id) ?? 0;
      account.allocatedBalance = allocatedMap.get(account.id) ?? 0;
      return account;
    });
  }

  /**
   * Finds a specific account by ID and verifies profile ownership.
   */
  async findOne(profileId: string, id: string): Promise<AccountEntity> {
    const account = await this.accountRepository.findOne({
      where: { id, profileId },
    });

    if (!account) {
      throw new NotFoundAppException(ErrorCode.ACCOUNT_NOT_FOUND);
    }

    const [balance, allocated] = await Promise.all([
      this.ledgerService.getAccountBalance(profileId, id),
      this.ledgerService.getAllocatedBalances(profileId, undefined, id),
    ]);
    account.currentBalance = balance;
    account.allocatedBalance = allocated.get(id) ?? 0;
    return account;
  }

  /**
   * Creates a new physical account under the active profile space.
   * Business Rules:
   * 1. Currency must match the active profile's base currency.
   * 2. If it's the first account for the profile, it automatically becomes default.
   * 3. Auto-swaps existing default account if isDefault is specified as true.
   */
  async create(profileId: string, dto: CreateAccountDto): Promise<AccountEntity> {
    const profile = await this.profileRepository.findOne({
      where: { id: profileId },
      select: { id: true, currency: true },
    });
    if (!profile) {
      throw new NotFoundAppException(ErrorCode.PROFILE_NOT_FOUND);
    }

    // 1. Currency Lock & Validity Enforcement
    this.currencyService.assertValidCurrency(dto.currency);
    if (
      dto.initialBalance &&
      !this.currencyService.validateAmountPrecision(dto.initialBalance, dto.currency)
    ) {
      throw new BadRequestAppException(ErrorCode.ACCOUNT_AMOUNT_TOO_PRECISE, {
        amount: dto.initialBalance,
        currency: dto.currency,
      });
    }
    if (profile.currency !== dto.currency) {
      throw new BadRequestAppException(ErrorCode.ACCOUNT_CURRENCY_MISMATCH, {
        currency: dto.currency,
        profileCurrency: profile.currency,
      });
    }

    return this.accountRepository.manager.transaction(async (manager) => {
      const existingCount = await manager.count(AccountEntity, {
        where: { profileId, archivedAt: IsNull() },
      });

      const isFirstAccount = existingCount === 0;
      const isDefault = isFirstAccount ? true : (dto.isDefault ?? false);

      // 2. Default Auto-Swap Logic
      if (isDefault && !isFirstAccount) {
        await manager.update(AccountEntity, { profileId, isDefault: true }, { isDefault: false });
      }

      const account = manager.create(AccountEntity, {
        profileId,
        name: dto.name,
        type: dto.type,
        currency: dto.currency,
        accountNumber: dto.accountNumber ?? null,
        institutionName: dto.institutionName ?? null,
        isDefault,
        icon: dto.icon ?? null,
        color: dto.color ?? null,
        notes: dto.notes ?? null,
        syncStatus: DEFAULT_SYNC_STATUS,
      });

      const savedAccount = await manager.save(account);

      // Record starting balance as an initial opening transaction if provided
      if (dto.initialBalance && Number(dto.initialBalance) > 0) {
        const openingTx = manager.create(TransactionEntity, {
          profileId,
          accountId: savedAccount.id,
          type: TransactionType.ADJUSTMENT,
          amount: Number(dto.initialBalance),
          currency: dto.currency,
          date: new Date(),
          description: 'Starting Balance',
          syncStatus: DEFAULT_SYNC_STATUS,
        });
        await manager.save(openingTx);
        savedAccount.currentBalance = Number(dto.initialBalance);
      } else {
        savedAccount.currentBalance = 0;
      }

      return savedAccount;
    });
  }

  /**
   * Updates account details.
   * Business Rules:
   * 1. Currency is locked and immutable.
   * 2. Auto-swaps default account if isDefault is updated to true.
   */
  async update(profileId: string, id: string, dto: UpdateAccountDto): Promise<AccountEntity> {
    return this.accountRepository.manager.transaction(async (manager) => {
      const account = await manager.findOne(AccountEntity, {
        where: { id, profileId },
      });

      if (!account) {
        throw new NotFoundAppException(ErrorCode.ACCOUNT_NOT_FOUND);
      }

      if (dto.isDefault && !account.isDefault) {
        await manager.update(AccountEntity, { profileId, isDefault: true }, { isDefault: false });
        account.isDefault = true;
      } else if (dto.isDefault === false && account.isDefault) {
        throw new BadRequestAppException(ErrorCode.ACCOUNT_DEFAULT_REQUIRED);
      }

      if (dto.name !== undefined) account.name = dto.name;
      if (dto.type !== undefined) account.type = dto.type;
      if (dto.accountNumber !== undefined) account.accountNumber = dto.accountNumber;
      if (dto.institutionName !== undefined) account.institutionName = dto.institutionName;
      if (dto.icon !== undefined) account.icon = dto.icon;
      if (dto.color !== undefined) account.color = dto.color;
      if (dto.notes !== undefined) account.notes = dto.notes;

      const saved = await manager.save(account);
      saved.currentBalance = await this.ledgerService.getAccountBalance(profileId, id, manager);
      return saved;
    });
  }

  /**
   * Sets an account as the default account for the active profile space.
   */
  async setDefault(profileId: string, id: string): Promise<AccountEntity> {
    return this.accountRepository.manager.transaction(async (manager) => {
      // Serialize default/focus switches per profile; without it concurrent calls each clear, then each set.
      await manager.query('SELECT 1 FROM profiles WHERE id = $1 FOR UPDATE', [profileId]);
      const account = await manager.findOne(AccountEntity, {
        where: { id, profileId },
      });

      if (!account) {
        throw new NotFoundAppException(ErrorCode.ACCOUNT_NOT_FOUND);
      }

      if (account.archivedAt) {
        throw new BadRequestAppException(ErrorCode.ACCOUNT_ARCHIVED_CANNOT_BE_DEFAULT);
      }

      if (!account.isDefault) {
        await manager.update(AccountEntity, { profileId, isDefault: true }, { isDefault: false });
        account.isDefault = true;
        await manager.save(account);
      }

      account.currentBalance = await this.ledgerService.getAccountBalance(profileId, id, manager);
      return account;
    });
  }

  /**
   * Archives an account. Default account cannot be archived.
   * Business Rules:
   * 1. Default account cannot be archived.
   * 2. Zero-balance constraint: Account balance must be 0 before archiving.
   */
  async archive(profileId: string, id: string): Promise<AccountEntity> {
    const account = await this.findOne(profileId, id);

    if (account.isDefault) {
      throw new BadRequestAppException(ErrorCode.ACCOUNT_DEFAULT_CANNOT_ARCHIVE);
    }

    const currentBalance = await this.ledgerService.getAccountBalance(profileId, id);
    if (currentBalance !== 0) {
      throw new BadRequestAppException(ErrorCode.ACCOUNT_NON_ZERO_BALANCE_ARCHIVE, {
        balance: currentBalance.toFixed(2),
      });
    }

    account.archivedAt = new Date();
    return this.accountRepository.save(account);
  }

  /**
   * Unarchives an account.
   */
  async unarchive(profileId: string, id: string): Promise<AccountEntity> {
    const account = await this.findOne(profileId, id);

    account.archivedAt = null;
    const saved = await this.accountRepository.save(account);
    saved.currentBalance = account.currentBalance;
    saved.allocatedBalance = account.allocatedBalance;
    return saved;
  }

  /**
   * Soft deletes an account.
   * Business Rules:
   * 1. Default account cannot be deleted.
   * 2. Zero-balance constraint: Account balance must be 0 before deleting.
   */
  async delete(profileId: string, id: string): Promise<void> {
    const account = await this.findOne(profileId, id);

    if (account.isDefault) {
      throw new BadRequestAppException(ErrorCode.ACCOUNT_DEFAULT_CANNOT_DELETE);
    }

    const currentBalance = await this.ledgerService.getAccountBalance(profileId, id);
    if (currentBalance !== 0) {
      throw new BadRequestAppException(ErrorCode.ACCOUNT_NON_ZERO_BALANCE_DELETE, {
        balance: currentBalance.toFixed(2),
      });
    }

    // Invariant: Entities with transaction history must be archived, never deleted.
    const txCount = await this.accountRepository.manager.count(TransactionEntity, {
      where: { accountId: id },
    });
    const splitCount = await this.accountRepository.manager.count(TransactionSplitSourceEntity, {
      where: { accountId: id },
    });
    const totalTx = txCount + splitCount;
    if (totalTx > 0) {
      throw new BadRequestAppException(ErrorCode.ACCOUNT_HAS_TRANSACTIONS, {
        name: account.name,
        count: totalTx,
      });
    }

    await this.accountRepository.softDelete(id);
  }
}
