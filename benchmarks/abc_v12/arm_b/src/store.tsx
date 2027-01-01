import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { uid } from './format'
import { CURRENT_USER_ID, personById } from './people'
import { createSeedState } from './seed'
import type {
  Incident,
  IncidentStatus,
  OnCallOverride,
  RelayState,
  ServiceId,
  Severity,
  Theme,
  TimelineEvent,
} from './types'

const STORAGE_KEY = 'relay.state.v1'
const THEME_KEY = 'relay.theme'

interface CreateIncidentInput {
  title: string
  summary: string
  service: ServiceId
  severity: Severity
  ownerId: string
}

interface RelayContextValue {
  state: RelayState
  theme: Theme
  now: number
  setTheme: (theme: Theme) => void
  toggleTheme: () => void
  createIncident: (input: CreateIncidentInput) => Incident
  postUpdate: (incidentId: string, message: string) => void
  reassignOwner: (incidentId: string, ownerId: string) => void
  setStatus: (incidentId: string, status: IncidentStatus) => void
  escalate: (incidentId: string) => void
  archive: (incidentId: string) => void
  addOverride: (input: Omit<OnCallOverride, 'id' | 'createdAt'>) => void
}

const RelayContext = createContext<RelayContextValue | null>(null)

function readStoredState(): RelayState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return createSeedState()
    const parsed = JSON.parse(raw) as RelayState
    if (!Array.isArray(parsed.incidents) || !Array.isArray(parsed.shifts)) {
      return createSeedState()
    }
    return {
      incidents: parsed.incidents,
      shifts: parsed.shifts,
      overrides: Array.isArray(parsed.overrides) ? parsed.overrides : [],
    }
  } catch {
    return createSeedState()
  }
}

function readStoredTheme(): Theme {
  try {
    const stored = localStorage.getItem(THEME_KEY)
    if (stored === 'light' || stored === 'dark') return stored
  } catch {
    /* ignore */
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme
  document.documentElement.style.colorScheme = theme
}

function nextIncidentId(incidents: Incident[]): string {
  const max = incidents.reduce((highest, incident) => {
    const numeric = Number(incident.id.replace('INC-', ''))
    return Number.isFinite(numeric) ? Math.max(highest, numeric) : highest
  }, 1800)
  return `INC-${max + 1}`
}

function appendEvent(incident: Incident, event: TimelineEvent): Incident {
  return {
    ...incident,
    updatedAt: event.at,
    timeline: [...incident.timeline, event],
  }
}

export function RelayProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<RelayState>(() => readStoredState())
  const [theme, setThemeState] = useState<Theme>(() => readStoredTheme())
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  }, [state])

  useEffect(() => {
    applyTheme(theme)
    localStorage.setItem(THEME_KEY, theme)
  }, [theme])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  const setTheme = useCallback((next: Theme) => {
    setThemeState(next)
  }, [])

  const toggleTheme = useCallback(() => {
    setThemeState((current) => (current === 'light' ? 'dark' : 'light'))
  }, [])

  const updateIncident = useCallback((incidentId: string, updater: (incident: Incident) => Incident) => {
    setState((current) => ({
      ...current,
      incidents: current.incidents.map((incident) =>
        incident.id === incidentId ? updater(incident) : incident,
      ),
    }))
  }, [])

  const createIncident = useCallback((input: CreateIncidentInput) => {
    const createdAt = new Date().toISOString()
    let created: Incident | null = null
    setState((current) => {
      created = {
        id: nextIncidentId(current.incidents),
        title: input.title.trim(),
        summary: input.summary.trim(),
        service: input.service,
        severity: input.severity,
        ownerId: input.ownerId,
        status: 'Triggered',
        createdAt,
        updatedAt: createdAt,
        resolvedAt: null,
        archived: false,
        escalated: false,
        timeline: [
          {
            id: uid('tl'),
            at: createdAt,
            actorId: CURRENT_USER_ID,
            kind: 'created',
            message: `Opened ${input.severity} for ${input.service}. ${input.summary.trim()}`,
          },
        ],
      }
      return { ...current, incidents: [created, ...current.incidents] }
    })
    if (!created) {
      throw new Error('Failed to create incident')
    }
    return created
  }, [])

  const postUpdate = useCallback(
    (incidentId: string, message: string) => {
      const at = new Date().toISOString()
      updateIncident(incidentId, (incident) =>
        appendEvent(incident, {
          id: uid('tl'),
          at,
          actorId: CURRENT_USER_ID,
          kind: 'update',
          message: message.trim(),
        }),
      )
    },
    [updateIncident],
  )

  const reassignOwner = useCallback(
    (incidentId: string, ownerId: string) => {
      const at = new Date().toISOString()
      updateIncident(incidentId, (incident) =>
        appendEvent(
          { ...incident, ownerId },
          {
            id: uid('tl'),
            at,
            actorId: CURRENT_USER_ID,
            kind: 'owner',
            message: `Reassigned owner to ${personById(ownerId).name}.`,
          },
        ),
      )
    },
    [updateIncident],
  )

  const setStatus = useCallback(
    (incidentId: string, status: IncidentStatus) => {
      const at = new Date().toISOString()
      updateIncident(incidentId, (incident) =>
        appendEvent(
          {
            ...incident,
            status,
            resolvedAt: status === 'Resolved' ? at : incident.resolvedAt,
          },
          {
            id: uid('tl'),
            at,
            actorId: CURRENT_USER_ID,
            kind: 'status',
            message: `Status changed to ${status}.`,
          },
        ),
      )
    },
    [updateIncident],
  )

  const escalate = useCallback(
    (incidentId: string) => {
      const at = new Date().toISOString()
      updateIncident(incidentId, (incident) =>
        appendEvent(
          { ...incident, escalated: true },
          {
            id: uid('tl'),
            at,
            actorId: CURRENT_USER_ID,
            kind: 'escalate',
            message: 'Escalated to all-hands. All service owners have been paged.',
          },
        ),
      )
    },
    [updateIncident],
  )

  const archive = useCallback(
    (incidentId: string) => {
      const at = new Date().toISOString()
      updateIncident(incidentId, (incident) =>
        appendEvent(
          {
            ...incident,
            archived: true,
            status: 'Resolved',
            resolvedAt: incident.resolvedAt ?? at,
          },
          {
            id: uid('tl'),
            at,
            actorId: CURRENT_USER_ID,
            kind: 'archive',
            message: 'Closed and archived the incident.',
          },
        ),
      )
    },
    [updateIncident],
  )

  const addOverride = useCallback((input: Omit<OnCallOverride, 'id' | 'createdAt'>) => {
    const override: OnCallOverride = {
      ...input,
      id: uid('ovr'),
      createdAt: new Date().toISOString(),
    }
    setState((current) => ({
      ...current,
      overrides: [override, ...current.overrides],
    }))
  }, [])

  const value = useMemo<RelayContextValue>(
    () => ({
      state,
      theme,
      now,
      setTheme,
      toggleTheme,
      createIncident,
      postUpdate,
      reassignOwner,
      setStatus,
      escalate,
      archive,
      addOverride,
    }),
    [
      state,
      theme,
      now,
      setTheme,
      toggleTheme,
      createIncident,
      postUpdate,
      reassignOwner,
      setStatus,
      escalate,
      archive,
      addOverride,
    ],
  )

  return <RelayContext.Provider value={value}>{children}</RelayContext.Provider>
}

export function useRelay(): RelayContextValue {
  const value = useContext(RelayContext)
  if (!value) {
    throw new Error('useRelay must be used within RelayProvider')
  }
  return value
}
