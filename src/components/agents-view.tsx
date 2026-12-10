"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { PageTitle, Panel, Pill, Empty } from "@/components/ui";
import { Icon } from "@/components/orbit-icons";

type Source = "chatgpt" | "claude" | "manual";
type Status = "in_progress" | "completed" | "failed" | "no_update" | "unknown";
type Task = {
  id: string; title: string; project: string; source: Source; enabled: boolean; status: Status;
  summary: string; schedule: string; rawSchedule: string; prompt: string; next: string | null;
  last: string | null; result: string | null; truncated: boolean; attention: boolean; url: string | null;
};
type Overview = { demo?: boolean; tasks: Task[]; observed: { chatgpt: string | null; claude: string | null } };
const sources = { chatgpt: "ChatGPT", claude: "Claude", manual: "Handmatig" };
const statuses = { in_progress: "Bezig bij meting", completed: "Afgerond", failed: "Mislukt", no_update: "Geen update", unknown: "Nog geen status" };
const formatter = new Intl.DateTimeFormat("nl-NL", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Amsterdam" });

function date(value: string | null) {
  return value && Number.isFinite(Date.parse(value)) ? formatter.format(new Date(value)) : "Onbekend";
}

function TaskItem({ task }: { task: Task }) {
  const label = task.source === "manual" ? "Handmatige stap" : !task.enabled ? "Uitgeschakeld" : statuses[task.status];
  const tone = task.enabled && task.source !== "manual" && task.status === "failed" ? "negative" :
    task.enabled && task.status === "completed" ? "positive" : "neutral";
  return (
    <details className="agent-task">
      <summary>
        <span className="agent-task-title">{task.title}<small>{sources[task.source]} · {task.schedule}</small></span>
        <Pill dot tone={tone}>{label}</Pill><Icon name="chevron" size={16} />
      </summary>
      <div className="agent-detail">
        {task.summary && <p>{task.summary}</p>}
        {task.source !== "manual" && <dl className="agent-times">
          <div><dt>Laatste uitvoering</dt><dd>{date(task.last)}</dd></div>
          <div><dt>Volgende uitvoering</dt><dd>{date(task.next)}</dd></div>
        </dl>}
        {task.attention && <Pill tone="negative">Actie nodig</Pill>}
        <h3>Instructies</h3><p className="agent-copy">{task.prompt || "Geen instructies beschikbaar."}</p>
        {task.rawSchedule && <details><summary>Oorspronkelijke planning</summary><pre>{task.rawSchedule}</pre></details>}
        {task.source !== "manual" && <><h3>Laatste resultaat</h3><p className="agent-copy">{task.result || "Geen resultaattekst beschikbaar."}</p>
          {task.truncated && <small>De bron heeft dit resultaat ingekort.</small>}</>}
        {task.url?.startsWith("https://") && <a className="inline-link" href={task.url} target="_blank" rel="noopener noreferrer">Open in {sources[task.source]} <Icon name="arrow" size={14} /></a>}
      </div>
    </details>
  );
}

export function AgentsView() {
  const router = useRouter();
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(true);
  const [view, setView] = useState<"cards" | "list">("cards");
  const [query, setQuery] = useState("");
  const [project, setProject] = useState("");
  const [filter, setFilter] = useState("all");
  const pending = useRef<AbortController | null>(null);

  const reload = useCallback(async () => {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    try {
      const response = await fetch("/api/agents", { cache: "no-store", signal: controller.signal });
      if (response.status === 401) { setData(null); router.replace("/login?next=/agents"); return; }
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Taken ophalen mislukt.");
      setData(result);
      setError("");
    } catch (problem) {
      if (!controller.signal.aborted) setError(problem instanceof Error ? problem.message : "Taken ophalen mislukt.");
    } finally {
      if (pending.current === controller) { pending.current = null; setBusy(false); }
    }
  }, [router]);

  useEffect(() => {
    const refreshVisible = () => { if (!document.hidden) void reload(); };
    const initial = window.setTimeout(refreshVisible, 0);
    const interval = window.setInterval(refreshVisible, 60000);
    document.addEventListener("visibilitychange", refreshVisible);
    return () => {
      clearTimeout(initial); clearInterval(interval);
      document.removeEventListener("visibilitychange", refreshVisible);
      pending.current?.abort(); pending.current = null;
    };
  }, [reload]);

  const tasks = data?.tasks ?? [];
  const projects = [...new Set(tasks.map(task => task.project))].sort();
  const search = query.trim().toLocaleLowerCase("nl");
  const visible = tasks.filter(task =>
    (!project || task.project === project) &&
    (!search || [task.title, task.summary, task.project, sources[task.source]].join(" ").toLocaleLowerCase("nl").includes(search)) &&
    (filter === "all" || (filter === "manual" ? task.source === "manual" :
      filter === "attention" ? task.attention || task.status === "failed" :
      task.source !== "manual" && task.enabled === (filter === "enabled")))
  );

  return <div lang="nl">
    <PageTitle title="Agents" aside={<button type="button" className="desk-button" disabled={busy} onClick={() => void reload()}>{busy ? "Ophalen…" : "Herladen"}</button>} />
    {data?.demo && <p className="desk-message">Voorbeeldweergave met testtaken</p>}
    {error && <p className="desk-message desk-message-error" role="alert">{error} {data && "Je ziet de laatst opgehaalde taken."}</p>}
    {data && <div className="agent-stats">
      {[["Ingeschakeld", tasks.filter(t => t.enabled && t.source !== "manual").length],
        ["Bezig bij meting", tasks.filter(t => t.status === "in_progress").length],
        ["Handmatige stappen", tasks.filter(t => t.source === "manual").length]].map(([label, amount]) =>
          <div className="surface" key={label}><span>{label}</span><strong>{amount}</strong></div>)}
    </div>}
    <Panel title="Takenoverzicht" icon="layers">
      <div className="agent-filters">
        <input aria-label="Zoek een taak" className="desk-field" type="search" placeholder="Zoek een taak…" value={query} onChange={e => setQuery(e.target.value)} />
        <select aria-label="Project" className="desk-field" value={project} onChange={e => setProject(e.target.value)}><option value="">Alle projecten</option>{projects.map(p => <option key={p}>{p}</option>)}</select>
        <select aria-label="Taakstatus" className="desk-field" value={filter} onChange={e => setFilter(e.target.value)}>
          <option value="all">Alle taken</option><option value="enabled">Ingeschakeld</option><option value="disabled">Uitgeschakeld</option><option value="attention">Actie nodig of mislukt</option><option value="manual">Handmatig</option>
        </select>
        <div className="agent-view-switch" role="group" aria-label="Weergave">
          <button type="button" aria-pressed={view === "cards"} onClick={() => setView("cards")}>Kaarten</button>
          <button type="button" aria-pressed={view === "list"} onClick={() => setView("list")}>Lijst</button>
        </div>
      </div>
      {!data && busy && <p role="status">Taken ophalen…</p>}
      {data && !visible.length && <Empty>{tasks.length ? "Geen taken voor deze selectie." : "Er zijn nog geen taken beschikbaar."}</Empty>}
      {projects.map(p => {
        const group = visible.filter(t => t.project === p);
        return group.length > 0 && <section key={p} className="agent-group"><h3>{p} <span>{group.length}</span></h3><div className={view === "cards" ? "agent-cards" : "agent-list"}>{group.map(task => <TaskItem key={task.id} task={task} />)}</div></section>;
      })}
      {data && <footer className="agent-measurements">Laatste meting (Amsterdam) · ChatGPT {date(data.observed.chatgpt)} · Claude {date(data.observed.claude)}</footer>}
    </Panel>
  </div>;
}
