/**
 * Returns spreadsheets sometimes record a correction as a negative row: the original return, then a
 * later row with the same product and the same quantity but negative, then the corrected return.
 * product_returns only allows quantities above zero, so such a pair is cancelled out rather than
 * imported (importing the original alone would overstate returns by the reversed quantity).
 */
export type ReturnReversalCandidate = {
  id: string
  /** Same value for the same product within the file (barcode when given, otherwise name). */
  productKey: string
  /** Normalised reason — a reversal only cancels a return with the same reason. */
  reason: string
  quantity: number
  /** ISO yyyy-mm-dd. */
  date: string
}

export type ReturnReversalPairing = {
  /** reversal row id -> the original row it cancels */
  reversalToOriginal: Map<string, string>
  /** original row id -> the reversal row that cancels it */
  originalToReversal: Map<string, string>
}

/**
 * Pair every negative row with an earlier positive row of the same product, reason and absolute
 * quantity. The original must be dated strictly before the reversal (a same-day positive row is
 * more likely the re-entered corrected return); when several qualify, the closest earlier one is
 * used, and each original is used at most once. Negative rows with no match stay unpaired — the
 * caller reports them as errors.
 */
export function pairReturnReversals(rows: ReturnReversalCandidate[]): ReturnReversalPairing {
  const reversalToOriginal = new Map<string, string>()
  const originalToReversal = new Map<string, string>()

  const negatives = rows
    .filter((r) => r.quantity < 0)
    .sort((a, b) => a.date.localeCompare(b.date))
  const positives = rows.filter((r) => r.quantity > 0)

  for (const neg of negatives) {
    const match = positives
      .filter(
        (p) =>
          !originalToReversal.has(p.id) &&
          p.productKey === neg.productKey &&
          p.reason === neg.reason &&
          p.quantity === -neg.quantity &&
          p.date < neg.date
      )
      .sort((a, b) => b.date.localeCompare(a.date))[0]
    if (match) {
      reversalToOriginal.set(neg.id, match.id)
      originalToReversal.set(match.id, neg.id)
    }
  }
  return { reversalToOriginal, originalToReversal }
}
