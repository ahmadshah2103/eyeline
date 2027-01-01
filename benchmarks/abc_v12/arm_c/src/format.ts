export function formatElapsed(startedAt: string, now = Date.now()): string {
  const elapsed = Math.max(0, now - Date.parse(startedAt));
  const minutes = Math.floor(elapsed / 60000);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const remain = minutes % 60;
  if (hours < 48) return remain ? `${hours} h ${remain} min` : `${hours} h`;
  const days = Math.floor(hours / 24);
  return `${days} d`;
}

export function formatWhen(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "UTC",
  }).format(new Date(iso));
}

export function nextIncidentId(ids: string[]): string {
  const max = ids.reduce((highest, id) => {
    const value = Number(id.replace("INC-", ""));
    return Number.isFinite(value) ? Math.max(highest, value) : highest;
  }, 1800);
  return `INC-${max + 1}`;
}
