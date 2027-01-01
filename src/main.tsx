import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { initPwaListeners } from './hooks/use-pwa'
import { App } from './App'
import './index.css'

initPwaListeners()

const container = document.getElementById('root')
if (!container) throw new Error('Missing #root element in index.html')

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
