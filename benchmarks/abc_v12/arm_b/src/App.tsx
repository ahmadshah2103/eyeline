import { useEffect, useMemo, useState } from 'react'
import { ToastStack, type ToastItem } from './components/ui'
import { IncidentDetailPage } from './pages/IncidentDetailPage'
import { IncidentsPage } from './pages/IncidentsPage'
import { NewIncidentPage } from './pages/NewIncidentPage'
import { OnCallPage } from './pages/OnCallPage'
import { hrefFor, parseHash } from './routing'
import { RelayProvider, useRelay } from './store'
import { uid } from './format'
import type { Route } from './types'

export default function App() {
  return (
    <RelayProvider>
      <RelayApp />
    </RelayProvider>
  )
}

function RelayApp() {
  const { theme, toggleTheme } = useRelay()
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash))
  const [toasts, setToasts] = useState<ToastItem[]>([])

  useEffect(() => {
    if (!window.location.hash) {
      window.location.hash = '#/incidents'
    }
    const onHash = () => setRoute(parseHash(window.location.hash))
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const pushToast = (title: string, detail: string) => {
    const id = uid('toast')
    setToasts((current) => [...current, { id, title, detail }])
    window.setTimeout(() => {
      setToasts((current) => current.filter((toast) => toast.id !== id))
    }, 3200)
  }

  const current = useMemo(() => route, [route])

  return (
    <div className="app-shell">
      <a
        className="skip-link"
        href="#main"
        onClick={(event) => {
          event.preventDefault()
          document.getElementById('main')?.focus()
        }}
      >
        Skip to content
      </a>
      <header className="topbar">
        <a className="brand" href={hrefFor({ name: 'incidents' })}>
          <span className="brand-mark">R</span>
          <span>
            <span className="brand-name">Relay</span>
            <span className="brand-sub"> · Incident console</span>
          </span>
        </a>
        <nav className="nav-desktop" aria-label="Primary">
          <a className="nav-link" href={hrefFor({ name: 'incidents' })} aria-current={current.name === 'incidents' || current.name === 'incident' ? 'page' : undefined}>
            Incidents
          </a>
          <a className="nav-link" href={hrefFor({ name: 'oncall' })} aria-current={current.name === 'oncall' ? 'page' : undefined}>
            On-call
          </a>
        </nav>
        <div className="topbar-spacer" />
        <div className="topbar-actions">
          <button
            type="button"
            className="btn btn-secondary btn-icon"
            onClick={toggleTheme}
            aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
          >
            {theme === 'light' ? '☾' : '☀'}
          </button>
          <a className="btn btn-primary desktop-only" href={hrefFor({ name: 'new' })}>
            New Incident
          </a>
        </div>
      </header>

      {current.name === 'incidents' ? <IncidentsPage /> : null}
      {current.name === 'incident' ? (
        <IncidentDetailPage key={current.id} incidentId={current.id} onToast={pushToast} />
      ) : null}
      {current.name === 'new' ? <NewIncidentPage onToast={pushToast} /> : null}
      {current.name === 'oncall' ? <OnCallPage onToast={pushToast} /> : null}

      <nav className="bottom-nav" aria-label="Mobile">
        <a href={hrefFor({ name: 'incidents' })} aria-current={current.name === 'incidents' || current.name === 'incident' ? 'page' : undefined}>
          Incidents
        </a>
        <a href={hrefFor({ name: 'oncall' })} aria-current={current.name === 'oncall' ? 'page' : undefined}>
          On-call
        </a>
        <a href={hrefFor({ name: 'new' })} aria-current={current.name === 'new' ? 'page' : undefined}>
          New
        </a>
      </nav>

      <ToastStack toasts={toasts} />
    </div>
  )
}
