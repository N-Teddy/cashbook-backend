import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { DEFAULT_SYNC_STATUS } from '../../common/constants/sync-status.constants';
import { TransactionType } from '../../common/enums/transaction-type.enum';
import { AccountEntity, FundEntity, TransactionEntity } from '../../database/entities';
import { LedgerService } from '../ledger/ledger.service';
import { CreateFundDto } from './dto/create-fund.dto';
import { FundTransferDto } from './dto/fund-transfer.dto';
import { QueryFundsDto } from './dto/query-funds.dto';
import { UpdateFundDto } from './dto/update-fund.dto';

import { FundsTransactionsService } from './funds-transactions.service';

@Injectable()
export class FundsService {
  constructor(
    @InjectRepository(FundEntity)
    private readonly fundRepository: Repository<FundEntity>,
    @InjectRepository(AccountEntity)
    private readonly accountRepository: Repository<AccountEntity>,
    private readonly ledgerService: LedgerService,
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
   * 3. Optional initial funding: If initialAmount > 0 is specified, transfers/allocates capital from sourceAccountId (and optional sourceFundId).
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
        } else {
          // If no sourceFundId is specified, locate an existing default or active fund
          sourceFund = await manager.findOne(FundEntity, {
            where: { profileId, isDefault: true, archivedAt: IsNull() },
          });
          if (sourceFund && sourceFund.id === savedFund.id) {
            const otherFunds = await manager.find(FundEntity, {
              where: { profileId, archivedAt: IsNull() },
              order: { createdAt: 'ASC' },
            });
            sourceFund = otherFunds.find((f) => f.id !== savedFund.id) || null;
          }
        }

