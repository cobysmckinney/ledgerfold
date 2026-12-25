import test from 'node:test'
import assert from 'node:assert/strict'
import { csvRows, csvText, parseFile, readFile, MAX_BYTES, MAX_ROWS } from '../src/csv.ts'
import { decimal, parseMoney, scales } from '../src/money.ts'

const invoice = 'invoice_id,reference,customer,amount,currency\n'
const line = 'I1,42,Pine,12.00,USD'

test('quoted commas, escaped quotes, embedded CRLF, BOM, empty cells and mixed line endings', () => {
  assert.deepEqual(csvRows('\uFEFFone,"two, ""three""",\r\n4,"5\r\n6",7\r8,9,10\n'), [
    ['one', 'two, "three"', ''], ['4', '5\r\n6', '7'], ['8', '9', '10'],
  ])
})

test('extra columns and reordered headers are allowed, values keep IDs and case', () => {
  const input = ' Currency,unused,invoice_ID,Reference,amount,customer\nusd,ok,001,Aa,9.2,"Lark, ""West"""'
  assert.deepEqual(parseFile(input, 'invoice'), [
    { id: '001', reference: 'Aa', customer: 'Lark, "West"', amount: 920n, currency: 'USD' },
  ])
  assert.deepEqual(parseFile(invoice, 'invoice'), [])
})

test('invalid row width, quote states or controls never produce a partial import', () => {
  for (const malformed of ['"open', 'bare"', '"closed"x', 'u\u0000', 'u\u202e', 'a,b,c']) {
    assert.throws(() => parseFile(invoice + line + '\n' + malformed, 'invoice'), /Record 3|control/)
  }
})

test('missing columns, duplicate headers, empty IDs, reused IDs and blank invoice names fail clearly', () => {
  assert.throws(() => parseFile('a,b', 'invoice'), /Missing columns/)
  assert.throws(() => parseFile('invoice_id, INVOICE_ID', 'invoice'), /unique/)
  assert.throws(() => parseFile(invoice + ',a,b,1,USD', 'invoice'), /Missing invoice_id/)
  assert.throws(() => parseFile(invoice + line + '\n' + line, 'invoice'), /Duplicate invoice_id/)
  assert.throws(() => parseFile(invoice + 'I,42,,1,USD', 'invoice'), /Missing customer/)
  assert.throws(() => parseFile(invoice + 'I,"a\nb",c,1,USD', 'invoice'), /one line/)
  assert.throws(() => parseFile(invoice + 'I,' + 'a'.repeat(161) + ',c,1,USD', 'invoice'), /160/)
})

test('byte, row and column caps apply before loading an oversized table', () => {
  assert.throws(() => csvRows('é'.repeat(MAX_BYTES / 2 + 1)), /2 MiB/)
  assert.throws(() => csvRows('a\n'.repeat(MAX_ROWS + 2)), /5,000/)
  assert.throws(() => csvRows(','.repeat(64)), /64/)
  assert.equal(csvRows('a\n'.repeat(MAX_ROWS + 1)).length, MAX_ROWS + 1)
})

test('file read errors state which export failed and reject invalid UTF-8', async () => {
  const invalid = new File([new Uint8Array([0xff])], 'broken.csv')
  await assert.rejects(readFile(invalid, 'payment'), /Payments .*UTF-8/)
  await assert.rejects(readFile(new File(['x'.repeat(MAX_BYTES + 1)], 'big.csv'), 'invoice'), /Invoices .*2 MiB/)
  assert.equal((await readFile(new File([invoice + line], 'good.csv'), 'invoice'))[0].id, 'I1')
})

test('spreadsheet formula prefixes are neutralized even behind whitespace and invisible text', () => {
  for (const value of ['=SUM(1,2)', ' +42', '\t@x', '\n=1', '-1+2', '\u200B=1', '＠A', '＝A', '\rtext']) {
    assert.equal(csvRows(csvText(value))[0][0], "'" + value)
  }
  assert.equal(csvRows(csvText('Berry, "South"'))[0][0], 'Berry, "South"')
})

test('decimal math never crosses the floating point boundary', () => {
  assert.equal(parseMoney('0.10', 'USD') + parseMoney('0.20', 'USD'), 30n)
  const large = '123456789012345678901234.56'
  assert.equal(decimal(parseMoney(large, 'USD'), 'USD'), large)
  assert.equal(decimal(-101012n, 'USD', true), '-1,010.12')
  assert.equal(parseMoney('1', 'JPY'), 1n)
  assert.equal(parseMoney('0.001', 'KWD'), 1n)
  for (const currency of scales.keys()) {
    for (const value of [1n, 19n, 100045n, 999999999999999999n]) {
      assert.equal(parseMoney(decimal(value, currency), currency), value)
    }
  }
})

test('unknown currencies, excessive precision, locale ambiguity and nonpositive money are rejected', () => {
  for (const invalid of ['1,234', '+1', '-1', '.1', '1.', '1e3', 'NaN', '1.234', '0.00', 'Infinity', '=2']) {
    assert.throws(() => parseMoney(invalid, 'USD'))
  }
  assert.throws(() => parseMoney('1.00', 'JPY'), /0 decimal/)
  assert.throws(() => parseMoney('1', 'ZZZ'), /currency/)
})
