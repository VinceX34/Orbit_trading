"use client";

import Link from "next/link";
import { useDesk } from "@/components/desk-provider";
import { FlowList } from "@/components/flows-view";
import { LatestAnalysis } from "@/components/analysis-view";
import { OrbitArt } from "@/components/orbit-art";
import { Icon } from "@/components/orbit-icons";
import { PositionTable } from "@/components/positions-view";
import { PageTitle, Panel } from "@/components/ui";
import { ExchangeCards } from "@/components/wealth-view";
import { formatPct, formatUsdc, formatWhen } from "@/lib/format";

export function Dashboard() {
  const { state } = useDesk();
  const pnl = state?.dayPnlPct;
  const balance = formatUsdc(state?.wealth.eur ?? null);
  return (
    <>
      <PageTitle
        title="Dashboard"
        eyebrow="Portfolio overview"
        lede="Track your portfolio, exchange balances and desk activity."
        aside={state ? (
          <p className="surface flex items-center gap-2 px-3 py-2 text-xs text-muted">
            <Icon name="clock" size={16} />
            {state.asOf ? `Last round: ${formatWhen(state.asOf)} · Amsterdam` : "No round yet"}
          </p>
        ) : null}
      />
      {state ? (
        <>
          <section className="portfolio-hero" aria-labelledby="portfolio-balance-title">
            <OrbitArt />
            <div className="min-w-0">
              <h2 id="portfolio-balance-title" className="mb-1.5 flex items-center gap-2"><Icon name="wallet" size={17} /> Portfolio balance</h2>
              <p className="portfolio-value"><span>{balance === "—" ? balance : `€${balance}`}</span><small>EUR</small></p>
              <dl className="portfolio-stats">
                <div><dt>Total in USDC</dt><dd>{formatUsdc(state.wealth.usdc)}</dd></div>
                <div><dt title="Since midnight in Amsterdam">Orbit P&amp;L today</dt><dd className={pnl && pnl > 0 ? "positive" : pnl && pnl < 0 ? "negative" : undefined}>{formatPct(state.dayPnlPct)}</dd></div>
                <div><dt>Open positions</dt><dd>{state.positions.length}</dd></div>
              </dl>
            </div>
          </section>
          <section aria-labelledby="dashboard-exchanges">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h2 id="dashboard-exchanges" className="text-xl font-semibold tracking-tight">Exchanges</h2>
                <p className="mt-0.5 text-sm text-muted">Balances and valuation sources across your accounts.</p>
              </div>
              <Link href="/positions" className="inline-link">View account holdings <Icon name="arrow" size={15} /></Link>
            </div>
            <ExchangeCards wealth={state.wealth} />
          </section>
          <div className="dashboard-activity">
            <Panel title="Open positions" href="/positions" linkLabel="All positions" icon="layers">
              <PositionTable positions={state.positions} />
              <p className="mt-3 text-xs text-muted">{state.resting.length ? `${state.resting.length} resting ${state.resting.length === 1 ? "order" : "orders"}` : "No resting orders"}</p>
            </Panel>
            <Panel title="Latest analysis" href="/analysis" linkLabel="Analysis history" icon="activity">
              <LatestAnalysis />
            </Panel>
          </div>
          <Panel title="Flows" href="/flows" linkLabel="Manage flows" icon="flows">
            <FlowList compact />
          </Panel>
        </>
      ) : <p role="status" className="surface p-5 text-sm text-muted">Loading the desk…</p>}
    </>
  );
}
