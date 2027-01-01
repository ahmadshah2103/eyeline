import { useEffect, useMemo, useRef, useState } from 'react'
import { OwnerChip, SeverityBadge, StatusBadge } from '../components/ui'
import { formatDateTime, incidentElapsed } from '../format'
import { hrefFor } from '../routing'
import { useRelay } from '../store'
import { SERVICES, SEVERITIES, STATUSES, type Incident } from '../types'

export function IncidentsPage() {
  const { state, now } = useRelay()
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('all')
  const [severity, setSeverity] = useState('all')
  const [service, setService] = useState('all')
  const [scope, setScope] = useState<'open' | 'all' | 'archived'>('open')
  const searchRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === '/' && !(event.target instanceof HTMLInputElement) && !(event.target instanceof HTMLTextAreaElement)) {
        event.preventDefault()
        searchRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return state.incidents.filter((incident) => {
      if (scope === 'open' && (incident.archived || incident.status === 'Resolved')) return false
      if (scope === 'archived' && !incident.archived) return false
      if (scope === 'all' && incident.archived) return false
      if (status !== 'all' && incident.status !== status) return false
      if (severity !== 'all' && incident.severity !== severity) return false
      if (service !== 'all' && incident.service !== service) return false
      if (!needle) return true
      return [incident.id, incident.title, incident.summary, incident.service, incident.ownerId]
        .join(' ')
        .toLowerCase()
        .includes(needle)
    })
  }, [query, scope, service, severity, state.incidents, status])

  const openIncidents = state.incidents.filter((incident) => !incident.archived && incident.status !== 'Resolved')
  const sev1 = openIncidents.filter((incident) => incident.severity === 'SEV-1').length
  const unacked = openIncidents.filter((incident) => incident.status === 'Triggered').length

  return (
    <main id="main" className="page" tabIndex={-1}>
      <div className="page-header">
        <div>
          <div className="page-kicker">Operations</div>
          <h1 className="page-title">Incidents</h1>
          <p className="page-copy">
            Active and recent production incidents across payments-api, search-indexer, and auth-gateway.
          </p>
        </div>
      </div>

      <section className="metrics" aria-label="Incident summary">
        <article className="metric">
          <div className="metric-label">Open incidents</div>
          <div className="metric-value">{openIncidents.length}</div>
        </article>
        <article className="metric">
          <div className="metric-label">SEV-1 open</div>
          <div className="metric-value">{sev1}</div>
        </article>
        <article className="metric">
          <div className="metric-label">Unacknowledged</div>
          <div className="metric-value">{unacked}</div>
        </article>
        <article className="metric">
          <div className="metric-label">Resolved recently</div>
          <div className="metric-value">
            {state.incidents.filter((incident) => incident.status === 'Resolved' && !incident.archived).length}
          </div>
        </article>
      </section>

      <div className="toolbar">
        <div className="search-wrap">
          <span className="search-icon" aria-hidden="true">
            ⌕
          </span>
          <input
            ref={searchRef}
            className="search-field"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search incidents, services, owners"
            aria-label="Search incidents"
          />
        </div>
        <select className="select-field filter-select" value={scope} onChange={(event) => setScope(event.target.value as typeof scope)} aria-label="Incident scope">
          <option value="open">Open</option>
          <option value="all">Recent</option>
          <option value="archived">Archived</option>
        </select>
        <select className="select-field filter-select" value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter by status">
          <option value="all">All statuses</option>
          {STATUSES.map((entry) => (
            <option key={entry} value={entry}>
              {entry}
            </option>
          ))}
        </select>
        <select className="select-field filter-select" value={severity} onChange={(event) => setSeverity(event.target.value)} aria-label="Filter by severity">
          <option value="all">All severities</option>
          {SEVERITIES.map((entry) => (
            <option key={entry} value={entry}>
              {entry}
            </option>
          ))}
        </select>
        <select className="select-field filter-select" value={service} onChange={(event) => setService(event.target.value)} aria-label="Filter by service">
          <option value="all">All services</option>
          {SERVICES.map((entry) => (
            <option key={entry} value={entry}>
              {entry}
            </option>
          ))}
        </select>
      </div>

      <section className="panel">
        {visible.length === 0 ? (
          <div className="empty-state">No incidents match the current search and filters.</div>
        ) : (
          <>
            <div className="table-wrap">
              <table className="incident-table">
                <thead>
                  <tr>
                    <th>Incident</th>
                    <th>Severity</th>
                    <th>Service</th>
                    <th>Status</th>
                    <th>Owner</th>
                    <th>Elapsed</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((incident) => (
                    <IncidentRow key={incident.id} incident={incident} now={now} />
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mobile-list">
              {visible.map((incident) => (
                <a key={incident.id} className="incident-card" href={hrefFor({ name: 'incident', id: incident.id })}>
                  <div className="card-row">
                    <div>
                      <div className="incident-id">{incident.id}</div>
                      <div className="incident-title">{incident.title}</div>
                    </div>
                    <span className="mono tabular">{incidentElapsed(incident, now)}</span>
                  </div>
                  <div className="card-meta">
                    <SeverityBadge severity={incident.severity} />
                    <StatusBadge status={incident.status} />
                    <span className="badge badge-gray">{incident.service}</span>
                  </div>
                </a>
              ))}
            </div>
          </>
        )}
      </section>
    </main>
  )
}

function IncidentRow({ incident, now }: { incident: Incident; now: number }) {
  return (
    <tr
      tabIndex={0}
      onClick={() => {
        window.location.hash = hrefFor({ name: 'incident', id: incident.id })
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          window.location.hash = hrefFor({ name: 'incident', id: incident.id })
        }
      }}
    >
      <td>
        <div className="incident-id">{incident.id}</div>
        <div className="incident-title">{incident.title}</div>
        <div className="incident-sub">Updated {formatDateTime(incident.updatedAt)}</div>
      </td>
      <td>
        <SeverityBadge severity={incident.severity} />
      </td>
      <td className="mono">{incident.service}</td>
      <td>
        <StatusBadge status={incident.status} />
      </td>
      <td>
        <OwnerChip ownerId={incident.ownerId} />
      </td>
      <td className="mono tabular">{incidentElapsed(incident, now)}</td>
    </tr>
  )
}
