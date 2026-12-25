import { parseMoney } from './money.ts'

export interface Entry {
  id: string
  reference: string
  customer: string
  amount: bigint
  currency: string
}

export const MAX_BYTES = 2 * 1024 * 1024
export const MAX_ROWS = 5000
const MAX_COLUMNS = 64

// A record may span physical lines. Only a delimiter or line break can follow
// a closing quote. A second quote escapes it while inside a quoted field.
export function csvRows(source: string): string[][] {
  const text = source.replace(/^\uFEFF/, '')
  if (text.length > MAX_BYTES || new TextEncoder().encode(text).length > MAX_BYTES) {
    throw new Error('Each file must be 2 MiB or smaller.')
  }
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(text)) {
    throw new Error('Unsupported control character. Check the CSV encoding and use UTF-8.')
  }

  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  let closed = false
  const fail = (detail: string) => new Error('Record ' + (rows.length + 1) + ' — ' + detail)
  const endField = () => {
    if (row.length >= MAX_COLUMNS) throw fail('Too many columns. The limit is 64.')
    row.push(field)
    field = ''
    closed = false
  }

  for (let i = 0; i <= text.length; i++) {
    const ch = text[i]
    if (quoted) {
      if (ch === undefined) throw fail('Unclosed quoted field.')
      if (ch !== '"') field += ch
      else if (text[i + 1] === '"') {
        field += '"'
        i++
      } else {
        quoted = false
        closed = true
      }
    } else if (ch === undefined || ch === '\r' || ch === '\n') {
      if (row.length || field || closed) {
        endField()
        if (rows.length > MAX_ROWS) throw fail('The limit is 5,000 data records per file.')
        rows.push(row)
        row = []
      }
      if (ch === '\r' && text[i + 1] === '\n') i++
    } else if (ch === ',') endField()
    else if (closed) throw fail('Unexpected text after a closing quote.')
    else if (ch === '"') {
      if (field) throw fail('Unexpected quote. Double inner quotes inside a quoted field.')
      quoted = true
    } else field += ch
  }
  return rows
}

export function parseFile(source: string, type: 'invoice' | 'payment'): Entry[] {
  const [header, ...rows] = csvRows(source)
  if (!header) throw new Error('The file is empty.')
  const names = header.map(h => h.trim().toLowerCase())
  if (names.some(h => !h) || new Set(names).size !== names.length) {
    throw new Error('Every column needs a unique, non-empty header.')
  }
  const key = type + '_id'
  const required = [key, 'reference', 'customer', 'amount', 'currency']
  const missing = required.filter(name => !names.includes(name))
  if (missing.length) throw new Error('Missing columns — ' + missing.join(', ') + '.')
  const columns = required.map(name => names.indexOf(name))
  const ids = new Set<string>()
  return rows.map((row, i) => {
    try {
      if (row.length !== names.length) throw new Error('Column count differs from the header.')
      const [id, reference, customer, value, code] = columns.map(col => row[col].trim())
      if (!id) throw new Error('Missing ' + key + '.')
      if (ids.has(id)) throw new Error('Duplicate ' + key + '. Use one unique ID per record.')
      if ([id, reference, customer].some(item => item.length > 160)) {
        throw new Error('IDs, references and customer names have a 160 character limit.')
      }
      if (/[\t\r\n]/.test(id + reference)) throw new Error('IDs and references must be one line.')
      if (type === 'invoice' && !customer) throw new Error('Missing customer on invoice.')
      ids.add(id)
      const currency = code.toUpperCase()
      const amount = parseMoney(value, currency)
      return { id, reference, customer, amount, currency }
    } catch (error) {
      throw new Error('Record ' + (i + 2) + ' — ' + (error as Error).message)
    }
  })
}

export async function readFile(file: File, type: 'invoice' | 'payment'): Promise<Entry[]> {
  try {
    if (file.size > MAX_BYTES) throw new Error('The file exceeds 2 MiB.')
    let text: string
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())
    } catch {
      throw new Error('Could not read this file. Save as UTF-8 CSV and try again.')
    }
    return parseFile(text, type)
  } catch (error) {
    const label = type === 'invoice' ? 'Invoices' : 'Payments'
    throw new Error(label + ' — ' + (error as Error).message)
  }
}

// Escape quotes independently of spreadsheet formula protection. Keep generated
// decimal fields separate so that negative numeric differences stay numeric.
export function csvText(value: string) {
  const guarded = /^[\s\p{Cf}]*[=+\-@＝＋－＠]/u.test(value) || /^[\t\r\n]/.test(value)
    ? "'" + value : value
  return '"' + guarded.replaceAll('"', '""') + '"'
}
