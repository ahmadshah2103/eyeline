import { useEffect, useMemo, useState } from 'react'
import { CURRENT_USER_ID, TEAM, initials, personById } from './seed'
import {
  addOverride,
  archiveIncident,
  canChangeStatus,
  changeStatus,
  createIncident,
  currentShift,
  escalateIncident,
  filterIncidents,
  loadState,
  loadTheme,
  postUpdate,
  reassignOwner,
  saveState,
  saveTheme,
  upcomingHandoffs,
  validateIncident,
  validateOverride,
} from './store'
import { formatDateTime, formatDay, formatElapsed, hoursFromNow, toLocalInputValue } from './time'
import type {
  ConsoleState,
  Incident,
  IncidentFilters,
  IncidentStatus,
  ListScope,
  NewIncidentInput,
  OverrideInput,
  ServiceId,
  Severity,
  Theme,
  ViewId,
} from './types'
import { SERVICE_LABELS, SERVICES, SEVERITIES, STATUSES } from './types'

const EMPTY_INCIDENT: NewIncidentInput = {
  title: '',
  description: '',
  severity: '',
  service: '',
  ownerId: CURRENT_USER_ID,
}

function emptyOverride(): OverrideInput {
  return {
    service: '',
    personId: '',
    start: toLocalInputValue(new Date().toISOString()),
    end: toLocalInputValue(hoursFromNow(4)),
    reason: '',
  }
}

function Avatar({ personId }: { personId: string }) {
  const person = personById(personId)
  return (
    <span className="avatar" title={`${person.name} · ${person.role}`} aria-hidden="true">
      {initials(person.name)}
    </span>
  )
}

function SeverityBadge({ severity }: { severity: Severity }) {
  return <span className={`badge sev sev-${severity.slice(-1)}`}>{severity}</span>
}

function StatusBadge({ status }: { status: IncidentStatus }) {
  return <span className={`badge status status-${status.toLowerCase()}`}>{status}</span>
}

