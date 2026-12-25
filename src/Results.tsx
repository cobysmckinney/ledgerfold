import { Check, ChevronDown, ChevronRight, Link, SearchX, TriangleAlert } from 'lucide-react'
import { labels, type Item, type Status } from './reconcile.ts'
import { Arrows, Badge, Money, SearchBox } from './ui.tsx'

export type Filter = Status | 'reviewed' | 'pending' | ''
export interface Filters {
  search: string
  status: Filter
  currency: string
}
export const all: Filters = { search: '', status: '', currency: '' }

const sections = [
  { id: 'matched', Icon: Check }, { id: 'review', Icon: TriangleAlert }, { id: 'unmatched', Icon: Link },
] as const

export function Summary({ items, active, onChoose }: {
  items: Item[]
  active: Filter
  onChoose: (status: Filter) => void
}) {
  const count = { matched: 0, review: 0, unmatched: 0 }
  for (const item of items) count[item.status]++
  const total = items.length + ' total ' + (items.length === 1 ? 'item' : 'items')
  return <section className="summary panel" aria-label="Filter by status">
    {sections.map(({ id, Icon }) => (
      <button key={id} className={'stat ' + id} aria-pressed={id === active}
        onClick={() => onChoose(active === id ? '' : id)}>
        <span className="stat-icon"><Icon aria-hidden="true" /></span>
        <strong>{count[id]}</strong> <span>{labels[id]}</span>
      </button>
    ))}
    <button className="distribution" onClick={() => onChoose('')} aria-label={total + '. Show all records'}>
      {total}
      <span className="bar" aria-hidden="true">
        {sections.map(({ id }) => <i className={id} key={id} style={{ flexGrow: count[id] }} />)}
      </span>
    </button>
  </section>
}

const pageSize = 8
const statusOptions = { ...labels, reviewed: 'Reviewed', pending: 'Not reviewed' }

interface ResultsProps {
  items: Item[]
  index: number
  currencies: string[]
  filters: Filters
  onFilter: (values: Filters) => void
  onSelect: (item: Item, open: boolean) => void
}

export function Results({ items, index, currencies, filters, onFilter, onSelect }: ResultsProps) {
  const start = Math.floor(Math.max(0, index) / pageSize) * pageSize
  const end = Math.min(start + pageSize, items.length)
  const filter = (patch: Partial<Filters>) => onFilter({ ...filters, ...patch })
  return <section className="panel results" aria-label="Reconciliation items">
    <div className="filters">
      <SearchBox label="Search records" value={filters.search} onChange={search => filter({ search })} />
      <label className="select">
        <select aria-label="Filter by status" value={filters.status}
          onChange={event => filter({ status: event.target.value as Filter })}>
          <option value="">All statuses</option>
          {Object.entries(statusOptions).map(([value, name]) =>
            <option key={value} value={value}>{name}</option>)}
        </select>
        <ChevronDown aria-hidden="true" />
      </label>
      <label className="select">
        <select aria-label="Filter by currency" value={filters.currency}
          onChange={event => filter({ currency: event.target.value })}>
          <option value="">All currencies</option>
          {currencies.map(code => <option key={code}>{code}</option>)}
        </select>
        <ChevronDown aria-hidden="true" />
      </label>
    </div>
    {items.length ? <table aria-label="Invoices and unlinked payments">
      <thead><tr>
        <th scope="col">Reference</th><th scope="col">Customer</th>
        <th scope="col">Amount</th><th scope="col">Status</th><th scope="col"><span className="sr-only">Details</span></th>
      </tr></thead>
      <tbody>
        {items.slice(start, end).map((item, i) => {
          const { record, kind } = item
          const selected = index === start + i
          const title = kind === 'payment' ? record.id : record.reference || record.id
          return <tr key={item.key} data-active={selected}>
            <th scope="row">
              <button aria-current={selected || undefined} onClick={() => onSelect(item, true)}
                aria-label={'View ' + kind + ' ' + title + (title === record.id ? '' : ', ' + record.id)}>
                {title}
              </button>
            </th>
            <td>{record.customer || 'Unknown payer'}</td>
            <td><Money {...record} /></td>
            <td><Badge item={item} /></td>
            <td><ChevronRight aria-hidden="true" /></td>
          </tr>
        })}
      </tbody>
    </table> : <div className="empty">
      <SearchX aria-hidden="true" /><h2>No records found</h2>
      <button className="button" onClick={() => onFilter(all)}>Clear filters</button>
    </div>}
    <div className="pagination">
      <span role="status">{items.length === 0 ? '0 records' : (start + 1) + '–' + end + ' of ' + items.length}</span>
      <Arrows label="page"
        prev={start > 0 ? () => onSelect(items[start - pageSize], false) : undefined}
        next={end < items.length ? () => onSelect(items[end], false) : undefined} />
    </div>
  </section>
}
