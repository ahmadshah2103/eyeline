import { CURRENT_USER_ID, createSeedState, personById } from './seed'
import { uid } from './time'
import type {
  ConsoleState,
  Incident,
  IncidentFilters,
  IncidentStatus,
  NewIncidentInput,
  OnCallShift,
  OverrideInput,
  ServiceId,
  Theme,
} from './types'

const STATE_KEY = 'relay.console.v1'
const THEME_KEY = 'relay.theme'

function readJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}

export function loadState(): ConsoleState {
  const stored = readJson<ConsoleState>(STATE_KEY)
  if (stored?.incidents?.length && stored.shifts?.length) return stored
  const seed = createSeedState()
  saveState(seed)
  return seed
}

export function saveState(state: ConsoleState): void {
  localStorage.setItem(STATE_KEY, JSON.stringify(state))
}

export function loadTheme(): Theme {
  const stored = localStorage.getItem(THEME_KEY)
  if (stored === 'light' || stored === 'dark') return stored
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function saveTheme(theme: Theme): void {
  localStorage.setItem(THEME_KEY, theme)
}

function stamp(): string {
  return new Date().toISOString()
}

function replaceIncident(state: ConsoleState, next: Incident): ConsoleState {
  return {
    ...state,
    incidents: state.incidents.map((incident) => (incident.id === next.id ? next : incident)),
  }
}

export function createIncident(state: ConsoleState, input: NewIncidentInput): { state: ConsoleState; incident: Incident } {
  const now = stamp()
  const incident: Incident = {
    id: `INC-${state.nextIncidentNumber}`,
    title: input.title.trim(),
    description: input.description.trim(),
    severity: input.severity as Incident['severity'],
    service: input.service as ServiceId,
    status: 'Triggered',
    ownerId: input.ownerId,
    createdAt: now,
    updatedAt: now,
    archived: false,
    escalated: false,
    timeline: [
      {
        id: uid('evt'),
        at: now,
        authorId: CURRENT_USER_ID,
        kind: 'created',
        message: `Incident opened for ${input.service}. ${input.description.trim()}`,
      },
    ],
  }

  return {
    incident,
    state: {
      ...state,
      nextIncidentNumber: state.nextIncidentNumber + 1,
      incidents: [incident, ...state.incidents],
    },
  }
}

export function postUpdate(state: ConsoleState, incidentId: string, message: string): ConsoleState {
  const incident = state.incidents.find((item) => item.id === incidentId)
  if (!incident) return state
  const now = stamp()
  return replaceIncident(state, {
    ...incident,
    updatedAt: now,
    timeline: [
      ...incident.timeline,
      { id: uid('evt'), at: now, authorId: CURRENT_USER_ID, kind: 'update', message: message.trim() },
    ],
  })
}

export function reassignOwner(state: ConsoleState, incidentId: string, ownerId: string): ConsoleState {
  const incident = state.incidents.find((item) => item.id === incidentId)
  if (!incident || incident.ownerId === ownerId) return state
  const now = stamp()
  const from = personById(incident.ownerId).name
  const to = personById(ownerId).name
  return replaceIncident(state, {
    ...incident,
    ownerId,
    updatedAt: now,
    timeline: [
      ...incident.timeline,
      {
        id: uid('evt'),
        at: now,
        authorId: CURRENT_USER_ID,
        kind: 'owner',
        message: `Owner reassigned from ${from} to ${to}.`,
      },
    ],
  })
}

const STATUS_FLOW: Record<IncidentStatus, IncidentStatus[]> = {
  Triggered: ['Acknowledged', 'Mitigated', 'Resolved'],
  Acknowledged: ['Mitigated', 'Resolved'],
  Mitigated: ['Resolved'],
  Resolved: [],
}

export function canChangeStatus(current: IncidentStatus, next: IncidentStatus): boolean {
  return STATUS_FLOW[current].includes(next)
}

export function changeStatus(state: ConsoleState, incidentId: string, status: IncidentStatus): ConsoleState {
  const incident = state.incidents.find((item) => item.id === incidentId)
  if (!incident || !canChangeStatus(incident.status, status)) return state
  const now = stamp()
  const labels: Record<IncidentStatus, string> = {
    Triggered: 'Triggered',
    Acknowledged: 'Acknowledged',
    Mitigated: 'Mitigated',
    Resolved: 'Resolved',
  }
  return replaceIncident(state, {
    ...incident,
    status,
    updatedAt: now,
    resolvedAt: status === 'Resolved' ? now : incident.resolvedAt,
    timeline: [
      ...incident.timeline,
      {
        id: uid('evt'),
        at: now,
        authorId: CURRENT_USER_ID,
        kind: 'status',
        message: `Status changed to ${labels[status]}.`,
      },
    ],
  })
}

export function escalateIncident(state: ConsoleState, incidentId: string): ConsoleState {
  const incident = state.incidents.find((item) => item.id === incidentId)
  if (!incident || incident.escalated || incident.archived) return state
  const now = stamp()
  return replaceIncident(state, {
    ...incident,
    escalated: true,
    updatedAt: now,
    timeline: [
      ...incident.timeline,
      {
        id: uid('evt'),
        at: now,
        authorId: CURRENT_USER_ID,
        kind: 'escalate',
        message: 'Escalated to all-hands. All 12 engineers paged; incident bridge opened.',
      },
    ],
  })
}

export function archiveIncident(state: ConsoleState, incidentId: string): ConsoleState {
  const incident = state.incidents.find((item) => item.id === incidentId)
  if (!incident || incident.status !== 'Resolved' || incident.archived) return state
  const now = stamp()
  return replaceIncident(state, {
    ...incident,
    archived: true,
    updatedAt: now,
    timeline: [
      ...incident.timeline,
      {
        id: uid('evt'),
        at: now,
        authorId: CURRENT_USER_ID,
        kind: 'archive',
        message: 'Incident closed and archived.',
      },
    ],
  })
}

export function addOverride(state: ConsoleState, input: OverrideInput): ConsoleState {
  const shift: OnCallShift = {
    id: uid('ovr'),
    service: input.service as ServiceId,
    personId: input.personId,
    start: new Date(input.start).toISOString(),
    end: new Date(input.end).toISOString(),
    kind: 'override',
    reason: input.reason.trim(),
  }
  return { ...state, shifts: [...state.shifts, shift] }
}

export function currentShift(shifts: OnCallShift[], service: ServiceId, now = Date.now()): OnCallShift | undefined {
  const active = shifts.filter((shift) => {
    if (shift.service !== service) return false
    const start = new Date(shift.start).getTime()
    const end = new Date(shift.end).getTime()
    return start <= now && now < end
  })
  return active.find((shift) => shift.kind === 'override') ?? active.find((shift) => shift.kind === 'rotation')
}

export function upcomingHandoffs(shifts: OnCallShift[], now = Date.now()): OnCallShift[] {
  return shifts
    .filter((shift) => shift.kind === 'rotation' && new Date(shift.start).getTime() > now)
    .sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime())
}

