import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { LoginGate } from './components/LoginGate'
import { removeOldServiceWorkers, requestPersistentStorage } from './lib/browser'
import { forgetStoredLlmKey } from './lib/settings'
import './index.css'

removeOldServiceWorkers()
requestPersistentStorage()
forgetStoredLlmKey()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LoginGate>
      <App />
    </LoginGate>
  </StrictMode>,
)
