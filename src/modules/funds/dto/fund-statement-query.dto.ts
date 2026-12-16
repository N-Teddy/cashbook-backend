import { PickType } from '@nestjs/swagger';
import { QueryTransactionsDto } from '../../transactions/dto/query-transactions.dto';

/** Same page/limit rules (int, page >= 1, 1..100) as every other transaction list. */
export class FundStatementQueryDto extends PickType(QueryTransactionsDto, [
  'page',
  'limit',
] as const) {}
