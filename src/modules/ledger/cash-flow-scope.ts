/**
 * Rows that count as income/expense in reports and on the dashboard: not archived, not reversed,
 * not a reversal, and not a leg of a linked pair (a transfer between own accounts is neither).
 * One definition so the two screens cannot drift apart.
 */
export const cashFlowScope = (alias: string): string =>
  `${alias}.archived_at IS NULL AND ${alias}.is_reversed = false` +
  ` AND ${alias}.reverses_transaction_id IS NULL AND ${alias}.linked_transaction_id IS NULL`;
