import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import './style.css'
import './dialogs.css'
import './responsive.css'

// Capture the shipped shell before rendering. A later offline download never
// serializes the active table, imported text, user decisions, or file fields.
const offline = import.meta.env.PROD ? '<!doctype html>\n' + document.documentElement.outerHTML : ''
createRoot(document.getElementById('root')!).render(<App offline={offline} />)
