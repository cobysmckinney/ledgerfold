import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'

// Keep the shipped file self-contained, reproducible and usable from a file URL.
const path = 'docs/index.html'
let html = (await readFile(path, 'utf8')).replaceAll('\r\n', '\n')
const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)]
if (scripts.length !== 1 || !scripts[0][1] || /<(?:script|link)\b[^>]*(?:src|href)="(?!data:)/i.test(html)) {
  throw new Error('Expected one inline application with no external assets.')
}
const digest = createHash('sha256').update(scripts[0][1]).digest('base64')
const policy = [
  "default-src 'none'",
  "script-src 'sha256-" + digest + "'",
  "style-src 'unsafe-inline'",
  'font-src data:',
  'img-src data:',
  "connect-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ')
const notices = await Promise.all(['react', 'react-dom', 'scheduler', 'lucide-react', '@fontsource-variable/inter']
  .map(async name => name + '\n' + await readFile('node_modules/' + name + '/LICENSE', 'utf8')))
const licenses = notices.join('\n\n').replaceAll('--', '—').replaceAll('\r\n', '\n').replace(/[ \t]+$/gm, '')
html = html.replace('<head>', '<head>\n    <meta http-equiv="Content-Security-Policy" content="' + policy + '" />')
await writeFile(path, html.replace(/[ \t]*<\/head>/, () => '<!-- Third-party licenses\n' + licenses + '\n-->\n</head>'))
