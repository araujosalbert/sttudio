import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import FirestoreErrorBoundary from './components/FirestoreErrorBoundary.jsx'
import './index.css'
import { registerSW } from 'virtual:pwa-register'

// Register PWA service worker for offline support and desktop/mobile install
registerSW({ immediate: true })

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <FirestoreErrorBoundary>
      <App />
    </FirestoreErrorBoundary>
  </React.StrictMode>,
)