export default function App() {
  const [theme, setTheme] = useState<Theme>(() => loadTheme())
  const [state, setState] = useState<ConsoleState>(() => loadState())
  const [view, setView] = useState<ViewId>('incidents')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [toast, setToast] = useState<string | null>(null)
  const [filters, setFilters] = useState<IncidentFilters>({
    query: '',
    severity: 'all',
    status: 'all',
    service: 'all',
    scope: 'active',
  })
  const [draft, setDraft] = useState<NewIncidentInput>(EMPTY_INCIDENT)
  const [draftErrors, setDraftErrors] = useState<Record<string, string>>({})
  const [createSuccess, setCreateSuccess] = useState<string | null>(null)
  const [updateText, setUpdateText] = useState('')
  const [updateError, setUpdateError] = useState('')
  const [override, setOverride] = useState<OverrideInput>(emptyOverride)
  const [overrideErrors, setOverrideErrors] = useState<Record<string, string>>({})
  const [confirm, setConfirm] = useState<'escalate' | 'archive' | null>(null)

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    saveTheme(theme)
  }, [theme])

  useEffect(() => {
    saveState(state)
  }, [state])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 3200)
    return () => window.clearTimeout(timer)
  }, [toast])

  const selected = state.incidents.find((incident) => incident.id === selectedId) ?? null
  const visible = useMemo(() => filterIncidents(state.incidents, filters), [state.incidents, filters])
  const activeCount = state.incidents.filter((incident) => !incident.archived && incident.status !== 'Resolved').length
  const handoffs = useMemo(() => upcomingHandoffs(state.shifts, now).slice(0, 6), [state.shifts, now])

  function notify(message: string) {
    setToast(message)
  }

  function openIncident(id: string) {
    setSelectedId(id)
    setView('incidents')
    setUpdateText('')
    setUpdateError('')
    setConfirm(null)
  }

  function go(next: ViewId) {
    setView(next)
    setSelectedId(null)
    setConfirm(null)
  }

  function submitIncident(event: React.FormEvent) {
    event.preventDefault()
    const errors = validateIncident(draft)
    setDraftErrors(errors)
    setCreateSuccess(null)
    if (Object.keys(errors).length) return
    const result = createIncident(state, draft)
    setState(result.state)
    setDraft(EMPTY_INCIDENT)
    setCreateSuccess(`${result.incident.id} created and assigned to ${personById(result.incident.ownerId).name}.`)
    notify(`${result.incident.id} is now Triggered.`)
    openIncident(result.incident.id)
  }

  function submitUpdate(event: React.FormEvent) {
    event.preventDefault()
    if (!selected) return
    if (updateText.trim().length < 4) {
      setUpdateError('Write a short update before posting.')
      return
    }
    setState(postUpdate(state, selected.id, updateText))
    setUpdateText('')
    setUpdateError('')
    notify('Update posted to the timeline.')
  }

  function submitOverride(event: React.FormEvent) {
    event.preventDefault()
    const errors = validateOverride(override)
    setOverrideErrors(errors)
    if (Object.keys(errors).length) return
    setState(addOverride(state, override))
    setOverride(emptyOverride())
    notify(`Override saved for ${SERVICE_LABELS[override.service as ServiceId]}.`)
  }

  function applyStatus(status: IncidentStatus) {
    if (!selected) return
    setState(changeStatus(state, selected.id, status))
    notify(`${selected.id} marked ${status}.`)
  }

  function applyConfirm() {
    if (!selected || !confirm) return
    if (confirm === 'escalate') {
      setState(escalateIncident(state, selected.id))
      notify(`${selected.id} escalated to all-hands.`)
    } else {
      setState(archiveIncident(state, selected.id))
      notify(`${selected.id} closed and archived.`)
      setSelectedId(null)
    }
    setConfirm(null)
  }

  return (
    <div className="app">
      <a className="skip" href="#main">
        Skip to content
      </a>

      <header className="topbar">
        <div className="brand">
          <span className="mark" aria-hidden="true" />
          <div>
            <strong>Relay</strong>
            <span>Incident & on-call</span>
          </div>
        </div>
        <div className="topbar-meta">
          <span className="live-pill">
            <i />
            {activeCount} active
          </span>
          <button
            type="button"
            className="ghost"
            onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
            aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
          >
            {theme === 'light' ? 'Dark' : 'Light'}
          </button>
          <div className="who">
            <Avatar personId={CURRENT_USER_ID} />
            <span>
              {personById(CURRENT_USER_ID).name}
              <small>On duty desk</small>
            </span>
          </div>
        </div>
      </header>

      <div className="shell">
        <nav className="rail" aria-label="Primary">
          <button type="button" className={view === 'incidents' ? 'active' : ''} onClick={() => go('incidents')}>
            Incidents
          </button>
          <button type="button" className={view === 'oncall' ? 'active' : ''} onClick={() => go('oncall')}>
            On-call
          </button>
          <button type="button" className={view === 'create' ? 'active' : ''} onClick={() => go('create')}>
            New incident
          </button>
        </nav>

        <main id="main" className="main">
          {view === 'incidents' && !selected && (
            <IncidentList
              incidents={visible}
              filters={filters}
              now={now}
              onFilters={setFilters}
              onOpen={openIncident}
            />
          )}

          {view === 'incidents' && selected && (
            <IncidentDetail
              incident={selected}
              now={now}
              updateText={updateText}
              updateError={updateError}
              onBack={() => setSelectedId(null)}
              onUpdateText={setUpdateText}
              onSubmitUpdate={submitUpdate}
              onReassign={(ownerId) => {
                setState(reassignOwner(state, selected.id, ownerId))
                notify(`Owner updated for ${selected.id}.`)
              }}
              onStatus={applyStatus}
              onAskConfirm={setConfirm}
            />
          )}

          {view === 'oncall' && (
            <OnCallView
              state={state}
              now={now}
              handoffs={handoffs}
              override={override}
              errors={overrideErrors}
              onOverride={setOverride}
              onSubmit={submitOverride}
            />
          )}

          {view === 'create' && (
            <CreateIncident
              draft={draft}
              errors={draftErrors}
              success={createSuccess}
              onDraft={setDraft}
              onSubmit={submitIncident}
            />
          )}
        </main>
      </div>

      <nav className="dock" aria-label="Mobile">
        <button type="button" className={view === 'incidents' ? 'active' : ''} onClick={() => go('incidents')}>
          Incidents
        </button>
        <button type="button" className={view === 'oncall' ? 'active' : ''} onClick={() => go('oncall')}>
          On-call
        </button>
        <button type="button" className={view === 'create' ? 'active' : ''} onClick={() => go('create')}>
          New
        </button>
      </nav>

      {confirm && selected && (
        <div className="modal-backdrop" role="presentation" onClick={() => setConfirm(null)}>
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-title"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="confirm-title">
              {confirm === 'escalate' ? 'Escalate to all-hands?' : 'Close and archive this incident?'}
            </h2>
            <p>
              {confirm === 'escalate'
                ? `This pages all 12 engineers and opens a bridge for ${selected.id}. Use it when customer impact is spreading or the current owner needs the whole team.`
                : `${selected.id} will leave the active and recent queues. The timeline stays available under Archived.`}
            </p>
            <div className="modal-actions">
              <button type="button" className="ghost" onClick={() => setConfirm(null)}>
                Cancel
              </button>
              <button type="button" className={confirm === 'escalate' ? 'danger' : 'primary'} onClick={applyConfirm}>
                {confirm === 'escalate' ? 'Escalate now' : 'Close & archive'}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="toast" role="status" aria-live="polite">
        {toast}
      </div>
    </div>
  )
}

function IncidentList({
  incidents,
  filters,
  now,
  onFilters,
  onOpen,
}: {
  incidents: Incident[]
  filters: IncidentFilters
  now: number
  onFilters: (filters: IncidentFilters) => void
  onOpen: (id: string) => void
}) {
  const scopes: { id: ListScope; label: string }[] = [
    { id: 'active', label: 'Active' },
    { id: 'recent', label: 'Recent' },
    { id: 'archived', label: 'Archived' },
    { id: 'all', label: 'All' },
  ]

  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <p className="eyebrow">Operations</p>
          <h1>Incidents</h1>
        </div>
        <p className="lede">Track severity, ownership, and elapsed time across the three production services.</p>
      </div>

      <div className="toolbar">
        <label className="search">
          <span className="sr-only">Search incidents</span>
          <input
            value={filters.query}
            onChange={(event) => onFilters({ ...filters, query: event.target.value })}
            placeholder="Search ID, title, service, or owner"
          />
        </label>
        <div className="scope" role="tablist" aria-label="Incident scope">
          {scopes.map((scope) => (
            <button
              key={scope.id}
              type="button"
              role="tab"
              aria-selected={filters.scope === scope.id}
              className={filters.scope === scope.id ? 'active' : ''}
              onClick={() => onFilters({ ...filters, scope: scope.id })}
            >
              {scope.label}
            </button>
          ))}
        </div>
      </div>

      <div className="filters">
        <label>
          Severity
          <select
            value={filters.severity}
            onChange={(event) => onFilters({ ...filters, severity: event.target.value as IncidentFilters['severity'] })}
          >
            <option value="all">All severities</option>
            {SEVERITIES.map((severity) => (
              <option key={severity} value={severity}>
                {severity}
              </option>
            ))}
          </select>
        </label>
        <label>
          Status
          <select
            value={filters.status}
            onChange={(event) => onFilters({ ...filters, status: event.target.value as IncidentFilters['status'] })}
          >
            <option value="all">All statuses</option>
            {STATUSES.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
        </label>
        <label>
          Service
          <select
            value={filters.service}
            onChange={(event) => onFilters({ ...filters, service: event.target.value as IncidentFilters['service'] })}
          >
            <option value="all">All services</option>
            {SERVICES.map((service) => (
              <option key={service} value={service}>
                {service}
              </option>
            ))}
          </select>
        </label>
      </div>

      {incidents.length === 0 ? (
        <div className="empty">
          <h2>No incidents match</h2>
          <p>Clear search or filters, or open a new incident if something just broke.</p>
        </div>
      ) : (
        <ul className="incident-list">
          {incidents.map((incident) => {
            const owner = personById(incident.ownerId)
            const elapsedFrom = incident.status === 'Resolved' && incident.resolvedAt ? incident.createdAt : incident.createdAt
            return (
              <li key={incident.id}>
                <button type="button" className={`incident-card sev-rail-${incident.severity.slice(-1)}`} onClick={() => onOpen(incident.id)}>
                  <div className="card-top">
                    <span className="mono">{incident.id}</span>
                    <SeverityBadge severity={incident.severity} />
                    <StatusBadge status={incident.status} />
                    {incident.escalated && <span className="badge warn">All-hands</span>}
                    {incident.archived && <span className="badge mute">Archived</span>}
                  </div>
                  <h2>{incident.title}</h2>
                  <div className="card-meta">
                    <span>{incident.service}</span>
                    <span className="owner">
                      <Avatar personId={incident.ownerId} />
                      {owner.name}
                    </span>
                    <span className="elapsed" title={`Opened ${formatDateTime(incident.createdAt)}`}>
                      {incident.status === 'Resolved' ? 'Lasted' : 'Open'} {formatElapsed(elapsedFrom, now)}
                    </span>
                  </div>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

function IncidentDetail({
  incident,
  now,
  updateText,
  updateError,
  onBack,
  onUpdateText,
  onSubmitUpdate,
  onReassign,
  onStatus,
  onAskConfirm,
}: {
  incident: Incident
  now: number
  updateText: string
  updateError: string
  onBack: () => void
  onUpdateText: (value: string) => void
  onSubmitUpdate: (event: React.FormEvent) => void
  onReassign: (ownerId: string) => void
  onStatus: (status: IncidentStatus) => void
  onAskConfirm: (kind: 'escalate' | 'archive') => void
}) {
  const owner = personById(incident.ownerId)
  const locked = incident.archived

  return (
    <section className="panel detail">
      <button type="button" className="back" onClick={onBack}>
        ← All incidents
      </button>

      <div className="detail-head">
        <div>
          <p className="eyebrow">
            <span className="mono">{incident.id}</span> · {incident.service}
          </p>
          <h1>{incident.title}</h1>
        </div>
        <div className="detail-badges">
          <SeverityBadge severity={incident.severity} />
          <StatusBadge status={incident.status} />
          {incident.escalated && <span className="badge warn">All-hands</span>}
        </div>
      </div>

      <dl className="facts">
        <div>
          <dt>Owner</dt>
          <dd>
            <Avatar personId={incident.ownerId} />
            {owner.name}
          </dd>
        </div>
        <div>
          <dt>Opened</dt>
          <dd>{formatDateTime(incident.createdAt)}</dd>
        </div>
        <div>
          <dt>Elapsed</dt>
          <dd>{formatElapsed(incident.createdAt, incident.resolvedAt ? new Date(incident.resolvedAt).getTime() : now)}</dd>
        </div>
        <div>
          <dt>Updated</dt>
          <dd>{formatDateTime(incident.updatedAt)}</dd>
        </div>
      </dl>

      <p className="description">{incident.description}</p>

      <div className="action-grid">
        <label>
          Reassign owner
          <select
            value={incident.ownerId}
            disabled={locked}
            onChange={(event) => onReassign(event.target.value)}
          >
            {TEAM.map((person) => (
              <option key={person.id} value={person.id}>
                {person.name} · {person.role}
              </option>
            ))}
          </select>
        </label>
        <div className="status-actions">
          <button type="button" disabled={locked || !canChangeStatus(incident.status, 'Acknowledged')} onClick={() => onStatus('Acknowledged')}>
            Acknowledge
          </button>
          <button type="button" disabled={locked || !canChangeStatus(incident.status, 'Mitigated')} onClick={() => onStatus('Mitigated')}>
            Mitigate
          </button>
          <button type="button" disabled={locked || !canChangeStatus(incident.status, 'Resolved')} onClick={() => onStatus('Resolved')}>
            Resolve
          </button>
        </div>
      </div>

      <div className="high-impact">
        <div>
          <h2>High-impact actions</h2>
          <p>These change who is involved or whether the incident stays in the working queues.</p>
        </div>
        <div className="high-impact-actions">
          <button
            type="button"
            className="danger"
            disabled={locked || incident.escalated || incident.status === 'Resolved'}
            onClick={() => onAskConfirm('escalate')}
          >
            Escalate to All-Hands
          </button>
          <button
            type="button"
            className="primary"
            disabled={incident.archived || incident.status !== 'Resolved'}
            onClick={() => onAskConfirm('archive')}
          >
            Close & Archive Incident
          </button>
        </div>
      </div>

      <div className="timeline-block">
        <h2>Update timeline</h2>
        <ol className="timeline">
          {[...incident.timeline].reverse().map((event) => {
            const author = personById(event.authorId)
            return (
              <li key={event.id}>
                <Avatar personId={event.authorId} />
                <div>
                  <header>
                    <strong>{author.name}</strong>
                    <span className={`kind kind-${event.kind}`}>{event.kind}</span>
                    <time dateTime={event.at}>{formatDateTime(event.at)}</time>
                  </header>
                  <p>{event.message}</p>
                </div>
              </li>
            )
          })}
        </ol>

        <form className="update-form" onSubmit={onSubmitUpdate}>
          <label>
            Post an update
            <textarea
              value={updateText}
              disabled={locked}
              onChange={(event) => onUpdateText(event.target.value)}
              rows={3}
              placeholder="What changed, what you tried, and what happens next."
            />
          </label>
          {updateError && <p className="field-error">{updateError}</p>}
          <button type="submit" className="primary" disabled={locked}>
            Post update
          </button>
        </form>
      </div>
    </section>
  )
}

function OnCallView({
  state,
  now,
  handoffs,
  override,
  errors,
  onOverride,
  onSubmit,
}: {
  state: ConsoleState
  now: number
  handoffs: ReturnType<typeof upcomingHandoffs>
  override: OverrideInput
  errors: Record<string, string>
  onOverride: (value: OverrideInput) => void
  onSubmit: (event: React.FormEvent) => void
}) {
  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <p className="eyebrow">Coverage</p>
          <h1>On-call</h1>
        </div>
        <p className="lede">See who holds the pager for each service, when the next handoff lands, and add a temporary override.</p>
      </div>

      <div className="oncall-grid">
        {SERVICES.map((service) => {
          const shift = currentShift(state.shifts, service, now)
          const person = shift ? personById(shift.personId) : null
          return (
            <article key={service} className="oncall-card">
              <p className="eyebrow">{service}</p>
              <h2>{SERVICE_LABELS[service]}</h2>
              {person && shift ? (
                <>
                  <div className="oncall-person">
                    <Avatar personId={person.id} />
                    <div>
                      <strong>{person.name}</strong>
                      <span>{person.role}</span>
                    </div>
                  </div>
                  <p className="coverage">
                    Covering until {formatDateTime(shift.end)}
                    {shift.kind === 'override' ? ' · temporary override' : ''}
                  </p>
                  {shift.reason && <p className="reason">{shift.reason}</p>}
                </>
              ) : (
                <p>No coverage scheduled.</p>
              )}
            </article>
          )
        })}
      </div>

      <div className="split">
        <div>
          <h2>Upcoming handoffs</h2>
          <ul className="handoff-list">
            {handoffs.map((shift) => {
              const person = personById(shift.personId)
              return (
                <li key={shift.id}>
                  <div>
                    <strong>{shift.service}</strong>
                    <span>
                      {formatDay(shift.start)} · {formatDateTime(shift.start)}
                    </span>
                  </div>
                  <span className="owner">
                    <Avatar personId={person.id} />
                    {person.name}
                  </span>
                </li>
              )
            })}
          </ul>
        </div>

        <form className="stack-form" onSubmit={onSubmit} noValidate>
          <h2>Temporary override</h2>
          <p>Use this when someone needs coverage outside the weekly rotation.</p>
          <label>
            Service
            <select
              value={override.service}
              onChange={(event) => onOverride({ ...override, service: event.target.value as OverrideInput['service'] })}
            >
              <option value="">Select service</option>
              {SERVICES.map((service) => (
                <option key={service} value={service}>
                  {service}
                </option>
              ))}
            </select>
            {errors.service && <span className="field-error">{errors.service}</span>}
          </label>
          <label>
            Covering engineer
            <select
              value={override.personId}
              onChange={(event) => onOverride({ ...override, personId: event.target.value })}
            >
              <option value="">Select person</option>
              {TEAM.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name}
                </option>
              ))}
            </select>
            {errors.personId && <span className="field-error">{errors.personId}</span>}
          </label>
          <div className="pair">
            <label>
              Starts
              <input
                type="datetime-local"
                value={override.start}
                onChange={(event) => onOverride({ ...override, start: event.target.value })}
              />
              {errors.start && <span className="field-error">{errors.start}</span>}
            </label>
            <label>
              Ends
              <input
                type="datetime-local"
                value={override.end}
                onChange={(event) => onOverride({ ...override, end: event.target.value })}
              />
              {errors.end && <span className="field-error">{errors.end}</span>}
            </label>
          </div>
          <label>
            Reason
            <input
              value={override.reason}
              onChange={(event) => onOverride({ ...override, reason: event.target.value })}
              placeholder="Doctor appointment, incident follow-up…"
            />
            {errors.reason && <span className="field-error">{errors.reason}</span>}
          </label>
          <button type="submit" className="primary">
            Save override
          </button>
        </form>
      </div>
    </section>
  )
}

function CreateIncident({
  draft,
  errors,
  success,
  onDraft,
  onSubmit,
}: {
  draft: NewIncidentInput
  errors: Record<string, string>
  success: string | null
  onDraft: (value: NewIncidentInput) => void
  onSubmit: (event: React.FormEvent) => void
}) {
  return (
    <section className="panel narrow">
      <div className="panel-head">
        <div>
          <p className="eyebrow">Declare</p>
          <h1>New incident</h1>
        </div>
        <p className="lede">Open a manual incident when monitoring has not already paged. Required fields are checked before anything is created.</p>
      </div>

      {success && (
        <div className="banner success" role="status">
          {success}
        </div>
      )}

      <form className="stack-form" onSubmit={onSubmit} noValidate>
        <label>
          Title
          <input
            value={draft.title}
            onChange={(event) => onDraft({ ...draft, title: event.target.value })}
            placeholder="What is broken, in one line"
          />
          {errors.title && <span className="field-error">{errors.title}</span>}
        </label>
        <label>
          Impact description
          <textarea
            value={draft.description}
            onChange={(event) => onDraft({ ...draft, description: event.target.value })}
            rows={4}
            placeholder="Who is affected, what they cannot do, and any known start time."
          />
          {errors.description && <span className="field-error">{errors.description}</span>}
        </label>
        <div className="pair">
          <label>
            Severity
            <select
              value={draft.severity}
              onChange={(event) => onDraft({ ...draft, severity: event.target.value as NewIncidentInput['severity'] })}
            >
              <option value="">Select severity</option>
              {SEVERITIES.map((severity) => (
                <option key={severity} value={severity}>
                  {severity}
                </option>
              ))}
            </select>
            {errors.severity && <span className="field-error">{errors.severity}</span>}
          </label>
          <label>
            Service
            <select
              value={draft.service}
              onChange={(event) => onDraft({ ...draft, service: event.target.value as NewIncidentInput['service'] })}
            >
              <option value="">Select service</option>
              {SERVICES.map((service) => (
                <option key={service} value={service}>
                  {service}
                </option>
              ))}
            </select>
            {errors.service && <span className="field-error">{errors.service}</span>}
          </label>
        </div>
        <label>
          Owner
          <select value={draft.ownerId} onChange={(event) => onDraft({ ...draft, ownerId: event.target.value })}>
            {TEAM.map((person) => (
              <option key={person.id} value={person.id}>
                {person.name} · {person.role}
              </option>
            ))}
          </select>
          {errors.ownerId && <span className="field-error">{errors.ownerId}</span>}
        </label>
        <button type="submit" className="primary">
          Create incident
        </button>
      </form>
    </section>
  )
}
