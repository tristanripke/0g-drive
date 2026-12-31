import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { ErrorBoundary } from './ErrorBoundary'
import { AskDialog } from './AskDialog'
// Bundled variable font (no font request leaves the site): the wght axis only
import '@fontsource-variable/albert-sans/wght.css'
import './tokens.css'
import './styles/base.css'
import './styles/layout.css'
import './styles/controls.css'
import './styles/views.css'
import './styles/overlays.css'

const rootEl = document.getElementById('root')
if (rootEl) {
  ReactDOM.createRoot(rootEl).render(
    <React.StrictMode>
      <ErrorBoundary>
        <App />
        <AskDialog />
      </ErrorBoundary>
    </React.StrictMode>
  )
}
