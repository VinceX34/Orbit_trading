"use client";

import Link from "next/link";
import { useState } from "react";
import { useDesk } from "@/components/desk-provider";
import { ExchangeLink } from "@/components/flows-view";
import { ExchangeMark } from "@/components/orbit-icons";
import { DataTable, Empty, PageTitle, Panel, Pill, sideClass } from "@/components/ui";
import { analysisHref, analysisLabel, formatPct, formatPrice, formatR, formatWhen } from "@/lib/format";
import type { Decision } from "@/lib/types";

function analysisOf(analyses: Decision[], id: string | null) {
  if (!id) return null;
  return analyses.find((item) => item.executionId === id) ?? null;
}

export function TradesPage() {
  const { state } = useDesk();
  const [status, setStatus] = useState("all");
  if (!state) return <p className="text-sm text-muted">Loading the desk…</p>;
  const shown = state.trades.filter((trade) => status === "all" || trade.status === status);
  return (
    <>
      <PageTitle title="Trade Log" eyebrow="Activity" lede="Review fills and follow their links to the analysis rounds that opened and closed them." />
      <Panel title="Trade history" icon="trades">
        {state.trades.length ? (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted" role="status">{shown.length} of {state.trades.length} trades</p>
            <div className="flex items-center gap-2 text-sm text-muted">
              <label htmlFor="trade-status">Status</label>
              <select id="trade-status" className="desk-field" value={status} onChange={(event) => setStatus(event.target.value)}>
                <option value="all">All statuses</option>
                <option value="open">Open</option>
                <option value="closed">Closed</option>
              </select>
            </div>
          </div>
        ) : null}
        {shown.length === 0 ? (
          <Empty>{state.trades.length ? "No trades with this status." : "No trades yet."}</Empty>
        ) : (
          <DataTable label="Trade history">
            <thead>
              <tr>
                <th scope="col">Trade</th>
                <th scope="col">Opened</th>
                <th scope="col">Asset</th>
                <th scope="col">Side</th>
                <th scope="col">Status</th>
                <th scope="col" className="text-right">Entry</th>
                <th scope="col" className="text-right">Exit</th>
                <th scope="col" className="text-right">Net</th>
                <th scope="col" className="text-right">R</th>
                <th scope="col">How</th>
                <th scope="col">Analysis</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((trade) => {
                const opened = analysisOf(state.analyses, trade.openAnalysisId);
                const closed = analysisOf(state.analyses, trade.closeAnalysisId);
                return (
                  <tr key={trade.id}>
                    <th scope="row" className="font-mono text-xs font-medium">#{trade.tradeNo}</th>
                    <td className="text-muted">{formatWhen(trade.openedAt)}</td>
                    <td className="font-semibold">{trade.symbol}</td>
                    <td className={`capitalize ${sideClass(trade.side)}`}>{trade.side}</td>
                    <td><Pill dot tone={trade.status === "open" ? "accent" : "neutral"}><span className="capitalize">{trade.status}</span></Pill></td>
                    <td className="text-right">{formatPrice(trade.entry)}</td>
                    <td className="text-right">{formatPrice(trade.exit)}</td>
                    <td className={`text-right ${trade.netPct !== null && trade.netPct > 0 ? "text-up" : trade.netPct !== null && trade.netPct < 0 ? "text-down" : ""}`}>{formatPct(trade.netPct)}</td>
                    <td className="text-right">{formatR(trade.r)}</td>
                    <td className="text-muted">{trade.how || "—"}</td>
                    <td className="font-mono text-xs">
                      {opened ? (
                        <Link href={analysisHref(opened.analysisNo, opened.executionId)} className="text-link">
                          {analysisLabel(opened.analysisNo)}
                        </Link>
                      ) : (
                        "—"
                      )}
                      {closed && closed.executionId !== opened?.executionId ? (
                        <>
                          {" → "}
                          <Link href={analysisHref(closed.analysisNo, closed.executionId)} className="text-link">
                            {analysisLabel(closed.analysisNo)}
                          </Link>
                        </>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </DataTable>
        )}
      </Panel>
      <div className="mt-5">
        <Panel title="Exchange routing" icon="flows">
          <p className="text-sm leading-6 text-muted">Each flow is linked to one exchange. The choice is saved on that flow.</p>
          {state.flows.length ? (
            <ul className="mt-3 grid gap-3 xl:grid-cols-2">
              {state.flows.map((flow) => (
                <li key={flow.id} className="rounded-xl border border-line p-3">
                  <div className="flex items-center gap-2.5">
                    <ExchangeMark id={flow.exchangeId} />
                    <p className="text-sm font-semibold">{flow.name}</p>
                  </div>
                  <ExchangeLink
                    key={`${flow.id}-${flow.exchangeId}`}
                    flowId={flow.id}
                    value={flow.exchangeId}
                    disabled={!state.configured}
                    hint={flow.kind === "alert" ? "TradingView sends the order to this exchange." : "Saved on this flow. Orbit orders stay on the Kraken workflow."}
                  />
                </li>
              ))}
            </ul>
          ) : <div className="mt-3"><Empty>No flows yet.</Empty></div>}
        </Panel>
      </div>
    </>
  );
}
