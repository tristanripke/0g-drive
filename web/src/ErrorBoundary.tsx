import { Component, type ErrorInfo, type ReactNode } from 'react'
import { t } from './i18n'

/**
 * Last line of defence: an error while rendering would otherwise unmount
 * the whole app and leave a blank page. Shows what went wrong and a reload
 * instead. Nothing is lost by reloading — the drive lives on 0G.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[app] render failed', error, info.componentStack)
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children
    return (
      <div className="crash" role="alert">
        <h1>{t('errorBoundary.title')}</h1>
        <p className="muted">{t('errorBoundary.body')}</p>
        <pre className="crash-detail">{error.message}</pre>
        <button className="btn primary" type="button" onClick={() => location.reload()}>
          {t('errorBoundary.reload')}
        </button>
      </div>
    )
  }
}

/**
 * Scoped error boundary for lazy views, modals, and the assistant panel so a
 * runtime error or failed chunk load recovers in place without tearing down
 * the active drive session or in-flight uploads.
 */
export class SectionErrorBoundary extends Component<
  {
    children: ReactNode
    resetKey?: string | number | null
    onClose?: () => void
  },
  { error: Error | null }
> {
  state = { error: null as Error | null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  componentDidUpdate(prevProps: { resetKey?: string | number | null }) {
    if (this.state.error && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ error: null })
    }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[section] render failed', error, info.componentStack)
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children
    return (
      <div className="crash crash-section" role="alert">
        <h2>{t('errorBoundary.sectionTitle')}</h2>
        <p className="muted">{t('errorBoundary.sectionBody')}</p>
        <pre className="crash-detail">{error.message}</pre>
        <div className="crash-actions">
          <button
            className="btn primary"
            type="button"
            onClick={() => this.setState({ error: null })}
          >
            {t('errorBoundary.retry')}
          </button>
          <button className="btn" type="button" onClick={() => location.reload()}>
            {t('errorBoundary.reload')}
          </button>
          {this.props.onClose && (
            <button
              className="btn ghost"
              type="button"
              onClick={() => {
                this.setState({ error: null })
                this.props.onClose?.()
              }}
            >
              {t('common.close')}
            </button>
          )}
        </div>
      </div>
    )
  }
}
