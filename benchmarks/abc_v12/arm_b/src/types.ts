export const SERVICES = ['payments-api', 'search-indexer', 'auth-gateway'] as const
export type ServiceId = (typeof SERVICES)[number]

export const SEVERITIES = ['SEV-1', 'SEV-2', 'SEV-3', 'SEV-4'] as const
export type Severity = (typeof SEVERITIES)[number]

export const STATUSES = ['Triggered', 'Acknowledged', 'Mitigated', 'Resolved'] as const
export type IncidentStatus = (typeof STATUSES)[number]

export type Theme = 'light' | 'dark'

export interface Person {
  id: string
  name: string
  role: string
  initials: string
}

export interface TimelineEvent {
  id: string
  at: string
  actorId: string
  kind: 'created' | 'update' | 'status' | 'owner' | 'escalate' | 'archive'
  message: string
}

export interface Incident {
  id: string
  title: string
  summary: string
  severity: Severity
  service: ServiceId
  status: IncidentStatus
  ownerId: string
  createdAt: string
  updatedAt: string
  resolvedAt: string | null
  archived: boolean
  escalated: boolean
  timeline: TimelineEvent[]
}

export interface OnCallShift {
  id: string
  service: ServiceId
  primaryId: string
  secondaryId: string
  startsAt: string
  endsAt: string
}

export interface OnCallOverride {
  id: string
  service: ServiceId
  personId: string
  startsAt: string
  endsAt: string
  reason: string
  createdAt: string
}

export interface RelayState {
  incidents: Incident[]
  shifts: OnCallShift[]
  overrides: OnCallOverride[]
}

export type Route =
  | { name: 'incidents' }
  | { name: 'incident'; id: string }
  | { name: 'new' }
  | { name: 'oncall' }
