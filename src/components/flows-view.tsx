"use client";

import { useId, useState } from "react";
import { useDesk } from "@/components/desk-provider";
import { ExchangeMark } from "@/components/orbit-icons";
import { Empty, PageTitle, Pill, Switch } from "@/components/ui";
import { positionLimit } from "@/lib/flow-limit";
import { exchanges } from "@/lib/flows";
import type { FlowState } from "@/lib/types";

export function ExchangeLink({ flowId, value, disabled, kind }: { flowId: string; value: string; disabled: boolean; kind: FlowState["kind"] }) {
  const { setExchange, busyFlow } = useDesk();
  const fieldId = useId();
  const noteId = `${fieldId}-note`;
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
      <label className="text-xs text-muted" htmlFor={fieldId}>
        Exchange
      </label>
      <select
        id={fieldId}
        aria-describedby={noteId}
        value={draft}
        disabled={disabled}
        onChange={(event) => setDraft(event.target.value)}
        className="desk-field"
      >
        {exchanges.map((exchange) => (
          <option key={exchange.id} value={exchange.id}>
            {exchange.name}
          </option>
        ))}
      </select>
      <button type="submit" disabled={disabled || busyFlow === flowId || !ready} className="desk-button">
        Save
      </button>
      <span id={noteId} className="basis-full text-xs leading-5 text-muted">
        {kind === "alert" ? "TradingView sends orders to the saved exchange." : "Orbit orders stay on the Kraken workflow."}
      </span>
    </form>
  );
}

function alertSizing(flow: FlowState): string {
  return `Buys spend ${flow.openPct}% of total wealth. Sells close ${flow.closePct}% of the coin.`;
}

function flowStatus(flow: FlowState, compact?: boolean): string {
  if (flow.kind === "alert") {
    const gate = flow.published === null ? "Not connected yet. TradingView requires an active flow." : flow.published ? "TradingView can call the webhook." : "Enable this flow to let TradingView call the webhook.";
    return compact ? `${gate} Linked to ${flow.exchangeName}. ${alertSizing(flow)}` : gate;
  }
  const gate = flow.published === null ? "Not connected yet." : flow.published ? "The next hourly round will run." : "The next hourly round will not run.";
  return compact ? `${gate} Linked to ${flow.exchangeName}. At most ${flow.maxPositions} open.` : gate;
}

function AlertNote({ flow }: { flow: FlowState }) {
  const message = '{"token":"<TRADINGVIEW_WEBHOOK_TOKEN>","symbol":"{{ticker}}","side":"{{strategy.order.action}}"}';
  return (
    <div className="mt-4 space-y-2 rounded-xl border border-line bg-bg p-3 text-xs leading-5 text-muted">
      <p>
        {alertSizing(flow)} Change these percentages in Settings. A sell can add <span className="font-mono">&quot;closePct&quot;: 50</span> to close half on that alert.
      </p>
      {flow.webhookUrl ? <p className="break-all font-mono text-text">{flow.webhookUrl}</p> : null}
      <p className="break-all font-mono">{message}</p>
      {flow.webhookTokenSet ? null : <p>Add TRADINGVIEW_WEBHOOK_TOKEN in the environment. Put that same value in the message. It is not shown here.</p>}
      <p>Shorts stay on Orbit.</p>
    </div>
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
        className="desk-field w-17 font-mono"
      />
      <button type="submit" disabled={disabled || busyFlow === flowId || !ready} className="desk-button">
        Save
      </button>
      <span className="basis-full text-xs leading-5 text-muted">Resting orders count. The model reads this same number.</span>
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
  if (!grouped.length) return <Empty>No flows yet.</Empty>;
  return (
    <div className={compact ? "grid items-start gap-3 xl:grid-cols-2" : "space-y-6"}>
      {grouped.map(({ exchange, flows }) => (
        <section key={exchange.id}>
          {compact ? null : (
            <div className="mb-3 flex items-center gap-2.5">
              <ExchangeMark id={exchange.id} />
              <div>
                <h2 className="font-semibold">{exchange.name}</h2>
                <p className="text-xs text-muted">{exchange.quote} quote</p>
              </div>
            </div>
          )}
          <ul className="space-y-3">
            {flows.map((flow) => {
              const on = Boolean(flow.published);
              const busy = busyFlow === flow.id;
              return (
                <li key={flow.id} className={`${compact ? "rounded-xl border border-line" : "surface"} p-4`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold">{flow.name}</h3>
                      <Pill>{flow.engine}</Pill>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Pill tone={on ? "positive" : "neutral"} dot>{flow.published === null ? "Unknown" : on ? "On" : "Off"}</Pill>
                      <Switch on={on} disabled={!state.configured || busy || flow.published === null} label={flow.name} onClick={() => void setFlow(flow.id, !on)} />
                    </div>
                  </div>
                  {flow.kind === "orbit" ? <p className="mt-2 text-sm leading-6 text-muted">{flow.summary}</p> : null}
                  <p className={`${flow.kind === "orbit" ? "mt-1" : "mt-2"} text-xs leading-5 text-muted`}>{flowStatus(flow, compact)}</p>
                  <ExchangeLink
                    key={`${flow.id}-${flow.exchangeId}`}
                    flowId={flow.id}
                    value={flow.exchangeId}
                    disabled={!state.configured || busy}
                    kind={flow.kind}
                  />
                  {compact || flow.kind === "alert" ? null : <OpenLimit key={`${flow.id}-${flow.maxPositions}`} flowId={flow.id} value={flow.maxPositions} disabled={!state.configured || busy} />}
                  {compact || flow.kind !== "alert" ? null : <AlertNote flow={flow} />}
                  {compact || flow.kind !== "orbit" ? null : (
                    <button
                      type="button"
                      disabled={!state.configured || busy}
                      onClick={() => void runFlow(flow.id)}
                      className="desk-button mt-3"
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
      <PageTitle title="Flows" eyebrow="Automation" />
      <FlowList />
    </>
  );
}
