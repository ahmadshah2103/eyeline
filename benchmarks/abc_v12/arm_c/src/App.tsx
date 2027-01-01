import { useEffect, useMemo, useState } from "react";
import { ConfirmDialog } from "./ConfirmDialog";
import { CURRENT_ACTOR_ID, PEOPLE, SERVICES, personById } from "./data";
import { formatElapsed, formatWhen, nextIncidentId } from "./format";
import { addOverride, addTimeline, createIncident, updateIncident } from "./store";
import { bootTheme, persistTheme, systemTheme } from "./theme";
import type { Incident, IncidentStatus, ServiceId, Severity, ThemeMode } from "./types";
import { useRelay } from "./useRelay";

type Route =
  | { name: "incidents" }
  | { name: "detail"; id: string }
  | { name: "oncall" }
  | { name: "create" };

function parseRoute(pathname: string): Route {
  if (pathname === "/on-call") return { name: "oncall" };
  if (pathname === "/incidents/new") return { name: "create" };
  const match = pathname.match(/^\/incidents\/([^/]+)$/);
  if (match?.[1]) return { name: "detail", id: decodeURIComponent(match[1]) };
  return { name: "incidents" };
}

function titleFor(route: Route, incident?: Incident): string {
  if (route.name === "oncall") return "On call";
  if (route.name === "create") return "New incident";
  if (route.name === "detail") return incident?.title ?? "Incident";
  return "Incidents";
}

export function App() {
  const relay = useRelay();
  const [path, setPath] = useState(() => window.location.pathname);
  const [theme, setTheme] = useState<ThemeMode>(() => bootTheme());
  const [now, setNow] = useState(() => Date.now());
  const route = parseRoute(path);
  const incident = route.name === "detail" ? relay.incidents.find((item) => item.id === route.id) : undefined;

  useEffect(() => {
    const onPop = () => setPath(window.location.pathname);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      if (!localStorage.getItem("relay-theme")) {
        setTheme(systemTheme());
      }
    };
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    document.title = `Relay · ${titleFor(route, incident)}`;
  }, [path, route, incident]);

  useEffect(() => {
    if (path === window.location.pathname && window.history.state?.relayNav) {
      const heading = document.querySelector("h1");
      if (heading instanceof HTMLElement) {
        heading.tabIndex = -1;
        heading.focus();
      }
    }
  }, [path]);

  const navigate = (href: string) => {
    window.history.pushState({ relayNav: true }, "", href);
    setPath(href);
  };

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    persistTheme(next);
    setTheme(next);
  };

  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <div className="shell">
        <aside className="aside">
          <p className="brand">Relay</p>
          <nav className="nav" aria-label="Primary">
            <a href="/" aria-current={route.name === "incidents" || route.name === "detail" ? "page" : undefined} onClick={(event) => { event.preventDefault(); navigate("/"); }}>
              Incidents
            </a>
            <a href="/on-call" aria-current={route.name === "oncall" ? "page" : undefined} onClick={(event) => { event.preventDefault(); navigate("/on-call"); }}>
              On call
            </a>
            <a href="/incidents/new" aria-current={route.name === "create" ? "page" : undefined} onClick={(event) => { event.preventDefault(); navigate("/incidents/new"); }}>
              New incident
            </a>
          </nav>
        </aside>
        <div className="workspace">
          <div className="topbar">
            <p className="topbar-copy">On-call console for payments-api, search-indexer, and auth-gateway</p>
            <div className="topbar-actions">
              <button className="btn btn-primary" type="button" onClick={() => navigate("/incidents/new")}>
                New incident
              </button>
              <button className="btn" type="button" onClick={toggleTheme}>
                {theme === "dark" ? "Light theme" : "Dark theme"}
              </button>
            </div>
          </div>
          <main className="page" id="main">
            {route.name === "incidents" ? <IncidentsPage now={now} onOpen={navigate} /> : null}
            {route.name === "detail" ? <DetailPage id={route.id} now={now} onOpen={navigate} /> : null}
            {route.name === "oncall" ? <OnCallPage /> : null}
            {route.name === "create" ? <CreatePage onOpen={navigate} /> : null}
          </main>
        </div>
      </div>
    </>
  );
}

