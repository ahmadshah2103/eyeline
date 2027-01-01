import { hoursAgo, hoursFromNow } from './format'
import type { Incident, OnCallOverride, OnCallShift, RelayState, TimelineEvent } from './types'

function event(
  id: string,
  at: string,
  actorId: string,
  kind: TimelineEvent['kind'],
  message: string,
): TimelineEvent {
  return { id, at, actorId, kind, message }
}

export function createSeedState(now = Date.now()): RelayState {
  const incidents: Incident[] = [
    {
      id: 'INC-1842',
      title: 'Checkout timeouts on card capture',
      summary:
        'payments-api p99 latency crossed 4.2s and card capture requests are timing out in us-east-1. Error rate is 18% on POST /v1/charges.',
      severity: 'SEV-1',
      service: 'payments-api',
      status: 'Triggered',
      ownerId: 'jordan',
      createdAt: hoursAgo(1.4, now),
      updatedAt: hoursAgo(1.4, now),
      resolvedAt: null,
      archived: false,
      escalated: false,
      timeline: [
        event(
          'tl-1842-1',
          hoursAgo(1.4, now),
          'sofia',
          'created',
          'PagerDuty opened INC-1842 after checkout error budget burn exceeded 8% in 10 minutes.',
        ),
      ],
    },
    {
      id: 'INC-1839',
      title: 'Refresh token failures after key rotation',
      summary:
        'auth-gateway is rejecting refresh tokens issued before 04:10 UTC. Login still succeeds, but silent session renewal fails for about 11% of clients.',
      severity: 'SEV-2',
      service: 'auth-gateway',
      status: 'Acknowledged',
      ownerId: 'luis',
      createdAt: hoursAgo(5.2, now),
      updatedAt: hoursAgo(3.8, now),
      resolvedAt: null,
      archived: false,
      escalated: false,
      timeline: [
        event(
          'tl-1839-1',
          hoursAgo(5.2, now),
          'theo',
          'created',
          'Detected elevated 401s on POST /oauth/token after scheduled signing-key rotation.',
        ),
        event(
          'tl-1839-2',
          hoursAgo(4.9, now),
          'luis',
          'status',
          'Acknowledged. Rolling back the previous verification key while we inspect JWKS cache TTL.',
        ),
        event(
          'tl-1839-3',
          hoursAgo(3.8, now),
          'luis',
          'update',
          'Confirmed stale JWKS on two gateway pods. Restarted those pods; 401 rate dropped from 11% to 4%.',
        ),
      ],
    },
    {
      id: 'INC-1836',
      title: 'Search indexing lag above 12 minutes',
      summary:
        'search-indexer consumers are behind the catalog topic. Product updates are delayed, and autocomplete is serving stale inventory flags.',
      severity: 'SEV-3',
      service: 'search-indexer',
      status: 'Mitigated',
      ownerId: 'priya',
      createdAt: hoursAgo(9.1, now),
      updatedAt: hoursAgo(2.2, now),
      resolvedAt: null,
      archived: false,
      escalated: false,
      timeline: [
        event(
          'tl-1836-1',
          hoursAgo(9.1, now),
          'amina',
          'created',
          'Consumer lag on catalog-updates exceeded 12 minutes in eu-west-1.',
        ),
        event(
          'tl-1836-2',
          hoursAgo(8.4, now),
          'priya',
          'status',
          'Acknowledged. Scaling indexer replicas from 6 to 10.',
        ),
        event(
          'tl-1836-3',
          hoursAgo(2.2, now),
          'priya',
          'status',
          'Mitigated. Lag is under 90 seconds. Watching for a rebound during the next catalog dump.',
        ),
      ],
    },
    {
      id: 'INC-1831',
      title: 'Partial refund webhook retries exhausted',
      summary:
        'A subset of refund webhooks failed signature verification after a secret mismatch in staging credentials leaked into production config.',
      severity: 'SEV-2',
      service: 'payments-api',
      status: 'Resolved',
      ownerId: 'noah',
      createdAt: hoursAgo(28, now),
      updatedAt: hoursAgo(22, now),
      resolvedAt: hoursAgo(22, now),
      archived: false,
      escalated: true,
      timeline: [
        event(
          'tl-1831-1',
          hoursAgo(28, now),
          'harper',
          'created',
          'Refund webhook failures clustered on merchant group B.',
        ),
        event(
          'tl-1831-2',
          hoursAgo(27.2, now),
          'noah',
          'escalate',
          'Escalated to all-hands after retry queue depth passed 40k.',
        ),
        event(
          'tl-1831-3',
          hoursAgo(22, now),
          'noah',
          'status',
          'Resolved. Restored production webhook secret and replayed failed deliveries.',
        ),
      ],
    },
    {
      id: 'INC-1828',
      title: 'Synonym dictionary failed to publish',
      summary:
        'A malformed synonym file blocked dictionary publish. Search quality dipped for apparel queries until the previous dictionary was restored.',
      severity: 'SEV-4',
      service: 'search-indexer',
      status: 'Resolved',
      ownerId: 'imani',
      createdAt: hoursAgo(46, now),
      updatedAt: hoursAgo(43, now),
      resolvedAt: hoursAgo(43, now),
      archived: false,
      escalated: false,
      timeline: [
        event(
          'tl-1828-1',
          hoursAgo(46, now),
          'imani',
          'created',
          'Dictionary publish job failed validation on line 1882.',
        ),
        event(
          'tl-1828-2',
          hoursAgo(43, now),
          'imani',
          'status',
          'Resolved. Restored the previous dictionary and added a CI check for delimiter balance.',
        ),
      ],
    },
    {
      id: 'INC-1824',
      title: 'Login outage during identity provider failover',
      summary:
        'Primary IdP health checks flapped and auth-gateway failed closed. Interactive login was unavailable for 19 minutes.',
      severity: 'SEV-1',
      service: 'auth-gateway',
      status: 'Resolved',
      ownerId: 'theo',
      createdAt: hoursAgo(70, now),
      updatedAt: hoursAgo(68.5, now),
      resolvedAt: hoursAgo(68.5, now),
      archived: false,
      escalated: true,
      timeline: [
        event(
          'tl-1824-1',
          hoursAgo(70, now),
          'elena',
          'created',
          'Login success rate dropped to 2% after IdP failover.',
        ),
        event(
          'tl-1824-2',
          hoursAgo(68.5, now),
          'theo',
          'status',
          'Resolved. Forced traffic to the secondary IdP and restored the primary after certificate reload.',
        ),
      ],
    },
    {
      id: 'INC-1819',
      title: 'Elevated 502s from tax calculation sidecar',
      summary:
        'Tax sidecar restarts caused intermittent 502s on checkout preview. Customer impact was limited to quote requests.',
      severity: 'SEV-3',
      service: 'payments-api',
      status: 'Resolved',
      ownerId: 'harper',
      createdAt: hoursAgo(96, now),
      updatedAt: hoursAgo(93, now),
      resolvedAt: hoursAgo(93, now),
      archived: true,
      escalated: false,
      timeline: [
        event(
          'tl-1819-1',
          hoursAgo(96, now),
          'jordan',
          'created',
          'Checkout preview 502s correlated with tax sidecar OOM kills.',
        ),
        event(
          'tl-1819-2',
          hoursAgo(93, now),
          'harper',
          'archive',
          'Closed and archived after memory limit increase and sidecar rollout.',
        ),
      ],
    },
  ]

  const shifts: OnCallShift[] = [
    {
      id: 'shift-pay-current',
      service: 'payments-api',
      primaryId: 'jordan',
      secondaryId: 'noah',
      startsAt: hoursAgo(14, now),
      endsAt: hoursFromNow(10, now),
    },
    {
      id: 'shift-pay-next',
      service: 'payments-api',
      primaryId: 'harper',
      secondaryId: 'sofia',
      startsAt: hoursFromNow(10, now),
      endsAt: hoursFromNow(34, now),
    },
    {
      id: 'shift-pay-later',
      service: 'payments-api',
      primaryId: 'noah',
      secondaryId: 'jordan',
      startsAt: hoursFromNow(34, now),
      endsAt: hoursFromNow(58, now),
    },
    {
      id: 'shift-search-current',
      service: 'search-indexer',
      primaryId: 'priya',
      secondaryId: 'amina',
      startsAt: hoursAgo(8, now),
      endsAt: hoursFromNow(16, now),
    },
    {
      id: 'shift-search-next',
      service: 'search-indexer',
      primaryId: 'imani',
      secondaryId: 'kenji',
      startsAt: hoursFromNow(16, now),
      endsAt: hoursFromNow(40, now),
    },
    {
      id: 'shift-search-later',
      service: 'search-indexer',
      primaryId: 'amina',
      secondaryId: 'priya',
      startsAt: hoursFromNow(40, now),
      endsAt: hoursFromNow(64, now),
    },
    {
      id: 'shift-auth-current',
      service: 'auth-gateway',
      primaryId: 'luis',
      secondaryId: 'theo',
      startsAt: hoursAgo(20, now),
      endsAt: hoursFromNow(4, now),
    },
    {
      id: 'shift-auth-next',
      service: 'auth-gateway',
      primaryId: 'theo',
      secondaryId: 'elena',
      startsAt: hoursFromNow(4, now),
      endsAt: hoursFromNow(28, now),
    },
    {
      id: 'shift-auth-later',
      service: 'auth-gateway',
      primaryId: 'elena',
      secondaryId: 'luis',
      startsAt: hoursFromNow(28, now),
      endsAt: hoursFromNow(52, now),
    },
  ]

  const overrides: OnCallOverride[] = [
    {
      id: 'ovr-1',
      service: 'search-indexer',
      personId: 'kenji',
      startsAt: hoursAgo(1, now),
      endsAt: hoursFromNow(3, now),
      reason: 'Priya is in a vendor call; Kenji covering primary pages.',
      createdAt: hoursAgo(1.2, now),
    },
  ]

  return { incidents, shifts, overrides }
}
