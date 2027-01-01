import type { Incident, IncidentStatus, Severity } from './types'

export function formatElapsed(fromIso: string, untilIso: string | number = Date.now()): string {
  const end = typeof untilIso === 'number' ? untilIso : new Date(untilIso).getTime()
  const ms = Math.max(0, end - new Date(fromIso).getTime())
  const totalSec = Math.floor(ms / 1000)
  const days = Math.floor(totalSec / 86400)
  const hours = Math.floor((totalSec % 86400) / 3600)
  const minutes = Math.floor((totalSec % 3600) / 60)
  const seconds = totalSec % 60

  if (days > 0) return `${days}d ${hours}h`
  if (hours > 0) return `${hours}h ${String(minutes).padStart(2, '0')}m`
  return `${minutes}m ${String(seconds).padStart(2, '0')}s`
}

export function incidentElapsed(incident: Incident, now = Date.now()): string {
  const end = incident.resolvedAt ?? incident.updatedAt
  if (incident.status === 'Resolved') {
    return formatElapsed(incident.createdAt, end)
  }
  return formatElapsed(incident.createdAt, now)
}

export function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(iso))
}

export function formatTime(iso: string): string {
  return new Intl.DateTimeFormat('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(iso))
}

export function formatDay(iso: string): string {
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(new Date(iso))
}

export function severityTone(severity: Severity): 'red' | 'amber' | 'blue' | 'gray' {
  if (severity === 'SEV-1') return 'red'
  if (severity === 'SEV-2') return 'amber'
  if (severity === 'SEV-3') return 'blue'
  return 'gray'
}

export function statusTone(status: IncidentStatus): 'red' | 'amber' | 'blue' | 'green' {
  if (status === 'Triggered') return 'red'
  if (status === 'Acknowledged') return 'amber'
  if (status === 'Mitigated') return 'blue'
  return 'green'
}

export function uid(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-4)}`
}

export function hoursFromNow(hours: number, from = Date.now()): string {
  return new Date(from + hours * 3600_000).toISOString()
}

export function hoursAgo(hours: number, from = Date.now()): string {
  return new Date(from - hours * 3600_000).toISOString()
}
