import { useState } from 'react'
import { PEOPLE } from '../people'
import { hrefFor } from '../routing'
import { useRelay } from '../store'
import { SERVICES, SEVERITIES, type ServiceId, type Severity } from '../types'

export function NewIncidentPage({ onToast }: { onToast: (title: string, detail: string) => void }) {
  const { createIncident } = useRelay()
  const [title, setTitle] = useState('')
  const [summary, setSummary] = useState('')
  const [service, setService] = useState<ServiceId | ''>('')
  const [severity, setSeverity] = useState<Severity | ''>('')
  const [ownerId, setOwnerId] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [submitted, setSubmitted] = useState(false)

  return (
    <main id="main" className="page" tabIndex={-1}>
      <div className="page-header">
        <div>
          <div className="page-kicker">Declare</div>
          <h1 className="page-title">New incident</h1>
          <p className="page-copy">Open a manual incident when monitoring has not already paged the on-call engineer.</p>
        </div>
      </div>

      <section className="panel section" style={{ maxWidth: 720 }}>
        <form
          className="form-grid"
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            setSubmitted(true)
            const nextErrors: Record<string, string> = {}
            if (title.trim().length < 8) nextErrors.title = 'Title must be at least 8 characters.'
            if (title.trim().length > 80) nextErrors.title = 'Title must be 80 characters or fewer.'
            if (summary.trim().length < 20) nextErrors.summary = 'Describe the impact in at least 20 characters.'
            if (!service) nextErrors.service = 'Select the affected service.'
            if (!severity) nextErrors.severity = 'Select a severity.'
            if (!ownerId) nextErrors.ownerId = 'Assign an owner.'
            setErrors(nextErrors)
            if (Object.keys(nextErrors).length > 0 || !service || !severity) return
            const incident = createIncident({
              title,
              summary,
              service,
              severity,
              ownerId,
            })
            onToast('Incident created', `${incident.id} is now Triggered.`)
            window.location.hash = hrefFor({ name: 'incident', id: incident.id })
          }}
        >
          <div className={`field ${errors.title ? 'invalid' : ''}`}>
            <label htmlFor="incident-title">Title</label>
            <input
              id="incident-title"
              className="text-field"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Checkout timeouts on card capture"
            />
            {errors.title ? <div className="field-error">{errors.title}</div> : <div className="field-hint">A short statement of the customer impact.</div>}
          </div>

          <div className={`field ${errors.summary ? 'invalid' : ''}`}>
            <label htmlFor="incident-summary">Summary</label>
            <textarea
              id="incident-summary"
              className="textarea-field"
              value={summary}
              onChange={(event) => setSummary(event.target.value)}
              placeholder="What is broken, who is affected, and what you already know."
            />
            {errors.summary ? <div className="field-error">{errors.summary}</div> : null}
          </div>

          <div className="form-row">
            <div className={`field ${errors.service ? 'invalid' : ''}`}>
              <label htmlFor="incident-service">Service</label>
              <select
                id="incident-service"
                className="select-field"
                value={service}
                onChange={(event) => setService(event.target.value as ServiceId | '')}
              >
                <option value="">Select a service</option>
                {SERVICES.map((entry) => (
                  <option key={entry} value={entry}>
                    {entry}
                  </option>
                ))}
              </select>
              {errors.service ? <div className="field-error">{errors.service}</div> : null}
            </div>
            <div className={`field ${errors.severity ? 'invalid' : ''}`}>
              <label htmlFor="incident-severity">Severity</label>
              <select
                id="incident-severity"
                className="select-field"
                value={severity}
                onChange={(event) => setSeverity(event.target.value as Severity | '')}
              >
                <option value="">Select severity</option>
                {SEVERITIES.map((entry) => (
                  <option key={entry} value={entry}>
                    {entry}
                  </option>
                ))}
              </select>
              {errors.severity ? <div className="field-error">{errors.severity}</div> : null}
            </div>
          </div>

          <div className={`field ${errors.ownerId ? 'invalid' : ''}`}>
            <label htmlFor="incident-owner">Owner</label>
            <select id="incident-owner" className="select-field" value={ownerId} onChange={(event) => setOwnerId(event.target.value)}>
              <option value="">Select an owner</option>
              {PEOPLE.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name} · {person.role}
                </option>
              ))}
            </select>
            {errors.ownerId ? <div className="field-error">{errors.ownerId}</div> : null}
          </div>

          {submitted && Object.keys(errors).length > 0 ? (
            <div className="banner banner-red" role="alert">
              Fix the highlighted fields before creating the incident.
            </div>
          ) : null}

          <div className="action-row">
            <button type="submit" className="btn btn-primary">
              Create Incident
            </button>
            <a className="btn btn-secondary" href={hrefFor({ name: 'incidents' })}>
              Cancel
            </a>
          </div>
        </form>
      </section>
    </main>
  )
}