export function filterIncidents(incidents: Incident[], filters: IncidentFilters): Incident[] {
  const query = filters.query.trim().toLowerCase()
  return incidents
    .filter((incident) => {
      if (filters.scope === 'active' && (incident.archived || incident.status === 'Resolved')) return false
      if (filters.scope === 'recent' && (incident.archived || incident.status !== 'Resolved')) return false
      if (filters.scope === 'archived' && !incident.archived) return false
      if (filters.severity !== 'all' && incident.severity !== filters.severity) return false
      if (filters.status !== 'all' && incident.status !== filters.status) return false
      if (filters.service !== 'all' && incident.service !== filters.service) return false
      if (!query) return true
      const owner = personById(incident.ownerId).name.toLowerCase()
      return (
        incident.id.toLowerCase().includes(query) ||
        incident.title.toLowerCase().includes(query) ||
        incident.service.toLowerCase().includes(query) ||
        incident.description.toLowerCase().includes(query) ||
        owner.includes(query)
      )
    })
    .sort((a, b) => {
      const severityRank = { 'SEV-1': 0, 'SEV-2': 1, 'SEV-3': 2, 'SEV-4': 3 }
      if (filters.scope === 'active' && severityRank[a.severity] !== severityRank[b.severity]) {
        return severityRank[a.severity] - severityRank[b.severity]
      }
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    })
}

export function validateIncident(input: NewIncidentInput): Record<string, string> {
  const errors: Record<string, string> = {}
  if (input.title.trim().length < 8) errors.title = 'Title must be at least 8 characters.'
  if (input.description.trim().length < 20) errors.description = 'Describe the impact in at least 20 characters.'
  if (!input.severity) errors.severity = 'Choose a severity.'
  if (!input.service) errors.service = 'Choose the affected service.'
  if (!input.ownerId) errors.ownerId = 'Assign an owner.'
  return errors
}

export function validateOverride(input: OverrideInput): Record<string, string> {
  const errors: Record<string, string> = {}
  if (!input.service) errors.service = 'Choose a service.'
  if (!input.personId) errors.personId = 'Choose who will cover.'
  if (!input.start) errors.start = 'Set a start time.'
  if (!input.end) errors.end = 'Set an end time.'
  if (input.start && input.end && new Date(input.end) <= new Date(input.start)) {
    errors.end = 'End time must be after the start time.'
  }
  if (input.reason.trim().length < 8) errors.reason = 'Give a short reason for the override.'
  return errors
}
