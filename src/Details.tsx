import { Check, CircleCheck, Link2, Pencil, ReceiptText, TriangleAlert, Undo2 } from 'lucide-react'
import { type Item } from './reconcile.ts'
import { Arrows, Badge, Money } from './ui.tsx'

interface DetailProps {
  item: Item
  prev?: () => void
  next?: () => void
  onEdit: () => void
  onReview: () => void
}

export function Details({ item, prev, next, onEdit, onReview }: DetailProps) {
  const { record, kind, status, reviewed, payments } = item
  const isInvoice = kind === 'invoice'
  const Notice = status === 'matched' ? CircleCheck : status === 'review' ? TriangleAlert : Link2
  return <div className="details">
    <div className="detail-head">
      <h2>Match details</h2>
      <Arrows label="item" prev={prev} next={next} />
    </div>
    <div className="identity">
      <div aria-live="polite">
        <h3>{isInvoice ? record.reference || record.id : record.id}</h3>
        <p>{record.customer || 'Unknown payer'}</p>
        {isInvoice && item.ambiguous && <small>Invoice ID {record.id}</small>}
        {!isInvoice && <small>{record.reference ? 'Reference ' + record.reference : 'No reference'}</small>}
      </div>
      <Badge item={item} />
    </div>
    <div className="source amount-line">
      <span><ReceiptText aria-hidden="true" />{isInvoice ? 'Invoice' : 'Payment'}</span>
      <Money {...record} />
    </div>
    {isInvoice && <>
      <h4>Payments ({payments.length})</h4>
      {payments.length > 0 && <ul key={item.key} className="payments">
        {payments.map(payment => <li className="amount-line" key={payment.id}>
          <div>
            <strong>{payment.id}</strong>
            {payment.customer && payment.customer !== record.customer && <small>{payment.customer}</small>}
            {payment.reference !== record.reference && <small>{payment.reference || 'No reference'}</small>}
          </div>
          <Money {...payment} />
        </li>)}
      </ul>}
      <div className={'difference amount-line ' + status}>
        <span>Difference</span><Money amount={item.difference!} currency={record.currency} />
      </div>
    </>}
    <div className={'note ' + status}>
      <Notice aria-hidden="true" /><div>{item.reason}
        {item.manual && isInvoice && status !== 'matched' && <small>Includes a manual link.</small>}
      </div>
    </div>
    <div className="actions">
      <button className="button" onClick={onEdit}><Pencil />{isInvoice ? 'Edit payments' : 'Assign invoice'}</button>
      <button className="button primary" onClick={onReview}>
        {reviewed ? <><Undo2 />Undo review</> : <><Check />Mark reviewed</>}
      </button>
    </div>
  </div>
}
