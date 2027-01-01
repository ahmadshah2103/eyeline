import { useMemo, useState } from 'react'
import { Dialog, OwnerChip, SeverityBadge, StatusBadge } from '../components/ui'
import { formatDateTime, incidentElapsed } from '../format'
import { PEOPLE, personById } from '../people'
import { hrefFor } from '../routing'
import { useRelay } from '../store'
import type { IncidentStatus } from '../types'

export function IncidentDetailPage({
  incidentId,
  onToast,
}: {
  incidentId: string
  onToast: (title: string, detail: string) => void
}) {
  const { state, now, postUpdate, reassignOwner, setStatus, escalate, archive } = useRelay()
  const incident = state.incidents.find((entry) => entry.id === incidentId)
  const [update, setUpdate] = useState('')
  const [updateError, setUpdateError] = useState('')
  const [ownerId, setOwnerId] = useState(incident?.ownerId ?? PEOPLE[0]?.id ?? 'maya')
  const [dialog, setDialog] = useState<'escalate' | 'archive' | null>(null)

  const nextActions = useMemo(() => {
    if (!incident) return []
    const actions: { label: string; status: IncidentStatus }[] = []
    if (incident.status === 'Triggered') actions.push({ label: 'Acknowledge', status: 'Acknowledged' })
    if (incident.status === 'Acknowledged') actions.push({ label: 'Mitigate', status: 'Mitigated' })
    if (incident.status === 'Mitigated' || incident.status === 'Acknowledged') {
      actions.push({ label: 'Resolve', status: 'Resolved' })
    }
    return actions
  }, [incident])

  if (!incident) {
    return (
      <main id="main" className="page" tabIndex={-1}>
        <div className="empty-state panel">
          Incident {incidentId} was not found. <a href={hrefFor({ name: 'incidents' })}>Back to incidents</a>
        </div>
      </main>
    )
  }

  return (
    <main id="main" className="page" tabIndex={-1}>
      <nav className="breadcrumb" aria-label="Breadcrumb">
        <a href={hrefFor({ name: 'incidents' })}>Incidents</a>
        <span>/</span>
        <span className="mono">{incident.id}</span>
      </nav>

      <div className="page-header">
        <div>
          <div className="page-kicker">{incident.service}</div>
          <h1 className="page-title">{incident.title}</h1>
          <p className="page-copy">{incident.summary}</p>
        </div>
        <div className="action-row">
          <SeverityBadge severity={incident.severity} />
          <StatusBadge status={incident.status} />
          {incident.escalated ? <span className="badge badge-red">All-hands</span> : null}
          {incident.archived ? <span className="badge badge-gray">Archived</span> : null}
        </div>
      </div>

      {incident.severity === 'SEV-1' && incident.status !== 'Resolved' ? (
        <div className="banner banner-red">
          SEV-1 is active. Keep the timeline current and escalate if customer impact is still spreading.
        </div>
      ) : null}

      <div className="detail-grid">
        <div className="detail-main">
          <section className="panel section">
            <h2 className="section-title">Response actions</h2>
            <div className="action-row">
              {nextActions.map((action) => (
                <button
                  key={action.status}
                  type="button"
                  className="btn btn-secondary"
                  disabled={incident.archived}
                  onClick={() => {
                    setStatus(incident.id, action.status)
                    onToast(`${action.label}d`, `${incident.id} is now ${action.status}.`)
                  }}
                >
                  {action.label}
                </button>
              ))}
              <button
                type="button"
                className="btn btn-secondary"
                disabled={incident.archived || incident.escalated}
                onClick={() => setDialog('escalate')}
              >
                Escalate to All-Hands
              </button>
              <button
                type="button"
                className="btn btn-error"
                disabled={incident.archived}
                onClick={() => setDialog('archive')}
              >
                Close & Archive Incident
              </button>
            </div>
          </section>

          <section className="panel section">
            <h2 className="section-title">Post an update</h2>
            <form
              onSubmit={(event) => {
                event.preventDefault()
                if (update.trim().length < 8) {
                  setUpdateError('Write at least 8 characters so the timeline stays useful.')
                  return
                }
                postUpdate(incident.id, update)
                setUpdate('')
                setUpdateError('')
                onToast('Update posted', `${incident.id} timeline was updated.`)
              }}
            >
              <div className={`field ${updateError ? 'invalid' : ''}`}>
                <label htmlFor="incident-update">Update</label>
                <textarea
                  id="incident-update"
                  className="textarea-field"
                  value={update}
                  onChange={(event) => setUpdate(event.target.value)}
                  placeholder="What changed, what you tried, and what happens next."
                  disabled={incident.archived}
                />
                {updateError ? <div className="field-error">{updateError}</div> : <div className="field-hint">Visible to the rest of the on-call team.</div>}
              </div>
              <div className="action-row" style={{ marginTop: 12 }}>
                <button type="submit" className="btn btn-primary" disabled={incident.archived}>
                  Post Update
                </button>
              </div>
            </form>
          </section>

          <section className="panel section">
            <h2 className="section-title">Timeline</h2>
            <ol className="timeline">
              {[...incident.timeline].reverse().map((event, index, list) => (
                <li className="timeline-item" key={event.id}>
                  <div className="timeline-rail">
                    <span className="timeline-dot" />
                    {index < list.length - 1 ? <span className="timeline-line" /> : null}
                  </div>
                  <div className="timeline-body">
                    <div className="timeline-meta">
                      <span>{personById(event.actorId).name}</span>
                      <span className="mono tabular">{formatDateTime(event.at)}</span>
                    </div>
                    <p>{event.message}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <aside className="detail-side">
          <section className="panel section">
            <h2 className="section-title">Details</h2>
            <div className="meta-list">
              <div className="meta-item">
                <span className="meta-label">Elapsed</span>
                <span className="mono tabular">{incidentElapsed(incident, now)}</span>
              </div>
              <div className="meta-item">
                <span className="meta-label">Opened</span>
                <span className="mono tabular">{formatDateTime(incident.createdAt)}</span>
              </div>
              <div className="meta-item">
                <span className="meta-label">Owner</span>
                <OwnerChip ownerId={incident.ownerId} />
              </div>
            </div>
          </section>

          <section className="panel section">
            <h2 className="section-title">Reassign owner</h2>
            <div className="field">
              <label htmlFor="owner-select">Owner</label>
              <select
                id="owner-select"
                className="select-field"
                value={ownerId}
                disabled={incident.archived}
                onChange={(event) => setOwnerId(event.target.value)}
              >
                {PEOPLE.map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="action-row" style={{ marginTop: 12 }}>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={incident.archived || ownerId === incident.ownerId}
                onClick={() => {
                  reassignOwner(incident.id, ownerId)
                  onToast('Owner reassigned', `${incident.id} is now owned by ${personById(ownerId).name}.`)
                }}
              >
                Reassign Owner
              </button>
            </div>
          </section>
        </aside>
      </div>

      {dialog === 'escalate' ? (
        <Dialog
          title="Escalate to All-Hands"
          confirmLabel="Escalate to All-Hands"
          confirmTone="error"
          onClose={() => setDialog(null)}
          onConfirm={() => {
            escalate(incident.id)
            setDialog(null)
            onToast('Escalated', `${incident.id} was escalated to all-hands.`)
          }}
        >
          <p>This pages every service owner and marks the incident as all-hands. Use it when customer impact is spreading or the current owner needs the full team.</p>
        </Dialog>
      ) : null}

      {dialog === 'archive' ? (
        <Dialog
          title="Close & Archive Incident"
          confirmLabel="Close & Archive Incident"
          confirmTone="error"
          onClose={() => setDialog(null)}
          onConfirm={() => {
            archive(incident.id)
            setDialog(null)
            onToast('Incident archived', `${incident.id} was closed and moved to the archive.`)
          }}
        >
          <p>This resolves the incident if needed and removes it from the active queue. The timeline stays available under Archived.</p>
        </Dialog>
      ) : null}
    </main>
  )
}
