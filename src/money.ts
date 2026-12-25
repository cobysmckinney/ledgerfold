// The scale table is deliberately finite. Unknown codes never inherit an arbitrary precision.
export const scales = new Map([
  ['AUD', 2], ['BHD', 3], ['CAD', 2], ['CHF', 2], ['CLP', 0], ['CNY', 2],
  ['DKK', 2], ['EUR', 2], ['GBP', 2], ['HKD', 2], ['INR', 2], ['JPY', 0],
  ['KRW', 0], ['KWD', 3], ['MXN', 2], ['NOK', 2], ['NZD', 2], ['PLN', 2],
  ['SEK', 2], ['SGD', 2], ['USD', 2], ['ZAR', 2],
])

function digits(currency: string) {
  const places = scales.get(currency)
  if (places === undefined) throw new Error('Unsupported currency. See How it works for the list.')
  return places
}

export function parseMoney(input: string, currency: string): bigint {
  const scale = digits(currency)
  const parts = /^([0-9]{1,24})(?:\.([0-9]+))?$/.exec(input)
  if (!parts) throw new Error('Use a positive decimal amount with no signs or group separators.')
  const fraction = parts[2] ?? ''
  if (fraction.length > scale) {
    throw new Error(currency + ' allows ' + scale + ' decimal places. Amounts are never rounded.')
  }
  const amount = BigInt(parts[1] + fraction.padEnd(scale, '0'))
  if (amount === 0n) throw new Error('Amounts must be greater than zero.')
  return amount
}

export function decimal(amount: bigint, currency: string, grouped = false) {
  const scale = digits(currency)
  const value = (amount < 0n ? -amount : amount).toString().padStart(scale + 1, '0')
  const cut = value.length - scale
  const integer = value.slice(0, cut)
  const whole = grouped ? integer.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : integer
  return (amount < 0n ? '-' : '') + whole + (scale ? '.' + value.slice(cut) : '')
}

export const showMoney = (amount: bigint, currency: string) =>
  decimal(amount, currency, true) + ' ' + currency
