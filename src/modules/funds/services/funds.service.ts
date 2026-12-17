import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
import { ErrorCode } from '../../../common/constants/error-codes';
import { DEFAULT_SYNC_STATUS } from '../../../common/constants/sync-status.constants';
import { TransactionType } from '../../../common/enums/transaction-type.enum';
import {
  BadRequestAppException,
  NotFoundAppException,
} from '../../../common/exceptions/app.exception';
import { AccountEntity, FundEntity, TransactionEntity } from '../../../database/entities';
import { saveLinkedPair } from '../../ledger/linked-pair.util';
import { LedgerService } from '../../ledger/services/ledger.service';
import { CurrencyService } from '../../reference/services/currency.service';
import { CreateFundDto } from '../dto/create-fund.dto';
import { QueryFundsDto } from '../dto/query-funds.dto';
import { UpdateFundDto } from '../dto/update-fund.dto';
import { FundsTransactionsService } from './funds-transactions.service';

@Injectable()
export class FundsService {
  constructor(
    @InjectRepository(FundEntity)
    private readonly fundRepository: Repository<FundEntity>,
    @InjectRepository(AccountEntity)
    private readonly accountRepository: Repository<AccountEntity>,
    private readonly ledgerService: LedgerService,
    private readonly currencyService: CurrencyService,
    private readonly fundsTransactionsService: FundsTransactionsService,
  ) {}

  /**
   * Retrieves logical funds for the active profile space.
   */
  async findAll(profileId: string, query: QueryFundsDto): Promise<FundEntity[]> {
    const qb = this.fundRepository
      .createQueryBuilder('fund')
      .where('fund.profile_id = :profileId', { profileId });

    if (!query.includeArchived) {
      qb.andWhere('fund.archived_at IS NULL');
    }

    if (query.type) {
      qb.andWhere('fund.type = :type', { type: query.type });
    }

    qb.orderBy('fund.is_default', 'DESC').addOrderBy('fund.name', 'ASC');

    const funds = await qb.getMany();
    const balanceMap = await this.ledgerService.getFundBalances(profileId);

    return funds.map((fund) => {
      fund.currentBalance = balanceMap.get(fund.id) ?? 0;
      return fund;
    });
  }

  /**
   * Finds a specific logical fund by ID and verifies profile ownership.
   */
  async findOne(profileId: string, id: string): Promise<FundEntity> {
    const fund = await this.fundRepository.findOne({
      where: { id, profileId },
    });

    if (!fund) {
      throw new NotFoundAppException(ErrorCode.FUND_NOT_FOUND);
    }

    fund.currentBalance = await this.ledgerService.getFundBalance(profileId, id);

    return fund;
  }

