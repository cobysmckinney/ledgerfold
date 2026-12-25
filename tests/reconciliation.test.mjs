import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { csvRows, parseFile } from '../src/csv.ts'
import { editPayments, openBook, reconcile, toggleReview } from '../src/reconcile.ts'
import { report } from '../src/report.ts'

const entry = (id, amount = 300n, reference = 'REF', currency = 'USD', customer = 'Lark') =>
  ({ id, amount, reference, currency, customer })
const invoices = [entry('I')]
const sampleFile = name => readFileSync(new URL('../samples/' + name + 's.csv', import.meta.url), 'utf8')
const demo = openBook(parseFile(sampleFile('invoice'), 'invoice'), parseFile(sampleFile('payment'), 'payment'))

test('the demo has the advertised 12 work items from 23 source records', () => {
  const items = reconcile(demo)
  assert.equal(items.length, 12)
  assert.deepEqual(items.map(item => item.status), [
    'review', 'matched', 'matched', 'unmatched', 'review', 'matched',
    'matched', 'review', 'review', 'matched', 'matched', 'unmatched',
  ])
  assert.equal(items[0].difference, 5000n)
  assert.deepEqual(items[0].payments.map(payment => payment.id), ['PAY-8821', 'PAY-8822'])
  assert.equal(items.at(-1).ambiguous, true)
})

test('one exact payment and multiple distinct installments both balance', () => {
  for (const payments of [[entry('P')], [entry('P1', 100n), entry('P2', 200n)]]) {
    const [item] = reconcile(openBook(invoices, payments))
    assert.equal(item.status, 'matched')
    assert.equal(item.total, 300n)
    assert.equal(item.difference, 0n)
    assert.equal(item.manual, false)
  }
})

test('equal installments, partial totals, overpayments and customer conflicts need review', () => {
  const cases = [
    [[entry('P', 150n), entry('Q', 150n)], /duplicates/, 0n],
    [[entry('P', 100n)], /short/, 200n],
    [[entry('P', 333n)], /Overpaid/, -33n],
    [[entry('P', 300n, 'REF', 'USD', 'Robin')], /names differ/, 0n],
  ]
  for (const [payments, reason, difference] of cases) {
    const [item] = reconcile(openBook(invoices, payments))
    assert.equal(item.status, 'review')
    assert.equal(item.difference, difference)
    assert.match(item.reason, reason)
  }
})

test('no guessing by amount, casing, empty reference, or across currencies', () => {
  for (const [a, b] of [
    [entry('I'), entry('P', 300n, 'ref')],
    [entry('I'), entry('P', 300n, 'REF', 'EUR')],
    [entry('I', 300n, ''), entry('P', 300n, '')],
  ]) {
    const items = reconcile(openBook([a], [b]))
    assert.deepEqual(items.map(item => item.status), ['unmatched', 'unmatched'])
    assert.equal(items[1].difference, null)
  }
  const book = openBook([entry('U'), entry('E', 300n, 'REF', 'EUR')], [entry('P')])
  assert.deepEqual(reconcile(book).map(item => item.status), ['matched', 'unmatched'])
})

test('ambiguous references leave one payment unassigned until a user explicitly links an invoice', () => {
  const book = openBook([entry('A'), entry('B', 200n)], [entry('P')])
  assert.deepEqual(reconcile(book).map(item => item.status), ['review', 'review', 'unmatched'])
  const next = editPayments(book, 'A', ['P'])
  const items = reconcile(next)
  assert.deepEqual(items.map(item => item.status), ['matched', 'review'])
  assert.equal(items[0].manual, true)
  assert.equal(book.assignments.size, 0)
  assert.match(report(next), /"A",manual/)
})

test('invalid links fail atomically and a payment cannot be counted twice', () => {
  const book = openBook([entry('A'), entry('B', 300n, '2')], [entry('P'), entry('Q', 300n, '', 'GBP')])
  assert.throws(() => editPayments(book, 'B', ['P']), /unlinked/)
  assert.throws(() => editPayments(book, 'A', ['P', 'P']), /Duplicate/)
  assert.throws(() => editPayments(book, 'A', ['Q']), /currency/)
  assert.throws(() => editPayments(book, 'A', ['unknown']), /unlinked/)
  assert.throws(() => editPayments(book, 'unknown', ['P']), /Unknown/)
  assert.equal(book.assignments.size, 0)
  const released = editPayments(book, 'A', [])
  assert.equal(reconcile(released).find(item => item.key === 'p:P').manual, true)
  const reassigned = editPayments(released, 'B', ['P'])
  assert.deepEqual(reconcile(reassigned).map(item => item.status), ['unmatched', 'matched', 'unmatched'])
})

test('review flags are independent of discrepancies and invalidate on edits', () => {
  const book = toggleReview(demo, 'i:AR-2047')
  assert.equal(reconcile(book)[0].reviewed, true)
  assert.equal(reconcile(book)[0].status, 'review')
  assert.equal(reconcile(toggleReview(book, 'i:AR-2047'))[0].reviewed, false)
  const edited = editPayments(book, 'AR-2047', ['PAY-8821'])
  assert.equal(reconcile(edited)[0].reviewed, false)
  const relinked = editPayments(toggleReview(edited, 'p:PAY-8822'), 'AR-2047', ['PAY-8821', 'PAY-8822'])
  assert.equal(relinked.reviewed.size, 0)
})

test('report contains every source exactly once and totals only appear on invoice lines', () => {
  const [columns, ...rows] = csvRows(report(toggleReview(demo, 'i:AR-2047')))
  assert.equal(rows.length, demo.invoices.length + demo.payments.length)
  assert.equal(new Set(rows.map(row => row[1])).size, rows.length)
  assert.ok(rows.every(row => row.length === columns.length))
  assert.deepEqual(rows[0].slice(8, 12), ['1200.00', '50.00', 'Needs review', 'yes'])
  assert.deepEqual(rows[1].slice(6, 12), ['AR-2047', 'reference', '', '', 'Needs review', 'yes'])
  assert.equal(rows.at(-1)[7], 'unlinked')
  const payment = entry('@formula', 400n, 'REF', 'USD', '=SUM("a,b")')
  const [, invoice, paid] = csvRows(report(openBook(invoices, [payment])))
  assert.equal(invoice[9], '-1.00')
  assert.equal(paid[1], "'@formula")
  assert.equal(paid[3], "'=SUM(\"a,b\")")
})

test('either export may contain only headers, while two empty exports are rejected', () => {
  assert.equal(reconcile(openBook(invoices, []))[0].status, 'unmatched')
  assert.equal(reconcile(openBook([], [entry('P')]))[0].kind, 'payment')
  assert.throws(() => openBook([], []), /at least one/)
})

test('a full batch preserves every payment exactly once even with heavily colliding references', () => {
  const invoices = Array.from({ length: 5000 }, (_, i) => entry('I' + i, 100n, 'R' + (i % 3800)))
  const payments = Array.from({ length: 5000 }, (_, i) => entry('P' + i, 100n, 'R' + (i % 4100)))
  const items = reconcile(openBook(invoices, payments))
  const used = items.flatMap(item => item.kind === 'payment' ? [item.record] : item.payments)
  assert.equal(used.length, payments.length)
  assert.equal(new Set(used.map(payment => payment.id)).size, payments.length)
})
