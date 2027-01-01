import { createRoot } from 'react-dom/client'
import '@fontsource-variable/archivo/standard.css'
import './index.css'
import { App } from './App'

// Ask the browser not to clear our data when space runs low. Safe to ignore if refused.
navigator.storage?.persist?.().catch(() => {})
createRoot(document.getElementById('root')!).render(<App />)

// Works offline once installed from a web address. The single-file copy doesn't need it.
if (import.meta.env.PROD && location.protocol.startsWith('http')) navigator.serviceWorker?.register('./sw.js').catch(() => {})
