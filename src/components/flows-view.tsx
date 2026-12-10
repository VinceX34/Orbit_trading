"use client";

import { useState } from "react";
import { useDesk } from "@/components/desk-provider";
import { PageTitle, Switch } from "@/components/ui";
import { positionLimit } from "@/lib/flow-limit";
import { exchanges } from "@/lib/flows";

function ExchangeLink({ flowId, value, disabled }: { flowId: string; value: string; disabled: boolean }) {
  const { setExchange, busyFlow } = useDesk();
  const [draft, setDraft] = useState(value);
  const ready = draft !== value && exchanges.some((exchange) => exchange.id === draft);
  return (
    <form
      className="mt-3 flex flex-wrap items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (ready) void setExchange(flowId, draft);
      }}
    >
      <label className="text-xs text-muted" htmlFor={`exchange-${flowId}`}>
        Exchange
      </label>
      <select
        id={`exchange-${flowId}`}
        value={draft}
        disabled={disabled}
        onChange={(event) => setDraft(event.target.value)}
        className="rounded-md border border-line bg-bg px-2 py-1 text-sm"
      >
        {exchanges.map((exchange) => (
          <option key={exchange.id} value={exchange.id}>
            {exchange.name}
          </option>
        ))}
      </select>
      <button type="submit" disabled={disabled || busyFlow === flowId || !ready} className="rounded-md border border-line px-3 py-1.5 text-sm hover:bg-sunken disabled:opacity-40">
        Save
      </button>
      <span className="text-xs text-muted">Saved for this flow. Orbit orders stay on the Kraken workflow.</span>
    </form>
  );
}

function OpenLimit({ flowId, value, disabled }: { flowId: string; value: number; disabled: boolean }) {
  const { setLimit, busyFlow } = useDesk();
  const [draft, setDraft] = useState(String(value));
  const parsed = Number(draft);
  const ready = Number.isInteger(parsed) && parsed >= positionLimit.min && parsed <= positionLimit.max && parsed !== value;
  return (
    <form
      className="mt-3 flex flex-wrap items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (ready) void setLimit(flowId, parsed);
      }}
    >
      <label className="text-xs text-muted" htmlFor={`open-${flowId}`}>
        Open at once
      </label>
      <input
        id={`open-${flowId}`}
        type="number"
        min={positionLimit.min}
        max={positionLimit.max}
        step={1}
        value={draft}
        disabled={disabled}
        onChange={(event) => setDraft(event.target.value)}
        className="w-16 rounded-md border border-line bg-bg px-2 py-1 font-mono text-sm"
      />
      <button type="submit" disabled={disabled || busyFlow === flowId || !ready} className="rounded-md border border-line px-3 py-1.5 text-sm hover:bg-sunken disabled:opacity-40">
        Save
      </button>
      <span className="text-xs text-muted">Resting orders count. The model reads this same number.</span>
    </form>
  );
}

export function FlowList({ compact }: { compact?: boolean }) {
  const { state, busyFlow, setFlow, runFlow } = useDesk();
  if (!state) return <p className="text-sm text-muted">Loading the desk…</p>;
  const grouped = state.exchanges
    .map((exchange) => ({
      exchange,
      flows: state.flows.filter((flow) => flow.exchangeId === exchange.id),
    }))
    .filter((group) => group.flows.length > 0);
  return (
    <div className="space-y-6">
      {grouped.map(({ exchange, flows }) => (
        <section key={exchange.id}>
          {compact ? null : (
            <h2 className="mb-2 text-xs uppercase tracking-wide text-muted">
              {exchange.name} · {exchange.quote}
            </h2>
          )}
          <ul className="space-y-3">
            {flows.map((flow) => {
              const on = Boolean(flow.published);
              const busy = busyFlow === flow.id;
              return (
                <li key={flow.id} className="rounded-lg border border-line bg-elev px-4 py-3">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-sm font-medium">
                        {flow.name} <span className="font-normal text-muted">· {flow.engine}</span>
                      </p>
                      <p className="mt-1 text-sm leading-6 text-muted">{flow.summary}</p>
                      <p className="mt-1 text-xs text-muted">
                        {flow.published === null ? "Not connected yet." : on ? "On. The next hour runs." : "Off. The next hour does not run."}
                        {compact ? ` Linked to ${flow.exchangeName}. At most ${flow.maxPositions} open.` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-muted">{flow.published === null ? "Unknown" : on ? "On" : "Off"}</span>
                      <Switch on={on} disabled={!state.configured || busy || flow.published === null} label={`${flow.name} ${on ? "on" : "off"}`} onClick={() => void setFlow(flow.id, !on)} />
                    </div>
                  </div>
                  {compact ? null : <ExchangeLink key={`${flow.id}-${flow.exchangeId}`} flowId={flow.id} value={flow.exchangeId} disabled={!state.configured || busy} />}
                  {compact ? null : <OpenLimit key={`${flow.id}-${flow.maxPositions}`} flowId={flow.id} value={flow.maxPositions} disabled={!state.configured || busy} />}
                  {compact ? null : (
                    <button
                      type="button"
                      disabled={!state.configured || busy}
                      onClick={() => void runFlow(flow.id)}
                      className="mt-3 rounded-md border border-line px-3 py-1.5 text-sm hover:bg-sunken disabled:opacity-40"
                    >
                      {busy ? "Wait" : "Run now"}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

export function FlowsPage() {
  return (
    <>
      <PageTitle
        title="Flows"
        lede="A flow is an n8n workflow linked to one exchange. Pick the exchange on the flow. That choice does not change where Orbit already sends its orders. Each flow still has its own switch and its own open-position limit."
      />
      <FlowList />
    </>
  );
}
