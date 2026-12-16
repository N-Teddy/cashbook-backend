import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
import { DEFAULT_SYNC_STATUS } from '../../../common/constants/sync-status.constants';
import { TransactionType } from '../../../common/enums/transaction-type.enum';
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
      throw new NotFoundException(`Logical fund with ID '${id}' not found`);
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
          throw new BadRequestException(
            'sourceAccountId is required when initialAmount is specified',
          );
        }

        const sourceAccount = await manager.findOne(AccountEntity, {
          where: { id: dto.sourceAccountId, profileId, archivedAt: IsNull() },
        });

        if (!sourceAccount) {
          throw new NotFoundException(
            `Source account with ID '${dto.sourceAccountId}' not found or is archived`,
          );
        }

        let sourceFund: FundEntity | null = null;
        if (dto.sourceFundId) {
          sourceFund = await manager.findOne(FundEntity, {
            where: { id: dto.sourceFundId, profileId, archivedAt: IsNull() },
          });

          if (!sourceFund) {
            throw new NotFoundException(
              `Source fund with ID '${dto.sourceFundId}' not found or is archived`,
            );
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
            throw new BadRequestException(
              `Not enough unassigned cash in account '${sourceAccount.name}' (${unassigned} ${sourceAccount.currency} not held by any fund). Pass sourceFundId to fund it from an existing fund.`,
            );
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
        throw new NotFoundException(`Logical fund with ID '${id}' not found`);
      }

      if (dto.isDefault && !fund.isDefault) {
        await manager.update(FundEntity, { profileId, isDefault: true }, { isDefault: false });
        fund.isDefault = true;
      } else if (dto.isDefault === false && fund.isDefault) {
        const activeCount = await manager.count(FundEntity, {
          where: { profileId, archivedAt: IsNull() },
        });
        if (activeCount > 1) {
          throw new BadRequestException(
            'Cannot unset default fund directly. Set another fund as default first.',
          );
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
      const fund = await manager.findOne(FundEntity, {
        where: { id, profileId },
      });

      if (!fund) {
        throw new NotFoundException(`Logical fund with ID '${id}' not found`);
      }

      if (fund.archivedAt) {
        throw new BadRequestException('Archived funds cannot be set as default.');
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
      throw new BadRequestException(
        'Default fund cannot be archived. Please set another default fund first.',
      );
    }

    const currentBalance = await this.ledgerService.getFundBalance(profileId, id);
    if (Math.abs(currentBalance) > 0.001) {
      throw new BadRequestException(
        `Cannot archive logical fund with non-zero balance (${currentBalance.toFixed(2)}). Reallocate or expense remaining balance to zero before proceeding.`,
      );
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
  async delete(profileId: string, id: string): Promise<{ message: string }> {
    const fund = await this.findOne(profileId, id);

    if (fund.isDefault) {
      throw new BadRequestException(
        'Default fund cannot be deleted. Please set another default fund first.',
      );
    }

    const currentBalance = await this.ledgerService.getFundBalance(profileId, id);
    if (Math.abs(currentBalance) > 0.001) {
      throw new BadRequestException(
        `Cannot delete logical fund with non-zero balance (${currentBalance.toFixed(2)}). Reallocate or expense remaining balance to zero before proceeding.`,
      );
    }

    // Invariant: Entities with transaction history must be archived, never deleted.
    const txCount = await this.fundRepository.manager.count(TransactionEntity, {
      where: { fundId: id },
    });
    if (txCount > 0) {
      throw new BadRequestException(
        `Cannot delete logical fund '${fund.name}' because it has ${txCount} associated transaction(s). Please archive it instead to preserve financial history.`,
      );
    }

    await this.fundRepository.softDelete(id);
    return { message: 'Logical fund deleted successfully' };
  }
}
