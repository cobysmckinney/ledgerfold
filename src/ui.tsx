import { useLayoutEffect, useId, useRef, type ReactNode } from 'react'
import { Check, ChevronLeft, ChevronRight, Search, X } from 'lucide-react'
import { decimal } from './money.ts'
import { labels, type Item } from './reconcile.ts'

export function Money({ amount, currency }: { amount: bigint; currency: string }) {
  return <span className="money">{decimal(amount, currency, true)} <span>{currency}</span></span>
}

export function Badge({ item }: { item: Item }) {
  return <span className={'badge ' + item.status}>
    {item.reviewed
      ? <><Check aria-hidden="true" /><span className="sr-only">Reviewed. </span></>
      : <i />}
    {labels[item.status]}
  </span>
}

export function Arrows({ label, prev, next }: {
  label: string
  prev?: () => void
  next?: () => void
}) {
  return <div className="arrows">
    <button aria-label={'Previous ' + label} disabled={!prev} onClick={prev}><ChevronLeft /></button>
    <button aria-label={'Next ' + label} disabled={!next} onClick={next}><ChevronRight /></button>
  </div>
}

export function SearchBox({ label, value, onChange }: {
  label: string
  value: string
  onChange: (next: string) => void
}) {
  return <label className="search">
    <Search aria-hidden="true" />
    <input type="search" aria-label={label} placeholder={label}
      value={value} onChange={event => onChange(event.target.value)} />
  </label>
}

export function Modal({ title, children, onDismiss, className = '' }: {
  title: string
  children: ReactNode
  onDismiss: () => void
  className?: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const heading = useId()
  useLayoutEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return <dialog ref={ref} aria-labelledby={heading} className={className}
    onCancel={event => { event.preventDefault(); onDismiss() }}>
    <div className="modal-head">
      <h2 id={heading}>{title}</h2>
      <button className="icon-button" onClick={onDismiss} aria-label="Close"><X /></button>
    </div>
    {children}
  </dialog>
}
