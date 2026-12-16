import { TransactionType } from '../../common/enums/transaction-type.enum';

/** Types that take money out of an account; only these may be funded by split sources. */
export const OUTFLOW_TYPES: TransactionType[] = [
  TransactionType.EXPENSE,
  TransactionType.TRANSFER,
  TransactionType.DEBT,
  TransactionType.GIFT,
];

/** Types POST /transactions may create; the rest are written only by their dedicated flows. */
export const GENERIC_TRANSACTION_TYPES: TransactionType[] = [
  TransactionType.INCOME,
  TransactionType.EXPENSE,
  TransactionType.GIFT,
];
