# LedgerFold

**Find the invoice that still needs a second look.** LedgerFold compares two CSV exports in your browser, shows how payments were linked and produces a line-by-line reconciliation report.

[Launch the live demo](https://cobysmckinney.github.io/ledgerfold/) · [Sample invoices](samples/invoices.csv) · [Sample payments](samples/payments.csv)

[![LedgerFold showing two payments against a $1,250 invoice with a $50 shortfall](assets/ledgerfold.png)](https://cobysmckinney.github.io/ledgerfold/)

## Try it in a minute

1. Open the demo. The selected Fern & Finch invoice shows **$700 + $500** against **$1,250**. Mark it reviewed. The $50 difference remains visible.
2. Search for `PAY-8819`. Juniper House paid in two installments that total exactly €540.
3. Click **Unmatched**. Select `PAY-8813`. Two invoices share its reference. Use **Assign invoice** to choose `AR-2040`, check the new difference and save the link.
4. Click **Export report**. Even with filters applied, the CSV includes all 23 source records. Use **Demo data → Restore demo** to start again.

All names, IDs and amounts in the demo are fictional.

## Use it offline

Choose **How it works → Save offline app** and open the downloaded HTML file in a modern browser. It opens with the demo, even if a different dataset was active at download time. You can also open [the built file](docs/index.html) from a local clone.

The hosted demo makes an initial page request to GitHub Pages. The built application bundles its code, icons and font, has no analytics or backend, and sets `connect-src 'none'`. File contents and review marks stay in memory. Reloading or restoring the demo discards them. Downloaded reports contain the imported data, so handle them accordingly.

## Import two CSVs

Use UTF-8 with comma separators and these headers. Column order is flexible and additional columns are ignored. Headers are case-insensitive. Give each record a unique ID within its file.

**Invoices**

```csv
invoice_id,reference,customer,amount,currency
AR-2047,INV-1047,Fern & Finch,1250.00,USD
```

**Payments**

```csv
payment_id,reference,customer,amount,currency
PAY-8821,INV-1047,Fern & Finch,700.00,USD
PAY-8822,INV-1047,Fern & Finch,500.00,USD
```

- Use positive decimal amounts with a period and no grouping separators or currency symbols. Extra precision is rejected. All math uses integer minor units with `bigint`.
- References may be blank. An invoice requires a customer. A payment may omit the customer value. A file with only headers is allowed if the other file contains data.
- Each file supports up to 2 MiB, 5,000 records and 64 columns. IDs, references and customer values have a 160-character limit. The importer validates both files before replacing the current dataset.

| Decimal places | Accepted currency codes |
| --- | --- |
| 0 | CLP, JPY, KRW |
| 2 | AUD, CAD, CHF, CNY, DKK, EUR, GBP, HKD, INR, MXN, NOK, NZD, PLN, SEK, SGD, USD, ZAR |
| 3 | BHD, KWD |

## What gets linked

Each invoice is one work item. Each payment without a link is another. LedgerFold trims surrounding spaces and looks for **one** invoice with the same non-empty, case-sensitive reference and currency. It groups all payments with that key. It never selects a subset just because the sum happens to balance.

| Outcome | What happened |
| --- | --- |
| Matched | The linked amount equals the invoice amount and no warning is present. An explicit manual link can also balance an invoice. |
| Needs review | The amounts differ, payment amounts repeat, a customer name conflicts or multiple invoices share an unresolved reference. |
| Unmatched | An invoice has no corresponding payment, or a payment has no single automatic destination. |

**Edit payments** lets you release a payment or add available payments in the invoice currency. Each payment belongs to at most one invoice. **Mark reviewed** records a separate check without changing the balance or the status. Changing links clears the affected review marks.

## Reading the report

Each invoice appears once, followed by its linked payments. Unlinked payments appear last. Only invoice rows contain `invoice_payment_total` and `invoice_difference`. A positive difference means a shortfall. A negative one indicates an overpayment. Payment rows identify the target invoice and the link method. Status, review mark and reason describe the work item.

Text fields are quoted, embedded quotes are escaped and formula-like prefixes are guarded with an apostrophe. Use a spreadsheet’s text import mode to preserve leading zeros and large identifiers. The report is a snapshot of the five supported fields and the review state. It cannot restore a session.

## Development

Use Node.js 22.18 or a newer LTS release and npm. The UI uses React, TypeScript and Vite. The matching engine and CSV parser run independently of the browser.

```sh
npm ci
npm run verify
npm run dev
```

- `npm test` runs the Node test suite covering CSV edge cases, precision, collisions, manual decisions and report integrity.
- `npm run build` type-checks and produces the self-contained `docs/index.html` served by GitHub Pages. Run it before publishing changes.
- [Matching rules](src/reconcile.ts) · [Decimal arithmetic](src/money.ts) · [CSV validation](src/csv.ts) · [Report writer](src/report.ts)

## Scope

This is an operational review tool. It supports whole payments applied to one invoice and multiple payments against one invoice. It does not handle refunds, credits, currency conversion, one payment spread across several invoices, or accounting-system writebacks. A review mark records a local decision without verifying settlement.

Built with AI assistance from OpenAI Codex as a portfolio project. The screenshot shows the running application. Third-party notices for React, Lucide and Inter are embedded in the built HTML.
