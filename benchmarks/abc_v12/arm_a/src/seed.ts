import type { ConsoleState, Incident, OnCallShift, Person, ServiceId } from './types'
import { hoursAgo, hoursFromNow, uid } from './time'

export const TEAM: Person[] = [
  { id: 'maya', name: 'Maya Chen', role: 'SRE Lead' },
  { id: 'jordan', name: 'Jordan Hale', role: 'Backend' },
  { id: 'priya', name: 'Priya Nair', role: 'Payments' },
  { id: 'luis', name: 'Luis Ortega', role: 'Search' },
  { id: 'aisha', name: 'Aisha Rahman', role: 'Auth' },
  { id: 'theo', name: 'Theo Berg', role: 'Platform' },
  { id: 'nora', name: 'Nora Kim', role: 'SRE' },
  { id: 'sam', name: 'Sam Okonkwo', role: 'Backend' },
  { id: 'elena', name: 'Elena Voss', role: 'Payments' },
  { id: 'chris', name: 'Chris Adeyemi', role: 'Search' },
  { id: 'harper', name: 'Harper Quinn', role: 'Auth' },
  { id: 'riley', name: 'Riley Shah', role: 'SRE' },
]

export const CURRENT_USER_ID = 'maya'

const ROTATIONS: Record<ServiceId, string[]> = {
  'payments-api': ['priya', 'elena', 'maya', 'jordan'],
  'search-indexer': ['luis', 'chris', 'sam', 'theo'],
  'auth-gateway': ['aisha', 'harper', 'nora', 'riley'],
}

function event(
  authorId: string,
  kind: Incident['timeline'][number]['kind'],
  message: string,
  at: string,
): Incident['timeline'][number] {
  return { id: uid('evt'), at, authorId, kind, message }
}

export function personById(id: string): Person {
  return TEAM.find((person) => person.id === id) ?? TEAM[0]
}

export function initials(name: string): string {
  return name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
}

function buildShifts(now: number): OnCallShift[] {
  const weekMs = 7 * 24 * 3_600_000
  const weekStart = new Date(now)
  weekStart.setHours(9, 0, 0, 0)
  const day = weekStart.getDay()
  const diff = (day + 6) % 7
  weekStart.setDate(weekStart.getDate() - diff)

  const shifts: OnCallShift[] = []
  for (const service of Object.keys(ROTATIONS) as ServiceId[]) {
    const roster = ROTATIONS[service]
    for (let week = -1; week < 3; week += 1) {
      const start = new Date(weekStart.getTime() + week * weekMs)
      const end = new Date(start.getTime() + weekMs)
      const personId = roster[((week % roster.length) + roster.length) % roster.length]
      shifts.push({
        id: uid('shift'),
        service,
        personId,
        start: start.toISOString(),
        end: end.toISOString(),
        kind: 'rotation',
      })
    }
  }

  shifts.push({
    id: uid('ovr'),
    service: 'search-indexer',
    personId: 'nora',
    start: hoursAgo(3, now),
    end: hoursFromNow(9, now),
    kind: 'override',
    reason: 'Luis is covering a vendor call; Nora taking search pages until 18:00.',
  })

  return shifts
}

