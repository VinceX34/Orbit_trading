"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { useDesk } from "@/components/desk-provider";
import { ExchangeLink } from "@/components/flows-view";
import { PageTitle } from "@/components/ui";
import { applyTheme, currentTheme, type ThemeChoice } from "@/lib/theme";
import { parsePercent } from "@/lib/percents";

const choices: { id: ThemeChoice; label: string }[] = [
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
  { id: "system", label: "System" },
];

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
      className="mt-3 flex flex-wrap items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (openValue !== null && closeValue !== null && ready) void setPercents(exchangeId, openValue, closeValue);
      }}
    >
      <label className="text-xs text-muted" htmlFor={`open-pct-${exchangeId}`}>
        Open %
      </label>
      <input id={`open-pct-${exchangeId}`} type="number" min={1} max={100} step={1} value={openDraft} disabled={disabled} onChange={(event) => setOpenDraft(event.target.value)} className="w-16 rounded-md border border-line bg-bg px-2 py-1 font-mono text-sm" />
      <label className="text-xs text-muted" htmlFor={`close-pct-${exchangeId}`}>
        Close %
      </label>
      <input id={`close-pct-${exchangeId}`} type="number" min={1} max={100} step={1} value={closeDraft} disabled={disabled} onChange={(event) => setCloseDraft(event.target.value)} className="w-16 rounded-md border border-line bg-bg px-2 py-1 font-mono text-sm" />
      <button type="submit" disabled={disabled || busy || !ready} className="rounded-md border border-line px-3 py-1.5 text-sm hover:bg-sunken disabled:opacity-40">
        Save
      </button>
    </form>
  );
}

function subscribeTheme(onChange: () => void) {
  window.addEventListener("orbit-theme", onChange);
  return () => window.removeEventListener("orbit-theme", onChange);
}

export function SettingsPage() {
  const { state } = useDesk();
  const theme = useSyncExternalStore(subscribeTheme, currentTheme, () => "system" as ThemeChoice);

  return (
    <>
      <PageTitle title="Settings" lede="Appearance is saved in this browser. Exchanges and flows are the shape of the desk." />
      <section className="rounded-lg border border-line bg-elev p-4">
        <h2 className="text-sm font-medium">Appearance</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {choices.map((choice) => (
            <button
              key={choice.id}
              type="button"
              onClick={() => applyTheme(choice.id)}
              className={`rounded-md border px-3 py-1.5 text-sm ${theme === choice.id ? "border-text bg-sunken" : "border-line hover:bg-sunken"}`}
            >
              {choice.label}
            </button>
          ))}
        </div>
      </section>
      <section className="mt-4 rounded-lg border border-line bg-elev p-4">
        <h2 className="text-sm font-medium">Alerts</h2>
        <p className="mt-1 text-sm leading-6 text-muted">TradingView hangs on the exchange saved on that flow. Kraken, Bitvavo or OKX. The open and close percents below belong to the exchange.</p>
        <ul className="mt-2">
          {(state?.flows || [])
            .filter((flow) => flow.kind === "alert")
            .map((flow) => (
              <li key={flow.id}>
                <ExchangeLink key={`${flow.id}-${flow.exchangeId}`} flowId={flow.id} value={flow.exchangeId} disabled={!state?.configured} hint="TradingView sends the order to this exchange. Saved on this flow." />
              </li>
            ))}
        </ul>
      </section>
      <section className="mt-4 rounded-lg border border-line bg-elev p-4">
        <h2 className="text-sm font-medium">Exchanges</h2>
        <p className="mt-1 text-sm leading-6 text-muted">
          Kraken, Bitvavo and OKX are the accounts. Open is the percent of total wealth a TradingView buy spends. Close is the percent of that coin a sell closes. Orbit keeps its own sizing.
        </p>
        <ul className="mt-4 space-y-3">
          {(state?.exchanges || []).map((exchange) => {
            const attached = (state?.flows || []).filter((flow) => flow.exchangeId === exchange.id);
            return (
              <li key={exchange.id} className="rounded-md border border-line px-3 py-3">
                <p className="text-sm font-medium">
                  {exchange.name} <span className="font-normal text-muted">· {exchange.quote}</span>
                </p>
                <p className="mt-1 text-xs text-muted">
                  {attached.length ? attached.map((flow) => (flow.kind === "alert" ? flow.name : `${flow.name}, at most ${flow.maxPositions} open`)).join(", ") : "No flow yet"}
                  {" · "}
                  <Link href="/flows" className="text-accent hover:underline">
                    Flows
                  </Link>
                </p>
                <PercentFields key={`${exchange.id}-${exchange.openPct}-${exchange.closePct}`} exchangeId={exchange.id} openPct={exchange.openPct} closePct={exchange.closePct} disabled={!state?.configured} />
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}
