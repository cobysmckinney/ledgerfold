import { useMemo, useState } from 'react'
import { Check } from 'lucide-react'
import { showMoney } from './money.ts'
import { matchesSearch, type Item } from './reconcile.ts'
import { Modal, Money, SearchBox } from './ui.tsx'

interface Props {
  item: Item
  items: Item[]
  onDismiss: () => void
  onSave: (invoiceId: string, paymentIds: string[]) => void
}

export function PaymentEditor({ item, items, onDismiss, onSave }: Props) {
  const { record, payments } = item
  const isInvoice = item.kind === 'invoice'
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(40)
  const [selected, setSelected] = useState(() => new Set(payments.map(p => p.id)))
  const options = useMemo(() => {
    const candidates = items
      .filter(other => other.kind !== item.kind && other.record.currency === record.currency)
      .map(other => other.record)
    // Suggest exact references first, but leave the final choice to the reviewer.
    const rank = (ref: string) => ref && ref === record.reference ? 0 : 1
    candidates.sort((a, b) => rank(a.reference) - rank(b.reference))
    return isInvoice ? [...payments, ...candidates] : candidates
  }, [items, item, isInvoice, payments, record])
  const visible = options.filter(entry => matchesSearch(entry, query))
  const invoice = isInvoice ? item : items.find(other => other.kind === 'invoice' && selected.has(other.record.id))
  const sum = isInvoice
    ? options.reduce((n, p) => selected.has(p.id) ? n + p.amount : n, 0n)
    : (invoice?.total ?? 0n) + record.amount
  const changed = !isInvoice ? Boolean(invoice)
    : selected.size !== payments.length || payments.some(payment => !selected.has(payment.id))

  function choose(id: string, checked: boolean) {
    const next = isInvoice ? new Set(selected) : new Set<string>()
    if (checked) next.add(id)
    else next.delete(id)
    setSelected(next)
  }

  function save() {
    if (!invoice) return
    onSave(invoice.record.id, isInvoice ? [...selected] : [...invoice.payments.map(p => p.id), record.id])
  }

  return <Modal title={isInvoice ? 'Edit payments' : 'Assign invoice'} onDismiss={onDismiss}>
    <div className="modal-body editor">
      <div className="amount-line">
        <div><strong>{record.id} · {record.customer || 'Unknown payer'}</strong>
          <small>{record.reference || 'No reference'}</small></div><Money {...record} />
      </div>
      <p className="hint">{isInvoice
        ? 'Choose whole payments in ' + record.currency + '. Clear a selection to release a payment. To move a linked payment, release it from its current invoice first.'
        : 'Choose one invoice in ' + record.currency + '. Its existing payments will stay linked.'}</p>
      {!!options.length && <SearchBox label={isInvoice ? 'Search payments' : 'Search invoices'} value={query}
        onChange={value => { setQuery(value); setLimit(40) }} />}
      <div className="choices">
        {!visible.length && <p>{query ? 'No records found.' : 'No eligible records in this currency.'}</p>}
        {visible.slice(0, limit).map(option =>
          <label key={option.id}>
            <input type={isInvoice ? 'checkbox' : 'radio'} name="selection"
              checked={selected.has(option.id)} onChange={event => choose(option.id, event.target.checked)} />
            <span className="choice-text">
              <strong>{option.id} · {option.customer || 'Unknown payer'}</strong>
              <small>{option.reference || 'No reference'}</small>
            </span>
            <Money {...option} />
          </label>)}
        {visible.length > limit && <button className="button" onClick={() => setLimit(limit + 40)}>Show more</button>}
      </div>
      <p className="preview" role="status">{invoice
        ? 'New difference · ' + showMoney(invoice.record.amount - sum, record.currency)
        : 'Select an invoice to preview the difference.'}</p>
      <div className="form-actions">
        <button className="button" onClick={onDismiss}>Cancel</button>
        <button className="button primary" disabled={!changed} onClick={save}><Check />Save links</button>
      </div>
    </div>
  </Modal>
}
