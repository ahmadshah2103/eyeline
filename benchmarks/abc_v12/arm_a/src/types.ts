export type Severity = 'SEV-1' | 'SEV-2' | 'SEV-3' | 'SEV-4'
export type IncidentStatus = 'Triggered' | 'Acknowledged' | 'Mitigated' | 'Resolved'
export type ServiceId = 'payments-api' | 'search-indexer' | 'auth-gateway'
export type Theme = 'light' | 'dark'
export type ViewId = 'incidents' | 'oncall' | 'create'
export type ListScope = 'active' | 'recent' | 'archived' | 'all'

export interface Person {
  id: string
  name: string
  role: string
}

export interface TimelineEvent {
  id: string
  at: string
  authorId: string
  kind: 'created' | 'update' | 'status' | 'owner' | 'escalate' | 'archive'
  message: string
}

export interface Incident {
  id: string
  title: string
  description: string
  severity: Severity
  service: ServiceId
  status: IncidentStatus
  ownerId: string
  createdAt: string
  updatedAt: string
  resolvedAt?: string
  archived: boolean
  escalated: boolean
  timeline: TimelineEvent[]
}

export interface OnCallShift {
  id: string
  service: ServiceId
  personId: string
  start: string
  end: string
  kind: 'rotation' | 'override'
  reason?: string
}

export interface ConsoleState {
  incidents: Incident[]
  shifts: OnCallShift[]
  nextIncidentNumber: number
}

export interface IncidentFilters {
  query: string
  severity: Severity | 'all'
  status: IncidentStatus | 'all'
  service: ServiceId | 'all'
  scope: ListScope
}

export interface NewIncidentInput {
  title: string
  description: string
  severity: Severity | ''
  service: ServiceId | ''
  ownerId: string
}

export interface OverrideInput {
  service: ServiceId | ''
  personId: string
  start: string
  end: string
  reason: string
}

export const SERVICES: ServiceId[] = ['payments-api', 'search-indexer', 'auth-gateway']
export const SEVERITIES: Severity[] = ['SEV-1', 'SEV-2', 'SEV-3', 'SEV-4']
export const STATUSES: IncidentStatus[] = ['Triggered', 'Acknowledged', 'Mitigated', 'Resolved']

export const SERVICE_LABELS: Record<ServiceId, string> = {
  'payments-api': 'Payments API',
  'search-indexer': 'Search Indexer',
  'auth-gateway': 'Auth Gateway',
}
