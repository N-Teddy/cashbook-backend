import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
import { ErrorCode } from '../../../common/constants/error-codes';
import { NotFoundAppException } from '../../../common/exceptions/app.exception';
import { AccountEntity, FundEntity, TransactionEntity } from '../../../database/entities';
import { LedgerService } from '../../ledger/services/ledger.service';

/** Read-only fund statement: paginated history plus physical account allocation. */
@Injectable()
export class FundStatementService {
  constructor(
    @InjectRepository(FundEntity)
    private readonly fundRepository: Repository<FundEntity>,
    @InjectRepository(AccountEntity)
    private readonly accountRepository: Repository<AccountEntity>,
    @InjectRepository(TransactionEntity)
    private readonly transactionRepository: Repository<TransactionEntity>,
    private readonly ledgerService: LedgerService,
  ) {}

  /**
   * Retrieves detailed fund statement including total metrics, physical account allocation breakdown,
   * and paginated transaction history (UC-707).
   */
  async getFundStatement(
    profileId: string,
    fundId: string,
    query: { page?: number; limit?: number } = {},
  ) {
    const fund = await this.fundRepository.findOne({
      where: { id: fundId, profileId, archivedAt: IsNull() },
    });
    if (!fund) {
      throw new NotFoundAppException(ErrorCode.FUND_NOT_FOUND);
    }

    const page = Math.max(1, query.page || 1);
    const limit = Math.max(1, Math.min(100, query.limit || 20));
    const totalBalance = await this.ledgerService.getFundBalance(profileId, fund.id);

    // Same ledger rules as totalBalance, so the breakdown always sums to it.
    const breakdown = await this.ledgerService.getFundAccountBreakdown(profileId, fund.id);
    const accounts = breakdown.size
      ? await this.accountRepository.find({
          where: { id: In([...breakdown.keys()]), profileId },
          withDeleted: true,
        })
      : [];
    const accountById = new Map(accounts.map((a) => [a.id, a]));

    const accountBreakdown = [...breakdown].map(([accountId, balanceInFund]) => ({
      accountId,
      accountName: accountById.get(accountId)?.name || 'Unknown Account',
      currency: accountById.get(accountId)?.currency || '',
      balanceInFund,
    }));

    const [paginatedTxs, total] = await this.transactionRepository.findAndCount({
      where: {
        profileId,
        fundId: fund.id,
        archivedAt: IsNull(),
      },
      relations: { account: true, people: true },
      order: { date: 'DESC', createdAt: 'DESC' },
      take: limit,
      skip: (page - 1) * limit,
    });

    return {
      fund: {
        id: fund.id,
        name: fund.name,
        type: fund.type,
        notes: fund.notes,
        icon: fund.icon,
        color: fund.color,
      },
      metrics: {
        totalBalance,
        accountBreakdown,
      },
      transactions: {
        data: paginatedTxs,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }
}