  /**
   * Creates a new logical fund (bucket/envelope for money purpose).
   * Business Rules:
   * 1. If it is the first logical fund, it automatically becomes default.
   * 2. Auto-swaps existing default fund if isDefault is specified as true.
   * 3. Optional initial funding: If initialAmount > 0 is specified, takes it from sourceFundId when given, otherwise from the unassigned cash of sourceAccountId.
   */
  async create(profileId: string, dto: CreateFundDto): Promise<FundEntity> {
    return this.fundRepository.manager.transaction(async (manager) => {
      const existingCount = await manager.count(FundEntity, {
        where: { profileId, archivedAt: IsNull() },
      });

      const isFirstFund = existingCount === 0;
      const isDefault = isFirstFund ? true : (dto.isDefault ?? false);

      if (isDefault && !isFirstFund) {
        await manager.update(FundEntity, { profileId, isDefault: true }, { isDefault: false });
      }

      const fund = manager.create(FundEntity, {
        profileId,
        name: dto.name,
        type: dto.type,
        isDefault,
        icon: dto.icon ?? null,
        color: dto.color ?? null,
        notes: dto.notes ?? null,
        syncStatus: DEFAULT_SYNC_STATUS,
      });

      const savedFund = await manager.save(fund);

      let initialAmount = 0;
      // Handle optional initial funding
      if (dto.initialAmount !== undefined && dto.initialAmount > 0) {
        if (!dto.sourceAccountId) {
          throw new BadRequestAppException(ErrorCode.FUND_SOURCE_ACCOUNT_REQUIRED);
        }

        const sourceAccount = await manager.findOne(AccountEntity, {
          where: { id: dto.sourceAccountId, profileId, archivedAt: IsNull() },
        });

        if (!sourceAccount) {
          throw new NotFoundAppException(ErrorCode.ACCOUNT_NOT_FOUND);
        }

        let sourceFund: FundEntity | null = null;
        if (dto.sourceFundId) {
          sourceFund = await manager.findOne(FundEntity, {
            where: { id: dto.sourceFundId, profileId, archivedAt: IsNull() },
          });

          if (!sourceFund) {
            throw new NotFoundAppException(ErrorCode.FUND_NOT_FOUND);
          }
        }
        // No sourceFundId: the money comes from the account's unassigned cash, never from another fund.

        this.currencyService.assertValidAmount(dto.initialAmount, sourceAccount.currency);
        initialAmount = this.currencyService.round(dto.initialAmount, sourceAccount.currency);

        if (sourceFund) {
          // Intra-account purpose transfer: same locks, checks and linked legs as POST /funds/transfer.
          await this.fundsTransactionsService.transferPurpose(
            profileId,
            {
              fromFundId: sourceFund.id,
              toFundId: savedFund.id,
              fromAccountId: sourceAccount.id,
              toAccountId: sourceAccount.id,
              amount: initialAmount,
              description: `Initial funding transfer from '${sourceFund.name}' to '${savedFund.name}'`,
            },
            manager,
          );
        } else {
          await manager.findOne(AccountEntity, {
            where: { id: sourceAccount.id, profileId },
            lock: { mode: 'pessimistic_write' },
          });
          const unassigned = await this.ledgerService.getUnassignedBalance(
            profileId,
            sourceAccount.id,
            manager,
          );

          if (unassigned < initialAmount) {
            throw new BadRequestAppException(ErrorCode.FUND_INSUFFICIENT_UNASSIGNED_CASH, {
              account: sourceAccount.name,
              available: unassigned,
              currency: sourceAccount.currency,
            });
          }

          // Net-zero on the account: TRANSFER without fund out, CONTRIBUTION into this fund in.
          const leg = {
            profileId,
            accountId: sourceAccount.id,
            amount: initialAmount,
            currency: sourceAccount.currency,
            date: new Date(),
            description: `Initial capital allocation for fund '${savedFund.name}'`,
          };
          await saveLinkedPair(
            manager,
            { ...leg, fundId: null, type: TransactionType.TRANSFER },
            { ...leg, fundId: savedFund.id, type: TransactionType.CONTRIBUTION },
          );
        }
      }

      savedFund.currentBalance = initialAmount;
      return savedFund;
    });
  }

  /**
   * Updates logical fund details.
   */
  async update(profileId: string, id: string, dto: UpdateFundDto): Promise<FundEntity> {
    return this.fundRepository.manager.transaction(async (manager) => {
      const fund = await manager.findOne(FundEntity, {
        where: { id, profileId },
      });

      if (!fund) {
        throw new NotFoundAppException(ErrorCode.FUND_NOT_FOUND);
      }

      if (dto.isDefault && !fund.isDefault) {
        await manager.update(FundEntity, { profileId, isDefault: true }, { isDefault: false });
        fund.isDefault = true;
      } else if (dto.isDefault === false && fund.isDefault) {
        const activeCount = await manager.count(FundEntity, {
          where: { profileId, archivedAt: IsNull() },
        });
        if (activeCount > 1) {
          throw new BadRequestAppException(ErrorCode.FUND_DEFAULT_REQUIRED);
        }
      }

      if (dto.name !== undefined) fund.name = dto.name;
      if (dto.type !== undefined) fund.type = dto.type;
      if (dto.icon !== undefined) fund.icon = dto.icon;
      if (dto.color !== undefined) fund.color = dto.color;
      if (dto.notes !== undefined) fund.notes = dto.notes;

      const updated = await manager.save(fund);
      updated.currentBalance = await this.ledgerService.getFundBalance(profileId, id, manager);
      return updated;
    });
  }

