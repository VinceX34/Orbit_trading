"use client";

import Link from "next/link";
import { useState } from "react";
import { useDesk } from "@/components/desk-provider";
import { ExchangeLink } from "@/components/flows-view";
import { ExchangeMark } from "@/components/orbit-icons";
import { ThemeControl } from "@/components/theme-control";
import { Empty, PageTitle, Panel, Pill } from "@/components/ui";
import { parsePercent } from "@/lib/percents";

function PercentFields({ exchangeId, openPct, closePct, disabled }: { exchangeId: string; openPct: number; closePct: number; disabled: boolean }) {
  const { setPercents, busyFlow } = useDesk();
  const [openDraft, setOpenDraft] = useState(String(openPct));
  const [closeDraft, setCloseDraft] = useState(String(closePct));
  const openValue = parsePercent(openDraft);
  const closeValue = parsePercent(closeDraft);
  const ready = openValue !== null && closeValue !== null && (openValue !== openPct || closeValue !== closePct);
  const busy = busyFlow === `pct-${exchangeId}`;
  return (
    <form
      className="mt-3 flex flex-wrap items-end gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (openValue !== null && closeValue !== null && ready) void setPercents(exchangeId, openValue, closeValue);
      }}
    >
      <label className="grid gap-1 text-xs text-muted" htmlFor={`open-pct-${exchangeId}`}>
        Open %
        <input id={`open-pct-${exchangeId}`} type="number" min={1} max={100} step={1} value={openDraft} disabled={disabled} onChange={(event) => setOpenDraft(event.target.value)} className="desk-field w-17 font-mono" />
      </label>
      <label className="grid gap-1 text-xs text-muted" htmlFor={`close-pct-${exchangeId}`}>
        Close %
        <input id={`close-pct-${exchangeId}`} type="number" min={1} max={100} step={1} value={closeDraft} disabled={disabled} onChange={(event) => setCloseDraft(event.target.value)} className="desk-field w-17 font-mono" />
      </label>
      <button type="submit" disabled={disabled || busy || !ready} className="desk-button">
        Save
      </button>
    </form>
  );
}

export function SettingsPage() {
  const { state } = useDesk();
  const alerts = state?.flows.filter((flow) => flow.kind === "alert") ?? [];

  return (
    <>
      <PageTitle title="Settings" eyebrow="Preferences" lede="Set your desk theme, TradingView routing and sizing per exchange." />
      <div className="mb-4 grid items-start gap-4 xl:grid-cols-2">
        <Panel title="Appearance" icon="sun">
          <p className="mb-3 text-sm leading-6 text-muted">Follow your device’s theme or choose Light or Dark. Your choice is saved in this browser.</p>
          <ThemeControl />
        </Panel>
        <Panel title="TradingView alerts" icon="activity">
          <p className="text-sm leading-6 text-muted">Alerts send orders to the exchange saved on their flow.</p>
          {state ? (
            alerts.length ? (
              <ul className="mt-3 space-y-3">
                {alerts.map((flow) => (
                  <li key={flow.id} className="rounded-xl border border-line p-3">
                    <p className="text-sm font-semibold">{flow.name}</p>
                    <ExchangeLink key={`${flow.id}-${flow.exchangeId}`} flowId={flow.id} value={flow.exchangeId} disabled={!state.configured} hint="Saved on this flow." />
                  </li>
                ))}
              </ul>
            ) : <div className="mt-3"><Empty>No alert flows yet.</Empty></div>
          ) : <p role="status" className="mt-3 text-sm text-muted">Loading the desk…</p>}
        </Panel>
      </div>
      <Panel title="Exchanges" icon="wallet">
        <p className="text-sm leading-6 text-muted">
          Open is the share of total wealth a TradingView buy spends. Close is the share of the coin a sell closes. Orbit keeps its own sizing.
        </p>
        <ul className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {(state?.exchanges || []).map((exchange) => {
            const attached = (state?.flows || []).filter((flow) => flow.exchangeId === exchange.id);
            return (
              <li key={exchange.id} className="min-w-0 rounded-xl border border-line p-3">
                <div className="flex items-center gap-2.5">
                  <ExchangeMark id={exchange.id} />
                  <div>
                    <h3 className="text-sm font-semibold">{exchange.name}</h3>
                    <Pill>{exchange.quote} quote</Pill>
                  </div>
                </div>
                <p className="mt-1 text-xs text-muted">
                  {attached.length ? attached.map((flow) => (flow.kind === "alert" ? flow.name : `${flow.name}, at most ${flow.maxPositions} open`)).join(", ") : "No flow yet"}
                  {" · "}
                  <Link href="/flows" className="text-link">
                    Flows
                  </Link>
                </p>
                <PercentFields key={`${exchange.id}-${exchange.openPct}-${exchange.closePct}`} exchangeId={exchange.id} openPct={exchange.openPct} closePct={exchange.closePct} disabled={!state?.configured} />
              </li>
            );
          })}
        </ul>
      </Panel>
    </>
  );
}
