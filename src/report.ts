import { csvText, type Entry } from './csv.ts'
import { decimal } from './money.ts'
import { labels, reconcile, type Book, type Item } from './reconcile.ts'

export function report(book: Book) {
  const lines = [
    'record_type,record_id,reference,customer,amount,currency,invoice_id,link_basis,' +
    'invoice_payment_total,invoice_difference,status,reviewed,reason',
  ]
  function append(item: Item, source: Entry, isInvoice: boolean) {
    const basis = isInvoice ? ''
      : item.kind === 'payment' ? (item.manual ? 'released' : 'unlinked')
      : book.assignments.has(source.id) ? 'manual' : 'reference'
    const invoiceId = item.kind === 'invoice' ? item.record.id : ''
    const { currency } = source
    lines.push([
      isInvoice ? 'invoice' : 'payment',
      csvText(source.id), csvText(source.reference), csvText(source.customer),
      decimal(source.amount, currency), currency, csvText(invoiceId), basis,
      isInvoice ? decimal(item.total, currency) : '',
      isInvoice ? decimal(item.difference!, currency) : '',
      labels[item.status], item.reviewed ? 'yes' : 'no', csvText(item.reason),
    ].join(','))
  }

  for (const item of reconcile(book)) {
    append(item, item.record, item.kind === 'invoice')
    for (const payment of item.payments) append(item, payment, false)
  }
  return '\uFEFF' + lines.join('\r\n') + '\r\n'
}