  /**
   * Sets a logical fund as default.
   */
  async setDefault(profileId: string, id: string): Promise<FundEntity> {
    return this.fundRepository.manager.transaction(async (manager) => {
      // Serialize default/focus switches per profile; without it concurrent calls each clear, then each set.
      await manager.query('SELECT 1 FROM profiles WHERE id = $1 FOR UPDATE', [profileId]);
      const fund = await manager.findOne(FundEntity, {
        where: { id, profileId },
      });

      if (!fund) {
        throw new NotFoundAppException(ErrorCode.FUND_NOT_FOUND);
      }

      if (fund.archivedAt) {
        throw new BadRequestAppException(ErrorCode.FUND_ARCHIVED_CANNOT_BE_DEFAULT);
      }

      if (!fund.isDefault) {
        await manager.update(FundEntity, { profileId, isDefault: true }, { isDefault: false });
        fund.isDefault = true;
        await manager.save(fund);
      }

      fund.currentBalance = await this.ledgerService.getFundBalance(profileId, id, manager);
      return fund;
    });
  }

  /**
   * Returns breakdown of where this logical fund's money is physically located across physical accounts.
   */
  async getPhysicalAccountBreakdown(
    profileId: string,
    id: string,
  ): Promise<{
    fundId: string;
    totalAllocated: number;
    accountBreakdown: Array<{ accountId: string; accountName: string; allocatedAmount: number }>;
  }> {
    const fund = await this.findOne(profileId, id);
    // One ledger query, the same one the fund statement uses, so the two endpoints always agree.
    const byAccount = await this.ledgerService.getFundAccountBreakdown(profileId, fund.id);
    const accounts = byAccount.size
      ? await this.accountRepository.find({
          where: { id: In([...byAccount.keys()]), profileId },
          withDeleted: true,
        })
      : [];
    const nameOf = new Map(accounts.map((a) => [a.id, a.name]));

    const accountBreakdown = [...byAccount]
      .filter(([, allocatedAmount]) => allocatedAmount !== 0)
      .map(([accountId, allocatedAmount]) => ({
        accountId,
        accountName: nameOf.get(accountId) ?? 'Unknown Account',
        allocatedAmount,
      }))
      .sort((a, b) => a.accountName.localeCompare(b.accountName));

    return {
      fundId: fund.id,
      totalAllocated: fund.currentBalance ?? 0,
      accountBreakdown,
    };
  }

  /**
   * Archives a logical fund.
   * Business Rules:
   * 1. Default fund cannot be archived.
   * 2. Zero-balance constraint: Fund balance must be 0 before archiving.
   */
  async archive(profileId: string, id: string): Promise<FundEntity> {
    const fund = await this.findOne(profileId, id);

    if (fund.isDefault) {
      throw new BadRequestAppException(ErrorCode.FUND_DEFAULT_CANNOT_ARCHIVE);
    }

    const currentBalance = fund.currentBalance ?? 0;
    if (currentBalance !== 0) {
      throw new BadRequestAppException(ErrorCode.FUND_NON_ZERO_BALANCE_ARCHIVE, {
        balance: currentBalance.toFixed(2),
      });
    }

    fund.archivedAt = new Date();
    const saved = await this.fundRepository.save(fund);
    saved.currentBalance = 0;
    return saved;
  }

  /**
   * Unarchives a logical fund.
   */
  async unarchive(profileId: string, id: string): Promise<FundEntity> {
    const fund = await this.findOne(profileId, id);

    fund.archivedAt = null;
    const saved = await this.fundRepository.save(fund);
    saved.currentBalance = await this.ledgerService.getFundBalance(profileId, id);
    return saved;
  }

  /**
   * Soft deletes a logical fund.
   * Business Rules:
   * 1. Default fund cannot be deleted.
   * 2. Zero-balance constraint: Fund balance must be 0 before deleting.
   */
  async delete(profileId: string, id: string): Promise<void> {
    const fund = await this.findOne(profileId, id);

    if (fund.isDefault) {
      throw new BadRequestAppException(ErrorCode.FUND_DEFAULT_CANNOT_DELETE);
    }

    const currentBalance = fund.currentBalance ?? 0;
    if (currentBalance !== 0) {
      throw new BadRequestAppException(ErrorCode.FUND_NON_ZERO_BALANCE_DELETE, {
        balance: currentBalance.toFixed(2),
      });
    }

    // Invariant: Entities with transaction history must be archived, never deleted.
    const txCount = await this.fundRepository.manager.count(TransactionEntity, {
      where: { fundId: id },
    });
    if (txCount > 0) {
      throw new BadRequestAppException(ErrorCode.FUND_HAS_TRANSACTIONS, {
        name: fund.name,
        count: txCount,
      });
    }

    await this.fundRepository.softDelete(id);
  }
}
