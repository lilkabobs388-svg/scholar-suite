import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/amiri/400.css'
import '@fontsource/dm-sans/400.css'
import '@fontsource/dm-sans/600.css'
import '@fontsource/libre-baskerville/400.css'
import './index.css'
import StudyDesk from './StudyDesk.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <StudyDesk />
  </StrictMode>,
)

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(console.warn))
}