        if (sourceFund) {
          const fundBalanceInSourceAccount = await this.ledgerService.getFundBalanceInAccount(
            profileId,
            sourceFund.id,
            sourceAccount.id,
            manager,
          );

          if (fundBalanceInSourceAccount < dto.initialAmount) {
            throw new BadRequestException(
              `Insufficient fund balance in source account. Fund '${sourceFund.name}' has ${fundBalanceInSourceAccount} ${sourceAccount.currency} in account '${sourceAccount.name}', but requested ${dto.initialAmount}`,
            );
          }

          // Intra-account purpose transfer: outflow from source fund, inflow to saved fund (net 0 on account)
          const outflow = manager.create(TransactionEntity, {
            profileId,
            accountId: sourceAccount.id,
            fundId: sourceFund.id,
            type: TransactionType.TRANSFER,
            amount: dto.initialAmount,
            currency: sourceAccount.currency,
            date: new Date(),
            description: `Initial funding transfer from '${sourceFund.name}' to '${savedFund.name}'`,
            syncStatus: 'synced',
          });
          const savedOutflow = await manager.save(outflow);

          const inflow = manager.create(TransactionEntity, {
            profileId,
            accountId: sourceAccount.id,
            fundId: savedFund.id,
            type: TransactionType.CONTRIBUTION,
            amount: dto.initialAmount,
            currency: sourceAccount.currency,
            date: new Date(),
            description: `Initial funding transfer from '${sourceFund.name}' to '${savedFund.name}'`,
            syncStatus: 'synced',
            linkedTransactionId: savedOutflow.id,
          });
          const savedInflow = await manager.save(inflow);
          // Linked legs: reversing one reverses both, so the money cannot vanish.
          await manager.update(
            TransactionEntity,
            { id: savedOutflow.id },
            { linkedTransactionId: savedInflow.id },
          );
        } else {
          // First fund creation: verify physical account has sufficient balance
          const sourceAccountBalance = await this.ledgerService.getAccountBalance(
            profileId,
            sourceAccount.id,
            manager,
          );

          if (sourceAccountBalance < dto.initialAmount) {
            throw new BadRequestException(
              `Insufficient balance in source account '${sourceAccount.name}' (${sourceAccountBalance} ${sourceAccount.currency})`,
            );
          }

          // Net-zero physical transfer: move unassigned cash into this fund
          // Outflow (TRANSFER without fund) + Inflow (CONTRIBUTION with fund) maintains exact account balance
          const outflow = manager.create(TransactionEntity, {
            profileId,
            accountId: sourceAccount.id,
            fundId: null,
            type: TransactionType.TRANSFER,
            amount: dto.initialAmount,
            currency: sourceAccount.currency,
            date: new Date(),
            description: `Initial capital allocation for fund '${savedFund.name}'`,
            syncStatus: 'synced',
          });
          const savedOutflow = await manager.save(outflow);

          const inflow = manager.create(TransactionEntity, {
            profileId,
            accountId: sourceAccount.id,
            fundId: savedFund.id,
            type: TransactionType.CONTRIBUTION,
            amount: dto.initialAmount,
            currency: sourceAccount.currency,
            date: new Date(),
            description: `Initial capital allocation for fund '${savedFund.name}'`,
            syncStatus: 'synced',
            linkedTransactionId: savedOutflow.id,
          });
          const savedInflow = await manager.save(inflow);
          // Linked legs: reversing one reverses both, so the money cannot vanish.
          await manager.update(
            TransactionEntity,
            { id: savedOutflow.id },
            { linkedTransactionId: savedInflow.id },
          );
        }
      }

      savedFund.currentBalance = dto.initialAmount ?? 0;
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
   * Purpose Transfer: Reallocates balance between two logical funds within the active profile.
   * This is a logical reallocation and does not alter physical bank account balances.
   */
  /**
   * Purpose Transfer: Reallocates balance between two logical funds within the active profile.
   * This is a logical reallocation and does not alter physical bank account balances.
   */
  async transfer(
    profileId: string,
    sourceFundId: string,
    dto: FundTransferDto,
  ): Promise<{ message: string; sourceFundId: string; targetFundId: string; amount: number }> {
    if (sourceFundId === dto.targetFundId) {
      throw new BadRequestException('Source fund and target fund must be different.');
    }

    const sourceFund = await this.findOne(profileId, sourceFundId);
    const targetFund = await this.findOne(profileId, dto.targetFundId);

    if (sourceFund.archivedAt || targetFund.archivedAt) {
      throw new BadRequestException('Cannot transfer funds involving archived logical funds.');
    }

    // One DB transaction: if any step fails, none of the per-account moves commit.
    return this.fundRepository.manager.transaction(async (manager) => {
      const sourceBalance = await this.ledgerService.getFundBalance(
        profileId,
        sourceFundId,
        manager,
      );
      if (sourceBalance < dto.amount) {
        throw new BadRequestException(
          `Insufficient fund balance for transfer. Available: ${sourceBalance.toFixed(2)}, Requested: ${dto.amount.toFixed(2)}`,
        );
      }

      const accounts = await manager.find(AccountEntity, {
        where: { profileId, archivedAt: IsNull() },
        order: { isDefault: 'DESC', createdAt: 'ASC' },
      });

      let remaining = dto.amount;
      for (const acc of accounts) {
        if (remaining <= 0) break;
        const balanceInAcc = await this.ledgerService.getFundBalanceInAccount(
          profileId,
          sourceFund.id,
          acc.id,
          manager,
        );
        if (balanceInAcc > 0) {
          const transferAmount = Math.min(balanceInAcc, remaining);
          await this.fundsTransactionsService.transferPurpose(
            profileId,
            {
              fromFundId: sourceFund.id,
              toFundId: targetFund.id,
              fromAccountId: acc.id,
              toAccountId: acc.id,
              amount: transferAmount,
              description:
                dto.notes || `Purpose transfer from '${sourceFund.name}' to '${targetFund.name}'`,
            },
            manager,
          );
          remaining -= transferAmount;
        }
      }

      if (remaining > 0.001) {
        throw new BadRequestException(
          `Unable to allocate purpose transfer across accounts. Remaining unallocated: ${remaining.toFixed(2)}`,
        );
      }

      return {
        message: 'Purpose transfer completed successfully',
        sourceFundId: sourceFund.id,
        targetFundId: targetFund.id,
        amount: dto.amount,
      };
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
    const accounts = await this.accountRepository.find({
      where: { profileId, archivedAt: IsNull() },
      order: { name: 'ASC' },
    });

    const accountBreakdown: Array<{
      accountId: string;
      accountName: string;
      allocatedAmount: number;
    }> = [];
    let totalAllocated = 0;

    for (const acc of accounts) {
      const allocatedAmount = await this.ledgerService.getFundBalanceInAccount(
        profileId,
        fund.id,
        acc.id,
      );
      if (Math.abs(allocatedAmount) > 0.001) {
        accountBreakdown.push({
          accountId: acc.id,
          accountName: acc.name,
          allocatedAmount: Number(allocatedAmount.toFixed(2)),
        });
        totalAllocated += allocatedAmount;
      }
    }

    return {
      fundId: fund.id,
      totalAllocated: Number(totalAllocated.toFixed(2)),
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