function IncidentsPage({ now, onOpen }: { now: number; onOpen: (href: string) => void }) {
  const { incidents } = useRelay();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [severity, setSeverity] = useState("all");
  const [service, setService] = useState("all");

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return incidents.filter((incident) => {
      if (incident.archived) return false;
      if (status !== "all" && incident.status !== status) return false;
      if (severity !== "all" && incident.severity !== severity) return false;
      if (service !== "all" && incident.service !== service) return false;
      if (!needle) return true;
      const owner = personById(incident.ownerId).name.toLowerCase();
      return [incident.id, incident.title, incident.service, incident.status, owner].some((value) => value.toLowerCase().includes(needle));
    });
  }, [incidents, query, status, severity, service]);

  return (
    <>
      <div>
        <h1>Incidents</h1>
        <p className="lede">Active and recent production incidents across the three services. Search by id, title, owner, or service.</p>
      </div>
      <form className="filters" onSubmit={(event) => event.preventDefault()}>
        <div className="field">
          <label htmlFor="incident-search">Search incidents</label>
          <input id="incident-search" value={query} onChange={(event) => setQuery(event.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="filter-status">Status</label>
          <select id="filter-status" value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="all">All statuses</option>
            <option>Triggered</option>
            <option>Acknowledged</option>
            <option>Mitigated</option>
            <option>Resolved</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="filter-severity">Severity</label>
          <select id="filter-severity" value={severity} onChange={(event) => setSeverity(event.target.value)}>
            <option value="all">All severities</option>
            <option>SEV-1</option>
            <option>SEV-2</option>
            <option>SEV-3</option>
            <option>SEV-4</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="filter-service">Service</label>
          <select id="filter-service" value={service} onChange={(event) => setService(event.target.value)}>
            <option value="all">All services</option>
            {SERVICES.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </div>
      </form>
      <p className="live meta" aria-live="polite">
        {visible.length} {visible.length === 1 ? "incident matches" : "incidents match"} the current filters.
      </p>
      <button
        className="btn"
        type="button"
        onClick={() => {
          setQuery("");
          setStatus("all");
          setSeverity("all");
          setService("all");
        }}
      >
        Reset filters
      </button>
      {visible.length === 0 ? (
        <div className="panel">
          <p>No incidents match this search. Clear a filter or create a new incident.</p>
        </div>
      ) : (
        <ul className="incident-list">
          {visible.map((incident) => (
            <li key={incident.id}>
              <article className="incident-row">
                <strong>{incident.id}</strong>
                <span className="title">
                  <strong>{incident.title}</strong>
                  <span className="meta">{incident.service}</span>
                </span>
                <span className="sev">{incident.severity}</span>
                <span className="stat">{incident.status}</span>
                <span className="own">{personById(incident.ownerId).name}</span>
                <span className="meta elapsed">{formatElapsed(incident.startedAt, now)}</span>
                <a
                  className="btn"
                  href={`/incidents/${incident.id}`}
                  aria-label={incident.title}
                  onClick={(event) => {
                    event.preventDefault();
                    onOpen(`/incidents/${incident.id}`);
                  }}
                >
                  Open incident
                </a>
              </article>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function DetailPage({ id, now, onOpen }: { id: string; now: number; onOpen: (href: string) => void }) {
  const { incidents } = useRelay();
  const incident = incidents.find((item) => item.id === id);
  const [note, setNote] = useState("");
  const [ownerId, setOwnerId] = useState(incident?.ownerId ?? PEOPLE[0]!.id);
  const [dialog, setDialog] = useState<"escalate" | "archive" | null>(null);
  const [feedback, setFeedback] = useState("");

  useEffect(() => {
    setOwnerId(incident?.ownerId ?? PEOPLE[0]!.id);
  }, [incident?.ownerId]);

  useEffect(() => {
    if (feedback) document.getElementById("detail-feedback")?.scrollIntoView({ block: "nearest" });
  }, [feedback]);

  if (!incident) {
    return (
      <>
        <h1>Incident</h1>
        <p>That incident is not in the current console.</p>
        <a href="/" onClick={(event) => { event.preventDefault(); onOpen("/"); }}>
          Back to Incidents
        </a>
      </>
    );
  }

  const setStatus = (status: IncidentStatus, label: string) => {
    updateIncident(incident.id, (current) => ({ ...current, status }));
    addTimeline(incident.id, { actorId: CURRENT_ACTOR_ID, kind: "status", body: `${label}. Status is now ${status}.` });
    setFeedback(`${incident.id} is now ${status}.`);
  };

  return (
    <>
      <nav className="crumb" aria-label="Breadcrumb">
        <a href="/" onClick={(event) => { event.preventDefault(); onOpen("/"); }}>
          Incidents
        </a>
        <span aria-hidden="true">/</span>
        <span>{incident.id}</span>
      </nav>
      <div>
        <h1>{incident.title}</h1>
        <p className="lede">{incident.summary}</p>
      </div>
      {feedback ? (
        <p className="banner" role="status" id="detail-feedback">
          {feedback}
        </p>
      ) : null}
      <div className="facts panel">
        <div className="fact">
          <span className="meta">Severity</span>
          <strong>{incident.severity}</strong>
        </div>
        <div className="fact">
          <span className="meta">Status</span>
          <strong>{incident.status}</strong>
        </div>
        <div className="fact">
          <span className="meta">Owner</span>
          <strong>{personById(incident.ownerId).name}</strong>
        </div>
        <div className="fact">
          <span className="meta">Elapsed</span>
          <strong>{formatElapsed(incident.startedAt, now)}</strong>
        </div>
      </div>
      <div className="stack">
        <section className="panel stack">
          <h2>Update timeline</h2>
          <ol className="timeline">
            {incident.timeline.map((event) => (
              <li key={event.id}>
                <p>
                  <strong>{personById(event.actorId).name}</strong> · {formatWhen(event.at)} UTC
                </p>
                <p>{event.body}</p>
              </li>
            ))}
          </ol>
          <form
            className="stack"
            onSubmit={(event) => {
              event.preventDefault();
              if (note.trim().length < 8) {
                setFeedback("Write at least 8 characters before posting an update.");
                return;
              }
              addTimeline(incident.id, { actorId: CURRENT_ACTOR_ID, kind: "update", body: note.trim() });
              setNote("");
              setFeedback("Update posted to the timeline.");
            }}
          >
            <div className="field">
              <label htmlFor="incident-update">Post a new update</label>
              <textarea id="incident-update" value={note} onChange={(event) => setNote(event.target.value)} />
            </div>
            <button className="btn" type="submit">
              Post update
            </button>
          </form>
        </section>
        <section className="stack">
          <div className="panel stack">
            <h2>Response actions</h2>
            <div className="actions">
              <button className="btn" type="button" onClick={() => setStatus("Acknowledged", "Acknowledged by the owner")} disabled={incident.status !== "Triggered"}>
                Acknowledge
              </button>
              <button className="btn" type="button" onClick={() => setStatus("Mitigated", "Impact mitigated")} disabled={incident.status === "Resolved" || incident.status === "Triggered"}>
                Mitigate
              </button>
              <button className="btn" type="button" onClick={() => setStatus("Resolved", "Incident resolved")} disabled={incident.status === "Resolved" || incident.status === "Triggered"}>
                Resolve
              </button>
            </div>
            <form
              className="stack"
              onSubmit={(event) => {
                event.preventDefault();
                updateIncident(incident.id, (current) => ({ ...current, ownerId }));
                addTimeline(incident.id, {
                  actorId: CURRENT_ACTOR_ID,
                  kind: "owner",
                  body: `Owner reassigned to ${personById(ownerId).name}.`,
                });
                setFeedback(`Owner is now ${personById(ownerId).name}.`);
              }}
            >
              <div className="field">
                <label htmlFor="reassign-owner">Reassign owner</label>
                <select id="reassign-owner" value={ownerId} onChange={(event) => setOwnerId(event.target.value)}>
                  {PEOPLE.map((person) => (
                    <option key={person.id} value={person.id}>
                      {person.name}
                    </option>
                  ))}
                </select>
              </div>
              <button className="btn" type="submit">
                Save owner
              </button>
            </form>
          </div>
          <div className="panel stack">
            <h2>High-impact actions</h2>
            <p className="meta">These actions notify a wider group or remove the incident from the active list.</p>
            <div className="actions">
              <button className="btn" type="button" aria-haspopup="dialog" onClick={() => setDialog("escalate")}>
                Escalate to All-Hands
              </button>
              <button className="btn btn-danger" type="button" aria-haspopup="dialog" onClick={() => setDialog("archive")}>
                Close and archive incident
              </button>
            </div>
          </div>
        </section>
      </div>
      {dialog === "escalate" ? (
        <ConfirmDialog
          title="Escalate to All-Hands"
          body="This pages the full engineering channel and asks every service owner to join the bridge."
          confirmLabel="Escalate to All-Hands"
          onClose={() => setDialog(null)}
          onConfirm={() => {
            addTimeline(incident.id, { actorId: CURRENT_ACTOR_ID, kind: "escalation", body: "Escalated to all-hands. The engineering channel was paged." });
            setDialog(null);
            setFeedback("All-hands escalation posted.");
          }}
        />
      ) : null}
      {dialog === "archive" ? (
        <ConfirmDialog
          title="Close and archive incident"
          body="The incident leaves the active list. Timeline history stays available from this record until the session ends."
          confirmLabel="Close and archive incident"
          danger
          onClose={() => setDialog(null)}
          onConfirm={() => {
            updateIncident(incident.id, (current) => ({ ...current, status: "Resolved", archived: true }));
            addTimeline(incident.id, { actorId: CURRENT_ACTOR_ID, kind: "archive", body: "Closed and archived." });
            setDialog(null);
            onOpen("/");
          }}
        />
      ) : null}
    </>
  );
}

function OnCallPage() {
  const { shifts, overrides } = useRelay();
  const [service, setService] = useState<ServiceId>("payments-api");
  const [personId, setPersonId] = useState(PEOPLE[0]!.id);
  const [until, setUntil] = useState(() => defaultUntil());
  const [reason, setReason] = useState("");
  const [feedback, setFeedback] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  return (
    <>
      <div>
        <h1>On call</h1>
        <p className="lede">Current primary and secondary coverage for each service, plus the next scheduled handoff.</p>
      </div>
      {feedback ? (
        <p className="banner" role="status" id="oncall-feedback">
          {feedback}
        </p>
      ) : null}
      <div className="shift-list">
        {shifts.map((shift) => {
          const override = overrides.find((item) => item.service === shift.service);
          const primary = override ? personById(override.personId) : personById(shift.primaryId);
          return (
            <article className="panel" key={shift.service}>
              <h2>{shift.service}</h2>
              <p>
                Primary: <strong>{primary.name}</strong>
                {override ? " (temporary override)" : ""}
              </p>
              <p>Secondary: {personById(shift.secondaryId).name}</p>
              <p className="meta">
                Next handoff {formatWhen(shift.handoffAt)} UTC to {personById(shift.nextPrimaryId).name}
              </p>
            </article>
          );
        })}
      </div>
      <section className="panel">
        <h2>Add a temporary override</h2>
        <form
          className="stack"
          onSubmit={(event) => {
            event.preventDefault();
            const nextErrors: Record<string, string> = {};
            const untilMs = Date.parse(`${until.trim().replace(" ", "T")}:00Z`);
            if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(until.trim()) || Number.isNaN(untilMs)) {
              nextErrors.until = "Use UTC as YYYY-MM-DD HH:MM.";
            } else if (untilMs <= Date.now()) {
              nextErrors.until = "Choose an end time in the future.";
            }
            const shift = shifts.find((item) => item.service === service);
            const currentPrimary = overrides.find((item) => item.service === service)?.personId ?? shift?.primaryId;
            if (personId === currentPrimary) nextErrors.person = "Choose someone who is not already primary for this service.";
            if (reason.trim().length < 8) nextErrors.reason = "Give a reason of at least 8 characters.";
            setErrors(nextErrors);
            if (Object.keys(nextErrors).length > 0) {
              setFeedback("The override was not saved. Fix the fields marked below.");
              document.getElementById(nextErrors.until ? "override-until" : nextErrors.person ? "override-person" : "override-reason")?.focus();
              return;
            }
            addOverride({
              id: `ovr-${Date.now()}`,
              service,
              personId,
              until: new Date(`${until.trim().replace(" ", "T")}:00Z`).toISOString(),
              reason: reason.trim(),
            });
            setReason("");
            setErrors({});
            setFeedback(`${personById(personId).name} is covering ${service} until the override ends.`);
            document.getElementById("oncall-feedback")?.scrollIntoView({ block: "nearest" });
          }}
        >
          <div className="field">
            <label htmlFor="override-service">Service</label>
            <select id="override-service" value={service} onChange={(event) => setService(event.target.value as ServiceId)}>
              {SERVICES.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="override-person">Covering engineer</label>
            <select id="override-person" value={personId} aria-invalid={Boolean(errors.person)} onChange={(event) => setPersonId(event.target.value)}>
              {PEOPLE.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name}
                </option>
              ))}
            </select>
            {errors.person ? <span className="error">{errors.person}</span> : null}
          </div>
          <div className="field">
            <label htmlFor="override-until">Override ends</label>
            <input
              id="override-until"
              type="text"
              inputMode="numeric"
              placeholder="2027-01-01 08:00"
              value={until}
              aria-invalid={Boolean(errors.until)}
              onChange={(event) => setUntil(event.target.value)}
            />
            {errors.until ? <span className="error">{errors.until}</span> : <span className="hint">Use UTC as YYYY-MM-DD HH:MM.</span>}
          </div>
          <div className="field">
            <label htmlFor="override-reason">Reason</label>
            <input
              id="override-reason"
              value={reason}
              aria-invalid={Boolean(errors.reason)}
              onChange={(event) => setReason(event.target.value)}
            />
            {errors.reason ? <span className="error">{errors.reason}</span> : null}
          </div>
          <button className="btn" type="submit">
            Save override
          </button>
        </form>
      </section>
    </>
  );
}

function defaultUntil(): string {
  const date = new Date(Date.now() + 12 * 60 * 60 * 1000);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())} ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}`;
}

function CreatePage({ onOpen }: { onOpen: (href: string) => void }) {
  const { incidents } = useRelay();
  const [title, setTitle] = useState("");
  const [service, setService] = useState<ServiceId>("payments-api");
  const [severity, setSeverity] = useState<Severity>("SEV-3");
  const [ownerId, setOwnerId] = useState("maya");
  const [summary, setSummary] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState("");

  return (
    <>
      <nav className="crumb" aria-label="Breadcrumb">
        <a href="/" onClick={(event) => { event.preventDefault(); onOpen("/"); }}>
          Incidents
        </a>
        <span aria-hidden="true">/</span>
        <span>New incident</span>
      </nav>
      <div>
        <h1>New incident</h1>
        <p className="lede">Open a manual incident when monitoring has not already paged the owning service.</p>
      </div>
      {feedback ? (
        <p className="banner" role="alert" id="create-feedback">
          {feedback}
        </p>
      ) : null}
      <form
        className="panel stack"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          const nextErrors: Record<string, string> = {};
          if (title.trim().length < 8) nextErrors.title = "Use a title of at least 8 characters.";
          if (summary.trim().length < 20) nextErrors.summary = "Describe the impact in at least 20 characters.";
          setErrors(nextErrors);
          if (Object.keys(nextErrors).length > 0) {
            setFeedback("The incident was not created. Fix the fields marked below.");
            document.getElementById(nextErrors.title ? "new-title" : "new-summary")?.focus();
            return;
          }
          const id = nextIncidentId(incidents.map((incident) => incident.id));
          const startedAt = new Date().toISOString();
          createIncident({
            id,
            title: title.trim(),
            service,
            severity,
            status: "Triggered",
            ownerId,
            startedAt,
            summary: summary.trim(),
            archived: false,
            timeline: [
              {
                id: `t-${id}-1`,
                at: startedAt,
                actorId: ownerId,
                kind: "opened",
                body: "Incident created manually from the Relay console.",
              },
            ],
          });
          onOpen(`/incidents/${id}`);
        }}
      >
        <div className="field">
          <label htmlFor="new-title">Title</label>
          <input id="new-title" value={title} aria-invalid={Boolean(errors.title)} onChange={(event) => setTitle(event.target.value)} />
          {errors.title ? <span className="error">{errors.title}</span> : <span className="hint">Name the user-visible failure.</span>}
        </div>
        <div className="field">
          <label htmlFor="new-service">Affected service</label>
          <select id="new-service" value={service} onChange={(event) => setService(event.target.value as ServiceId)}>
            {SERVICES.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="new-severity">Severity</label>
          <select id="new-severity" value={severity} onChange={(event) => setSeverity(event.target.value as Severity)}>
            <option>SEV-1</option>
            <option>SEV-2</option>
            <option>SEV-3</option>
            <option>SEV-4</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="new-owner">Owner</label>
          <select id="new-owner" value={ownerId} onChange={(event) => setOwnerId(event.target.value)}>
            {PEOPLE.map((person) => (
              <option key={person.id} value={person.id}>
                {person.name}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="new-summary">Impact summary</label>
          <textarea id="new-summary" value={summary} aria-invalid={Boolean(errors.summary)} onChange={(event) => setSummary(event.target.value)} />
          {errors.summary ? <span className="error">{errors.summary}</span> : <span className="hint">Include who is affected and what is broken.</span>}
        </div>
        <button className="btn btn-primary" type="submit">
          Create incident
        </button>
      </form>
    </>
  );
}
