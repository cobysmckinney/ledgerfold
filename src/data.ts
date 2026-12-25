import invoices from '../samples/invoices.csv?raw'
import payments from '../samples/payments.csv?raw'
import { parseFile } from './csv.ts'
import { openBook } from './reconcile.ts'

export const sample = { invoices, payments }

export function demo() {
  return openBook(parseFile(invoices, 'invoice'), parseFile(payments, 'payment'))
}

export function download(text: string, name: string, type = 'text/csv') {
  const url = URL.createObjectURL(new Blob([text], { type: type + ';charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000)
}
