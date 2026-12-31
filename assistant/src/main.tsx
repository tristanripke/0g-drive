import React from 'react'
import ReactDOM from 'react-dom/client'
import '@fontsource-variable/albert-sans/wght.css'
import App from './App'
import { allowedParents, initialLang, initialLayout, initialTheme, parentOrigin, subscribeLang } from './bridge'
import { setLanguage, useI18n } from './i18n'
import './style.css'

const theme = initialTheme()
document.documentElement.dataset.theme = theme
document.documentElement.dataset.layout = initialLayout()
const lang = initialLang()
if (lang) setLanguage(lang)
subscribeLang(setLanguage)

// The assistant only runs inside the drive's panel. Opened on its own (or
// framed by a page that isn't an allowed drive) it shows a pointer to the
// drive instead. The host also redirects direct visits (vercel.json); this
// covers browsers that don't send Sec-Fetch-Dest. Dev keeps the standalone
// page for working on the assistant by itself.
function Elsewhere() {
  const { t } = useI18n()
  const drive = allowedParents().find((o) => !o.includes('*'))
  return (
    <main className="elsewhere">
      <h1>{t('elsewhere.title')}</h1>
      <p>{t('elsewhere.body')}</p>
      {drive && (
        <a className="btn primary" href={drive}>
          {t('elsewhere.action')}
        </a>
      )}
    </main>
  )
}

const rootEl = document.getElementById('root')
if (rootEl) {
  ReactDOM.createRoot(rootEl).render(
    <React.StrictMode>{parentOrigin || import.meta.env.DEV ? <App /> : <Elsewhere />}</React.StrictMode>
  )
}
