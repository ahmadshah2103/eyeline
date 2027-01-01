export type ServiceId = "payments-api" | "search-indexer" | "auth-gateway";
export type Severity = "SEV-1" | "SEV-2" | "SEV-3" | "SEV-4";
export type IncidentStatus = "Triggered" | "Acknowledged" | "Mitigated" | "Resolved";
export type ThemeMode = "light" | "dark";

export interface Person {
  id: string;
  name: string;
  role: string;
}

export interface TimelineEvent {
  id: string;
  at: string;
  actorId: string;
  kind: "opened" | "update" | "status" | "owner" | "escalation" | "archive";
  body: string;
}

export interface Incident {
  id: string;
  title: string;
  service: ServiceId;
  severity: Severity;
  status: IncidentStatus;
  ownerId: string;
  startedAt: string;
  summary: string;
  archived: boolean;
  timeline: TimelineEvent[];
}

export interface OnCallShift {
  service: ServiceId;
  primaryId: string;
  secondaryId: string;
  handoffAt: string;
  nextPrimaryId: string;
}

export interface OnCallOverride {
  id: string;
  service: ServiceId;
  personId: string;
  until: string;
  reason: string;
}

export interface RelayState {
  incidents: Incident[];
  shifts: OnCallShift[];
  overrides: OnCallOverride[];
}
