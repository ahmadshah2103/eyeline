import { seedState } from "./data";
import type { Incident, OnCallOverride, RelayState, TimelineEvent } from "./types";

const KEY = "relay-console-v1";

function read(): RelayState {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return seedState();
    return JSON.parse(raw) as RelayState;
  } catch {
    return seedState();
  }
}

function write(state: RelayState): void {
  sessionStorage.setItem(KEY, JSON.stringify(state));
}

let state = read();
const listeners = new Set<() => void>();

function emit(next: RelayState): void {
  state = next;
  write(state);
  listeners.forEach((listener) => listener());
}

export function getState(): RelayState {
  return state;
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function resetState(): void {
  emit(seedState());
}

function stamp(): string {
  return new Date().toISOString();
}

function eventId(): string {
  return `evt-${Math.random().toString(36).slice(2, 9)}`;
}

export function updateIncident(id: string, updater: (incident: Incident) => Incident): void {
  emit({
    ...state,
    incidents: state.incidents.map((incident) => (incident.id === id ? updater(incident) : incident)),
  });
}

export function addTimeline(id: string, event: Omit<TimelineEvent, "id" | "at">): void {
  updateIncident(id, (incident) => ({
    ...incident,
    timeline: [...incident.timeline, { ...event, id: eventId(), at: stamp() }],
  }));
}

export function createIncident(incident: Incident): void {
  emit({ ...state, incidents: [incident, ...state.incidents] });
}

export function addOverride(override: OnCallOverride): void {
  emit({
    ...state,
    overrides: [override, ...state.overrides.filter((item) => item.service !== override.service)],
  });
}
