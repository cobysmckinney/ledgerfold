import { useState, type FormEvent } from 'react'
import { Download, FileSpreadsheet, RotateCcw, ShieldCheck, Upload } from 'lucide-react'
import { readFile } from './csv.ts'
import { download, sample } from './data.ts'
import { scales } from './money.ts'
import { openBook, type Book } from './reconcile.ts'
import { Modal } from './ui.tsx'

type Close = { onDismiss: () => void }

function Samples() {
  return <div className="samples">
    <button onClick={() => download(sample.invoices, 'invoices.csv')} type="button">
      <Download />Sample invoices
    </button>
    <button onClick={() => download(sample.payments, 'payments.csv')} type="button">
      <Download />Sample payments
    </button>
  </div>
}

export function ImportDialog({ onDismiss, onImport }: Close & { onImport: (book: Book) => void }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const files = new FormData(form)
    setError('')
    setBusy(true)
    try {
      const [invoices, payments] = await Promise.all([
        readFile(files.get('invoices') as File, 'invoice'),
        readFile(files.get('payments') as File, 'payment'),
      ])
      const book = openBook(invoices, payments)
      if (form.isConnected) onImport(book)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return <Modal title="Import CSVs" onDismiss={onDismiss}>
    <form className="modal-body" onSubmit={submit}>
      <p>Choose two UTF-8 files with comma-separated columns. Each can contain up to 5,000 records and 2 MiB.</p>
      <Samples />
      {(['invoices', 'payments'] as const).map(type => <label className="file" key={type}>
        <span><FileSpreadsheet />{type === 'invoices' ? 'Invoices' : 'Payments'}</span>
        <code>{type.slice(0, -1)}_id,<wbr />reference,<wbr />customer,<wbr />amount,<wbr />currency</code>
        <input aria-label={type === 'invoices' ? 'Invoices CSV' : 'Payments CSV'}
          type="file" name={type} accept=".csv,text/csv" required disabled={busy}
          onChange={() => setError('')} />
      </label>)}
      <p className="hint">Use unique IDs and positive decimal amounts such as 1250.00. A successful import replaces the current records and review marks. Export first to keep a report.</p>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="form-actions">
        <button className="button" type="button" onClick={onDismiss}>Cancel</button>
        <button className="button primary" disabled={busy} type="submit"><Upload />{busy ? 'Reading…' : 'Reconcile'}</button>
      </div>
    </form>
  </Modal>
}

export function DataDialog({ onDismiss, book, demo, onReset }: Close & {
  book: Book; demo: boolean; onReset: () => void
}) {
  return <Modal title={demo ? 'Demo data' : 'Imported data'} onDismiss={onDismiss}>
    <div className="modal-body">
      <p>{book.invoices.length} invoices · {book.payments.length} payments · {book.reviewed.size} reviewed</p>
      <p>{demo ? 'This example uses fictional companies and transactions. Try editing payments or download both sample files.'
        : 'The imported records and decisions live in this tab. Export a report before clearing the session.'}</p>
      <Samples />
      <p className="hint">Restoring the demo clears all current records, manual links and review marks.</p>
      <div className="form-actions">
        <button className="button" onClick={onDismiss}>Cancel</button>
        <button className="button primary" onClick={onReset}><RotateCcw />Restore demo</button>
      </div>
    </div>
  </Modal>
}

export function HelpDialog({ onDismiss, offline }: Close & { offline: string }) {
  return <Modal title="How it works" onDismiss={onDismiss}>
    <div className="modal-body help">
      <section>
        <h3><ShieldCheck />Local only</h3>
        <p>Your files stay in this tab. Refreshing restores the demo. Download a copy of the app to work offline. The copy starts with fictional data.</p>
        {offline && <button className="button" onClick={() => download(offline, 'LedgerFold.html', 'text/html')}>
          <Download />Save offline app
        </button>}
      </section>
      <section>
        <h3>How records link</h3>
        <p>A payment needs one invoice with the same non-empty reference and currency. Surrounding spaces are trimmed. Reference case matters. All payments for that invoice are added together.</p>
        <p>Each invoice is one item. Each unlinked payment is one more. Duplicate invoice references stay separate until you choose an invoice by ID.</p>
      </section>
      <section>
        <h3>Review exceptions</h3>
        <p>Shortfalls, overpayments, equal installments and conflicting names need a closer look. Edit payments to link or release whole payments in the same currency.</p>
        <p>Mark reviewed adds a check to the status. Differences stay visible. Changing links resets affected marks.</p>
      </section>
      <section>
        <h3>Export a report</h3>
        <p>The CSV covers every record, including filtered-out items. Invoice rows show the amount billed minus linked payments. Negative differences mean an overpayment.</p>
      </section>
      <details>
        <summary>File format and supported currencies</summary>
        <p>Use a unique ID per file and a customer on every invoice. Blank references stay unlinked. A payment can omit the customer value. Keep all five column headers even in an empty file.</p>
        <p>Use positive amounts, a decimal point and no grouping symbols. Supported codes by number of decimal places are shown below.</p>
        {[0, 2, 3].map(scale => <p key={scale}><strong>{scale} places · </strong>
          {[...scales].filter(([, digits]) => digits === scale).map(([currency]) => currency).join(', ')}</p>)}
        <Samples />
      </details>
    </div>
  </Modal>
}
