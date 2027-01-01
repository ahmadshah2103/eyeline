import { useMemo, useState } from 'react'
import { OwnerChip } from '../components/ui'
import { formatDateTime, formatDay } from '../format'
import { PEOPLE, personById } from '../people'
import { useRelay } from '../store'
import { SERVICES, type ServiceId } from '../types'

export function OnCallPage({ onToast }: { onToast: (title: string, detail: string) => void }) {
  const { state, now, addOverride } = useRelay()
  const [service, setService] = useState<ServiceId>('payments-api')
  const [personId, setPersonId] = useState('sofia')
  const [startsAt, setStartsAt] = useState(toLocalInput(now))
  const [endsAt, setEndsAt] = useState(toLocalInput(now + 4 * 3600_000))
  const [reason, setReason] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})

  const currentByService = useMemo(() => {
    return SERVICES.map((serviceId) => {
      const shift = state.shifts.find(
        (entry) =>
          entry.service === serviceId &&
          new Date(entry.startsAt).getTime() <= now &&
          new Date(entry.endsAt).getTime() > now,
      )
      const override = state.overrides.find(
        (entry) =>
          entry.service === serviceId &&
          new Date(entry.startsAt).getTime() <= now &&
          new Date(entry.endsAt).getTime() > now,
      )
      return { serviceId, shift, override }
    })
  }, [now, state.overrides, state.shifts])

  const upcoming = useMemo(() => {
    return [...state.shifts]
      .filter((shift) => new Date(shift.startsAt).getTime() > now)
      .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime())
  }, [now, state.shifts])

  return (
    <main id="main" className="page" tabIndex={-1}>
      <div className="page-header">
        <div>
          <div className="page-kicker">Coverage</div>
          <h1 className="page-title">On-call</h1>
          <p className="page-copy">Current primaries, upcoming handoffs, and temporary overrides for the three production services.</p>
        </div>
      </div>

      <section className="service-grid">
        {currentByService.map(({ serviceId, shift, override }) => (
          <article className="panel service-card" key={serviceId}>
            <div className="service-name">{serviceId}</div>
            <div className="service-primary">{override ? personById(override.personId).name : shift ? personById(shift.primaryId).name : 'Unassigned'}</div>
            <p className="page-copy">
              {override
                ? `Override active until ${formatDateTime(override.endsAt)}`
                : shift
                  ? `Primary until ${formatDateTime(shift.endsAt)}`
                  : 'No active shift'}
            </p>
            <div className="meta-list" style={{ marginTop: 16 }}>
              <div className="meta-item">
                <span className="meta-label">Secondary</span>
                {shift ? <OwnerChip ownerId={shift.secondaryId} /> : <span>—</span>}
              </div>
            </div>
          </article>
        ))}
      </section>

      <section className="panel" style={{ marginBottom: 24 }}>
        <div className="section">
          <h2 className="section-title">Upcoming handoffs</h2>
        </div>
        <div className="table-wrap">
          <table className="incident-table handoff-table">
            <thead>
              <tr>
                <th>When</th>
                <th>Service</th>
                <th>Incoming primary</th>
                <th>Secondary</th>
              </tr>
            </thead>
            <tbody>
              {upcoming.map((shift) => (
                <tr key={shift.id}>
                  <td>
                    <div>{formatDay(shift.startsAt)}</div>
                    <div className="incident-sub mono tabular">{formatDateTime(shift.startsAt)}</div>
                  </td>
                  <td className="mono">{shift.service}</td>
                  <td>
                    <OwnerChip ownerId={shift.primaryId} />
                  </td>
                  <td>
                    <OwnerChip ownerId={shift.secondaryId} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="detail-grid">
        <section className="panel section">
          <h2 className="section-title">Add temporary override</h2>
          <form
            className="form-grid"
            onSubmit={(event) => {
              event.preventDefault()
              const nextErrors: Record<string, string> = {}
              const start = new Date(startsAt).getTime()
              const end = new Date(endsAt).getTime()
              if (!personId) nextErrors.personId = 'Choose who will take the override.'
              if (!Number.isFinite(start)) nextErrors.startsAt = 'Enter a valid start time.'
              if (!Number.isFinite(end)) nextErrors.endsAt = 'Enter a valid end time.'
              if (Number.isFinite(start) && Number.isFinite(end) && end <= start) {
                nextErrors.endsAt = 'End time must be after the start time.'
              }
              if (reason.trim().length < 8) nextErrors.reason = 'Give a short reason of at least 8 characters.'
              setErrors(nextErrors)
              if (Object.keys(nextErrors).length > 0) return
              addOverride({
                service,
                personId,
                startsAt: new Date(startsAt).toISOString(),
                endsAt: new Date(endsAt).toISOString(),
                reason: reason.trim(),
              })
              setReason('')
              onToast('Override added', `${personById(personId).name} is covering ${service}.`)
            }}
          >
            <div className="form-row">
              <div className="field">
                <label htmlFor="override-service">Service</label>
                <select id="override-service" className="select-field" value={service} onChange={(event) => setService(event.target.value as ServiceId)}>
                  {SERVICES.map((entry) => (
                    <option key={entry} value={entry}>
                      {entry}
                    </option>
                  ))}
                </select>
              </div>
              <div className={`field ${errors.personId ? 'invalid' : ''}`}>
                <label htmlFor="override-person">Covering engineer</label>
                <select id="override-person" className="select-field" value={personId} onChange={(event) => setPersonId(event.target.value)}>
                  {PEOPLE.map((person) => (
                    <option key={person.id} value={person.id}>
                      {person.name}
                    </option>
                  ))}
                </select>
                {errors.personId ? <div className="field-error">{errors.personId}</div> : null}
              </div>
            </div>
            <div className="form-row">
              <div className={`field ${errors.startsAt ? 'invalid' : ''}`}>
                <label htmlFor="override-start">Starts</label>
                <input id="override-start" className="text-field" type="datetime-local" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} />
                {errors.startsAt ? <div className="field-error">{errors.startsAt}</div> : null}
              </div>
              <div className={`field ${errors.endsAt ? 'invalid' : ''}`}>
                <label htmlFor="override-end">Ends</label>
                <input id="override-end" className="text-field" type="datetime-local" value={endsAt} onChange={(event) => setEndsAt(event.target.value)} />
                {errors.endsAt ? <div className="field-error">{errors.endsAt}</div> : null}
              </div>
            </div>
            <div className={`field ${errors.reason ? 'invalid' : ''}`}>
              <label htmlFor="override-reason">Reason</label>
              <textarea
                id="override-reason"
                className="textarea-field"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder="Why this override is needed"
              />
              {errors.reason ? <div className="field-error">{errors.reason}</div> : <div className="field-hint">Overrides replace the primary for the selected window.</div>}
            </div>
            <button type="submit" className="btn btn-primary">
              Add Override
            </button>
          </form>
        </section>

        <aside className="panel section">
          <h2 className="section-title">Active and scheduled overrides</h2>
          {state.overrides.length === 0 ? (
            <p className="page-copy">No overrides yet.</p>
          ) : (
            <div className="override-list">
              {state.overrides.map((override) => (
                <div className="override-item" key={override.id}>
                  <div className="incident-title">{personById(override.personId).name}</div>
                  <div className="incident-sub mono">{override.service}</div>
                  <p className="page-copy">{override.reason}</p>
                  <div className="incident-sub mono tabular">
                    {formatDateTime(override.startsAt)} – {formatDateTime(override.endsAt)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </aside>
      </div>
    </main>
  )
}

function toLocalInput(timestamp: number): string {
  const date = new Date(timestamp)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}
