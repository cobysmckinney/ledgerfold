import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { ChevronDown, CircleHelp, Download, ShieldCheck, Upload } from 'lucide-react'
import { demo, download } from './data.ts'
import { DataDialog, HelpDialog, ImportDialog } from './Dialogs.tsx'
import { Details } from './Details.tsx'
import { PaymentEditor } from './PaymentEditor.tsx'
import {
  editPayments, invoiceKey, matchesSearch, reconcile, toggleReview, type Book, type Item,
} from './reconcile.ts'
import { report } from './report.ts'
import { all, Results, Summary, type Filters } from './Results.tsx'
import { Modal } from './ui.tsx'

type Panel = 'data' | 'import' | 'help' | 'edit' | null

const mobile = window.matchMedia('(max-width: 1040px)')
const subscribe = (listener: () => void) => {
  mobile.addEventListener('change', listener)
  return () => mobile.removeEventListener('change', listener)
}

function matches(item: Item, { currency, status, search }: Filters) {
  if (currency && item.record.currency !== currency) return false
  if (status === 'reviewed') {
    if (!item.reviewed) return false
  } else if (status === 'pending') {
    if (item.reviewed) return false
  } else if (status && status !== item.status) return false
  return matchesSearch(item.record, search) || item.payments.some(entry => matchesSearch(entry, search))
}

export default function App({ offline }: { offline: string }) {
  const compact = useSyncExternalStore(subscribe, () => mobile.matches)
  const [book, setBook] = useState(demo)
  const [isDemo, setDemo] = useState(true)
  const [panel, setPanel] = useState<Panel>(null)
  const [inspect, setInspect] = useState(false)
  const [filters, setFilters] = useState(all)
  const [selected, setSelected] = useState('')
  const [notice, setNotice] = useState('')
  const items = useMemo(() => reconcile(book), [book])
  const currencies = useMemo(() => [...new Set(items.map(item => item.record.currency))].sort(), [items])
  const visible = useMemo(() => items.filter(item => matches(item, filters)), [items, filters])
  const index = Math.max(0, visible.findIndex(item => item.key === selected))
  const item = visible[index]
  const dismiss = () => setPanel(null)

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(''), 3600)
    return () => window.clearTimeout(timer)
  }, [notice])

  function applyFilters(next: Filters) {
    setFilters(next)
    setSelected('')
    setInspect(false)
  }

  function replaceBook(next: Book, sample: boolean) {
    setBook(next)
    setDemo(sample)
    applyFilters(all)
    dismiss()
    setNotice(sample ? 'Demo restored.' : 'Files reconciled in this tab.')
  }

  function select(next: Item, open: boolean) {
    setSelected(next.key)
    setInspect(compact && open)
    if (compact && !open) document.querySelector('.results')?.scrollIntoView({ block: 'start' })
  }

  function toggle() {
    const newBook = toggleReview(book, item.key)
    setBook(newBook)
    if (filters.status === 'reviewed' || filters.status === 'pending') {
      const next = visible[index + 1] ?? visible[index - 1]
      setSelected(next?.key ?? '')
      if (!next) setInspect(false)
    }
    setNotice(item.reviewed ? 'Review mark removed.' : 'Reviewed. Amounts and status are unchanged.')
  }

  function link(invoiceId: string, paymentIds: string[]) {
    setBook(editPayments(book, invoiceId, paymentIds))
    setSelected(invoiceKey(invoiceId))
    setFilters(all)
    dismiss()
    setNotice('Payment links saved. Review marks on changed records were cleared.')
  }

  function exportReport() {
    download(report(book), 'ledgerfold-report.csv')
    setNotice('Report prepared for all ' + (book.invoices.length + book.payments.length) + ' source records.')
  }

  const details = item && <Details item={item} onEdit={() => setPanel('edit')} onReview={toggle}
    prev={index ? () => select(visible[index - 1], true) : undefined}
    next={index + 1 < visible.length ? () => select(visible[index + 1], true) : undefined} />

  return <>
    <header className="topbar">
      <div className="wrap">
        <div className="brand">LedgerFold</div>
        <span className="privacy"><ShieldCheck />Local only</span>
        <button className="help-button" onClick={() => setPanel('help')}>
          <CircleHelp /><span>How it works</span>
        </button>
      </div>
    </header>
    <main className="wrap">
      <div className="heading">
        <div className="title">
          <h1>Reconciliation</h1>
          <button className="dataset" onClick={() => setPanel('data')} aria-haspopup="dialog">
            {isDemo ? 'Demo data' : 'Imported data'}<ChevronDown />
          </button>
        </div>
        <div className="actions">
          <button className="button" onClick={() => setPanel('import')}><Upload />Import CSVs</button>
          <button className="button primary" onClick={exportReport}><Download />Export report</button>
        </div>
      </div>
      <Summary items={items} active={filters.status} onChoose={status => applyFilters({ ...all, status })} />
      <div className="workbench">
        <Results items={visible} index={index} currencies={currencies} filters={filters}
          onFilter={applyFilters} onSelect={select} />
        {!compact && details && <aside className="panel" aria-label="Selected record">
          {details}
        </aside>}
      </div>
    </main>
    {compact && inspect && details && <Modal title="Record" className="inspector" onDismiss={() => setInspect(false)}>
      {details}
    </Modal>}
    {panel === 'help' && <HelpDialog offline={offline} onDismiss={dismiss} />}
    {panel === 'data' && <DataDialog book={book} demo={isDemo} onDismiss={dismiss}
      onReset={() => replaceBook(demo(), true)} />}
    {panel === 'import' && <ImportDialog onDismiss={dismiss} onImport={next => replaceBook(next, false)} />}
    {panel === 'edit' && item && <PaymentEditor item={item} items={items} onDismiss={dismiss} onSave={link} />}
    <div className={'toast' + (notice ? ' show' : '')} role="status">{notice}</div>
  </>
}
