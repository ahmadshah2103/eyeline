import type { OnCallShift, Person, RelayState } from "./types";

export const SERVICES = ["payments-api", "search-indexer", "auth-gateway"] as const;

export const PEOPLE: Person[] = [
  { id: "maya", name: "Maya Chen", role: "Payments lead" },
  { id: "jonah", name: "Jonah Okonkwo", role: "Search engineer" },
  { id: "priya", name: "Priya Shah", role: "Identity engineer" },
  { id: "luis", name: "Luis Ortega", role: "Payments engineer" },
  { id: "hannah", name: "Hannah Berg", role: "Platform engineer" },
  { id: "kenji", name: "Kenji Watanabe", role: "Search lead" },
  { id: "amira", name: "Amira Sol", role: "Identity lead" },
  { id: "theo", name: "Theo Grant", role: "SRE" },
  { id: "nora", name: "Nora Iversen", role: "SRE" },
  { id: "samir", name: "Samir Patel", role: "Payments engineer" },
  { id: "elise", name: "Elise Moreau", role: "Search engineer" },
  { id: "david", name: "David Okoye", role: "Identity engineer" },
];

const hoursAgo = (hours: number, minutes = 0): string => {
  const date = new Date();
  date.setUTCMinutes(date.getUTCMinutes() - (hours * 60 + minutes));
  return date.toISOString();
};

const hoursAhead = (hours: number): string => {
  const date = new Date();
  date.setUTCHours(date.getUTCHours() + hours);
  return date.toISOString();
};

export const CURRENT_ACTOR_ID = "theo";

export const SEED_SHIFTS: OnCallShift[] = [
  {
    service: "payments-api",
    primaryId: "maya",
    secondaryId: "luis",
    handoffAt: hoursAhead(11),
    nextPrimaryId: "luis",
  },
  {
    service: "search-indexer",
    primaryId: "jonah",
    secondaryId: "kenji",
    handoffAt: hoursAhead(11),
    nextPrimaryId: "kenji",
  },
  {
    service: "auth-gateway",
    primaryId: "priya",
    secondaryId: "amira",
    handoffAt: hoursAhead(11),
    nextPrimaryId: "amira",
  },
];

export function seedState(): RelayState {
  return {
    shifts: SEED_SHIFTS.map((shift) => ({ ...shift })),
    overrides: [],
    incidents: [
      {
        id: "INC-1842",
        title: "Card capture timeouts on EU checkout",
        service: "payments-api",
        severity: "SEV-1",
        status: "Triggered",
        ownerId: "maya",
        startedAt: hoursAgo(0, 47),
        summary:
          "Checkout in eu-west-1 is timing out after card authorization. About 18 percent of capture attempts fail after 8 seconds. Shoppers see a retry prompt and some charges are left in a pending state.",
        archived: false,
        timeline: [
          {
            id: "t-1842-1",
            at: hoursAgo(0, 47),
            actorId: "theo",
            kind: "opened",
            body: "Pager fired from payments-api capture latency. EU checkout capture p95 crossed 8s.",
          },
          {
            id: "t-1842-2",
            at: hoursAgo(0, 41),
            actorId: "maya",
            kind: "update",
            body: "Confirmed the timeout sits after issuer authorization. Rolling a capture worker restart in eu-west-1.",
          },
        ],
      },
      {
        id: "INC-1841",
        title: "Indexer lag above 12 minutes",
        service: "search-indexer",
        severity: "SEV-2",
        status: "Acknowledged",
        ownerId: "jonah",
        startedAt: hoursAgo(2, 16),
        summary:
          "Catalog updates are landing in search more than 12 minutes late. Product pages still show yesterday's price on a subset of SKUs. Query traffic is healthy.",
        archived: false,
        timeline: [
          {
            id: "t-1841-1",
            at: hoursAgo(2, 16),
            actorId: "nora",
            kind: "opened",
            body: "Indexer lag alarm opened after the 19:00 catalog publish.",
          },
          {
            id: "t-1841-2",
            at: hoursAgo(2, 4),
            actorId: "jonah",
            kind: "status",
            body: "Acknowledged. Checking the bulk writer queue depth.",
          },
        ],
      },
      {
        id: "INC-1838",
        title: "Token refresh 5xx spike",
        service: "auth-gateway",
        severity: "SEV-2",
        status: "Mitigated",
        ownerId: "priya",
        startedAt: hoursAgo(6, 8),
        summary:
          "Refresh token requests returned 5xx for mobile clients after a key rotation. Login still works. The bad key version is drained and refresh traffic is recovering.",
        archived: false,
        timeline: [
          {
            id: "t-1838-1",
            at: hoursAgo(6, 8),
            actorId: "david",
            kind: "opened",
            body: "auth-gateway refresh 5xx rose above 4 percent.",
          },
          {
            id: "t-1838-2",
            at: hoursAgo(5, 40),
            actorId: "priya",
            kind: "status",
            body: "Mitigated by pinning refresh to the previous signing key.",
          },
        ],
      },
      {
        id: "INC-1834",
        title: "Search suggest cache stampede",
        service: "search-indexer",
        severity: "SEV-3",
        status: "Acknowledged",
        ownerId: "elise",
        startedAt: hoursAgo(9, 22),
        summary:
          "Suggest cache misses jumped after a synonym deploy. Typeahead is slower but full search results remain available.",
        archived: false,
        timeline: [
          {
            id: "t-1834-1",
            at: hoursAgo(9, 22),
            actorId: "kenji",
            kind: "opened",
            body: "Suggest p95 doubled after synonym deploy 441.",
          },
        ],
      },
      {
        id: "INC-1831",
        title: "Payout file arrived late",
        service: "payments-api",
        severity: "SEV-3",
        status: "Resolved",
        ownerId: "samir",
        startedAt: hoursAgo(28, 0),
        summary:
          "The morning payout file landed 46 minutes late. No payouts were dropped. The bank window was extended and the file posted.",
        archived: false,
        timeline: [
          {
            id: "t-1831-1",
            at: hoursAgo(28, 0),
            actorId: "luis",
            kind: "opened",
            body: "Payout file missing at the 06:00 cutoff.",
          },
          {
            id: "t-1831-2",
            at: hoursAgo(26, 10),
            actorId: "samir",
            kind: "status",
            body: "Resolved after the bank posted the delayed file.",
          },
        ],
      },
      {
        id: "INC-1827",
        title: "Stale synonym pack on one shard",
        service: "search-indexer",
        severity: "SEV-4",
        status: "Resolved",
        ownerId: "kenji",
        startedAt: hoursAgo(52, 0),
        summary:
          "One replica kept a stale synonym pack after deploy. Reloading the shard restored expected query expansion.",
        archived: false,
        timeline: [
          {
            id: "t-1827-1",
            at: hoursAgo(52, 0),
            actorId: "elise",
            kind: "opened",
            body: "Shard 7 served synonym pack 18 after pack 19 shipped.",
          },
        ],
      },
    ],
  };
}

export function personById(id: string): Person {
  return PEOPLE.find((person) => person.id === id) ?? { id, name: id, role: "Engineer" };
}
