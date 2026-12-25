import type { Entry } from './csv.ts'
import { showMoney } from './money.ts'

export interface Book {
  invoices: readonly Entry[]
  payments: readonly Entry[]
  // An absent key follows the matching rule. A null value explicitly releases a payment.
  assignments: ReadonlyMap<string, string | null>
  reviewed: ReadonlySet<string>
}

export type Status = 'matched' | 'review' | 'unmatched'
export const labels: Record<Status, string> = {
  matched: 'Matched', review: 'Needs review', unmatched: 'Unmatched',
}

export interface Item {
  key: string
  kind: 'invoice' | 'payment'
  record: Entry
  payments: readonly Entry[]
  status: Status
  reason: string
  manual: boolean
  reviewed: boolean
  ambiguous: boolean
  difference: bigint | null
  total: bigint
}

export const invoiceKey = (id: string) => 'i:' + id
export const paymentKey = (id: string) => 'p:' + id

export function openBook(invoices: readonly Entry[], payments: readonly Entry[]): Book {
  if (!invoices.length && !payments.length) throw new Error('Add at least one invoice or payment.')
  return { invoices, payments, assignments: new Map(), reviewed: new Set() }
}

function groupKey(record: Entry) {
  // Currency is validated and always three letters. Empty references never join.
  return record.currency + record.reference
}

function assess(
  invoice: Entry, payments: Entry[], difference: bigint, ambiguous: boolean, manual: boolean,
): Pick<Item, 'status' | 'reason'> {
  if (!payments.length) {
    return {
      status: ambiguous ? 'review' : 'unmatched',
      reason: ambiguous
        ? 'Multiple invoices share this reference and currency. Choose payments by ID.'
        : 'No payment is linked. You can attach an available payment in the same currency.',
    }
  }

  const notes: string[] = []
  if (difference > 0n) notes.push('Payment short by ' + showMoney(difference, invoice.currency) + '.')
  if (difference < 0n) notes.push('Overpaid by ' + showMoney(-difference, invoice.currency) + '.')
  if (new Set(payments.map(p => p.amount)).size < payments.length) {
    notes.push('Equal payment amounts may be duplicates. Check the payment IDs.')
  }
  if (payments.some(p => p.customer && p.customer !== invoice.customer)) {
    notes.push('The customer names differ. Check the payment details.')
  }
  if (notes.length) return { status: 'review', reason: notes.join(' ') }
  const reason = manual ? 'Manually linked payments equal the invoice amount.'
    : payments.length > 1 ? 'Split payments with the same reference and currency add up exactly.'
    : 'Reference, currency and amount match exactly.'
  return { status: 'matched', reason }
}

export function reconcile(book: Book): Item[] {
  const byReference = new Map<string, Entry[]>()
  const byId = new Map<string, Entry>()
  const links = new Map<string, Entry[]>()
  for (const invoice of book.invoices) {
    byId.set(invoice.id, invoice)
    links.set(invoice.id, [])
    if (!invoice.reference) continue
    const key = groupKey(invoice)
    const group = byReference.get(key) ?? []
    group.push(invoice)
    byReference.set(key, group)
  }

  const loose: Item[] = []
  for (const payment of book.payments) {
    const group = byReference.get(groupKey(payment)) ?? []
    const override = book.assignments.get(payment.id)
    const target = override === undefined ? (group.length === 1 ? group[0].id : null) : override
    if (target !== null) {
      if (byId.get(target)?.currency !== payment.currency) {
        throw new Error('The selected invoice must exist and use the payment currency.')
      }
      links.get(target)!.push(payment)
      continue
    }
    const key = paymentKey(payment.id)
    const ambiguous = group.length > 1
    const reason = override === null ? 'This payment was manually released from its invoice.'
      : ambiguous ? group.length + ' invoices share this reference and currency. Select an invoice by ID.'
      : !payment.reference ? 'This payment has no reference. Choose an invoice manually.'
      : 'No invoice matches this reference and currency.'
    loose.push({
      key, kind: 'payment', record: payment, payments: [], status: 'unmatched', reason,
      ambiguous, manual: override === null, reviewed: book.reviewed.has(key), difference: null, total: 0n,
    })
  }

  const items: Item[] = book.invoices.map(record => {
    const key = invoiceKey(record.id)
    const payments = links.get(record.id)!
    const total = payments.reduce((sum, payment) => sum + payment.amount, 0n)
    const difference = record.amount - total
    const ambiguous = (byReference.get(groupKey(record))?.length ?? 0) > 1
    const manual = payments.some(p => book.assignments.has(p.id))
    return {
      key, kind: 'invoice', record, payments, difference, total, manual, ambiguous,
      reviewed: book.reviewed.has(key),
      ...assess(record, payments, difference, ambiguous, manual),
    }
  })
  return items.concat(loose)
}

export function toggleReview(book: Book, key: string): Book {
  const reviewed = new Set(book.reviewed)
  if (reviewed.has(key)) reviewed.delete(key)
  else reviewed.add(key)
  return { ...book, reviewed }
}

// Replace one invoice's payment set. Moving money from another invoice first
// requires explicitly releasing it there. All checks happen before any change.
export function editPayments(book: Book, invoiceId: string, paymentIds: readonly string[]): Book {
  const items = reconcile(book)
  const target = items.find(item => item.key === invoiceKey(invoiceId))
  if (!target) throw new Error('Unknown invoice.')
  const wanted = new Set(paymentIds)
  if (wanted.size !== paymentIds.length) throw new Error('Duplicate payment selection.')
  const current = new Set(target.payments.map(payment => payment.id))
  const available = new Set(items
    .filter(item => item.kind === 'payment' && item.record.currency === target.record.currency)
    .map(item => item.record.id))
  for (const id of wanted) {
    if (!current.has(id) && !available.has(id)) {
      throw new Error('Only unlinked payments in the invoice currency can be added.')
    }
  }

  const assignments = new Map(book.assignments)
  const reviewed = new Set(book.reviewed)
  for (const id of new Set([...current, ...wanted])) {
    if (wanted.has(id) === current.has(id)) continue
    assignments.set(id, wanted.has(id) ? invoiceId : null)
    reviewed.delete(paymentKey(id))
    reviewed.delete(target.key)
  }
  return { ...book, assignments, reviewed }
}

export function matchesSearch(entry: Entry, query: string) {
  const q = query.trim().toLowerCase()
  return !q || [entry.id, entry.reference, entry.customer].some(part => part.toLowerCase().includes(q))
}