export function createSeedState(now = Date.now()): ConsoleState {
  const incidents: Incident[] = [
    {
      id: 'INC-1048',
      title: 'Checkout authorization timeouts on payments-api',
      description:
        'Card authorizations are timing out after 8s for roughly 18% of checkout attempts in us-east. Payment retries are stacking and the queue depth is climbing.',
      severity: 'SEV-1',
      service: 'payments-api',
      status: 'Triggered',
      ownerId: 'priya',
      createdAt: hoursAgo(0.7, now),
      updatedAt: hoursAgo(0.2, now),
      archived: false,
      escalated: false,
      timeline: [
        event('riley', 'created', 'Pager fired: p99 authorize latency > 8s and error rate 18%.', hoursAgo(0.7, now)),
        event('riley', 'update', 'Confirmed impact on live checkout. Rolling restart of payments-api pods in progress.', hoursAgo(0.4, now)),
        event('priya', 'update', 'Seeing lock contention on the ledger writer. Investigating a stuck migration job.', hoursAgo(0.2, now)),
      ],
    },
    {
      id: 'INC-1047',
      title: 'Search indexer lag exceeding 25 minutes',
      description:
        'Catalog updates are not appearing in search. Freshness SLO is 2 minutes; current lag is 27 minutes and rising after a bulk reindex.',
      severity: 'SEV-2',
      service: 'search-indexer',
      status: 'Acknowledged',
      ownerId: 'luis',
      createdAt: hoursAgo(3.4, now),
      updatedAt: hoursAgo(1.1, now),
      archived: false,
      escalated: false,
      timeline: [
        event('nora', 'created', 'Freshness alert: indexer lag crossed 15 minutes.', hoursAgo(3.4, now)),
        event('luis', 'status', 'Acknowledged. Pausing the bulk reindex to drain the live queue.', hoursAgo(3.1, now)),
        event('luis', 'update', 'Lag peaked at 27m. Live queue is draining; catalog writes still delayed.', hoursAgo(1.1, now)),
      ],
    },
    {
      id: 'INC-1046',
      title: 'Elevated 401s from auth-gateway after key rotation',
      description:
        'A subset of mobile clients are receiving 401s after this morning’s signing-key rotation. Web sessions look healthy.',
      severity: 'SEV-3',
      service: 'auth-gateway',
      status: 'Mitigated',
      ownerId: 'aisha',
      createdAt: hoursAgo(8.2, now),
      updatedAt: hoursAgo(2.5, now),
      archived: false,
      escalated: false,
      timeline: [
        event('harper', 'created', '401 rate on mobile token refresh jumped from 0.2% to 4.8%.', hoursAgo(8.2, now)),
        event('aisha', 'status', 'Acknowledged. Comparing JWKS cache TTLs across gateway replicas.', hoursAgo(7.9, now)),
        event('aisha', 'update', 'Two replicas were serving a stale key set. Forced JWKS refresh.', hoursAgo(3.1, now)),
        event('aisha', 'status', 'Mitigated. 401 rate back under 0.4%. Watching overnight traffic.', hoursAgo(2.5, now)),
      ],
    },
    {
      id: 'INC-1045',
      title: 'Webhook retry storm against merchant endpoints',
      description:
        'A partner outage caused payments-api to retry webhooks aggressively. Outbound worker CPU is saturated and delayed settlement notices.',
      severity: 'SEV-2',
      service: 'payments-api',
      status: 'Acknowledged',
      ownerId: 'elena',
      createdAt: hoursAgo(5.6, now),
      updatedAt: hoursAgo(4.8, now),
      archived: false,
      escalated: true,
      timeline: [
        event('elena', 'created', 'Webhook worker CPU at 96%. Retry queue depth 42k.', hoursAgo(5.6, now)),
        event('elena', 'status', 'Acknowledged. Applying partner-level backoff.', hoursAgo(5.3, now)),
        event('maya', 'escalate', 'Escalated to all-hands. Bridge opened with payments and partner ops.', hoursAgo(4.8, now)),
      ],
    },
    {
      id: 'INC-1044',
      title: 'Internal search dashboard showing stale shard health',
      description:
        'The operator dashboard is reporting two shards as yellow even though cluster health is green. Customer search is unaffected.',
      severity: 'SEV-4',
      service: 'search-indexer',
      status: 'Triggered',
      ownerId: 'chris',
      createdAt: hoursAgo(11, now),
      updatedAt: hoursAgo(11, now),
      archived: false,
      escalated: false,
      timeline: [
        event('chris', 'created', 'Dashboard shard panel stuck on yesterday’s snapshot. Filed for daytime follow-up.', hoursAgo(11, now)),
      ],
    },
    {
      id: 'INC-1043',
      title: 'Auth token signing outage during deploy',
      description:
        'A bad config push caused auth-gateway to reject newly issued tokens for 14 minutes. Login and checkout were blocked.',
      severity: 'SEV-1',
      service: 'auth-gateway',
      status: 'Resolved',
      ownerId: 'harper',
      createdAt: hoursAgo(29, now),
      updatedAt: hoursAgo(26.5, now),
      resolvedAt: hoursAgo(26.5, now),
      archived: false,
      escalated: true,
      timeline: [
        event('nora', 'created', 'Login success rate dropped to 11% immediately after deploy 4821.', hoursAgo(29, now)),
        event('harper', 'status', 'Acknowledged. Rolling back auth-gateway to previous config.', hoursAgo(28.8, now)),
        event('maya', 'escalate', 'Escalated to all-hands. Status page updated.', hoursAgo(28.6, now)),
        event('harper', 'status', 'Mitigated. Rollback complete; login success recovering.', hoursAgo(28.2, now)),
        event('harper', 'status', 'Resolved. Root cause: missing audience claim in the new signer config.', hoursAgo(26.5, now)),
      ],
    },
    {
      id: 'INC-1041',
      title: 'Payments capture jobs delayed after database failover',
      description:
        'Capture jobs ran 40 minutes behind after a planned failover. No lost captures; settlement files were late.',
      severity: 'SEV-3',
      service: 'payments-api',
      status: 'Resolved',
      ownerId: 'jordan',
      createdAt: hoursAgo(52, now),
      updatedAt: hoursAgo(48, now),
      resolvedAt: hoursAgo(48, now),
      archived: false,
      escalated: false,
      timeline: [
        event('jordan', 'created', 'Capture lag alert after failover to replica-b.', hoursAgo(52, now)),
        event('jordan', 'status', 'Acknowledged. Replaying delayed capture batch.', hoursAgo(51.4, now)),
        event('jordan', 'status', 'Resolved. All captures posted; settlement file regenerated.', hoursAgo(48, now)),
      ],
    },
    {
      id: 'INC-1039',
      title: 'Search synonym pack failed to publish',
      description:
        'A malformed synonym file blocked the nightly publish. Query quality dipped for a few branded terms until the previous pack was restored.',
      severity: 'SEV-2',
      service: 'search-indexer',
      status: 'Resolved',
      ownerId: 'sam',
      createdAt: hoursAgo(76, now),
      updatedAt: hoursAgo(73, now),
      resolvedAt: hoursAgo(73, now),
      archived: false,
      escalated: false,
      timeline: [
        event('sam', 'created', 'Synonym publish job failed validation.', hoursAgo(76, now)),
        event('luis', 'status', 'Acknowledged. Restored previous synonym pack.', hoursAgo(75.2, now)),
        event('sam', 'status', 'Resolved. Added schema check to the publish pipeline.', hoursAgo(73, now)),
      ],
    },
    {
      id: 'INC-1036',
      title: 'Auth gateway access logs missing request IDs',
      description:
        'A logging config drift dropped request IDs from auth-gateway access logs. Debugging was slower; auth itself was healthy.',
      severity: 'SEV-4',
      service: 'auth-gateway',
      status: 'Resolved',
      ownerId: 'theo',
      createdAt: hoursAgo(120, now),
      updatedAt: hoursAgo(110, now),
      resolvedAt: hoursAgo(110, now),
      archived: true,
      escalated: false,
      timeline: [
        event('theo', 'created', 'Request IDs absent from gateway logs since Tuesday.', hoursAgo(120, now)),
        event('theo', 'status', 'Resolved. Restored structured log formatter.', hoursAgo(110, now)),
        event('maya', 'archive', 'Closed and archived after log verification.', hoursAgo(108, now)),
      ],
    },
  ]

  return {
    incidents,
    shifts: buildShifts(now),
    nextIncidentNumber: 1049,
  }
}
