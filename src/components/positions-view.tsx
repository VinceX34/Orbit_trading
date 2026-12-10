"use client";

import Link from "next/link";
import { useDesk } from "@/components/desk-provider";
import { ExchangeMark } from "@/components/orbit-icons";
import { DataTable, Empty, PageTitle, Panel, Pill, sideClass } from "@/components/ui";
import { BrokerSource, WealthTable } from "@/components/wealth-view";
import { analysisHref, analysisLabel, formatAmount, formatPct, formatPrice, formatR, formatUsdc, formatWhen } from "@/lib/format";
import { setupLabel } from "@/lib/labels";
import type { Decision, Holding, PositionView, RestingOrder } from "@/lib/types";

function analysisOf(analyses: Decision[], id: string | null) {
  if (!id) return null;
  return analyses.find((item) => item.executionId === id) ?? null;
}

export function PositionTable({ positions }: { positions: PositionView[] }) {
  const rows = positions.slice(0, 4);
  if (!rows.length) return <Empty>No open positions.</Empty>;
  return (
    <DataTable label="Open positions preview">
      <thead>
        <tr>
          <th scope="col">Asset</th>
          <th scope="col">Side</th>
          <th scope="col" className="text-right">P&amp;L</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((position) => (
          <tr key={position.tradeId}>
            <th scope="row" className="font-semibold">{position.symbol}{position.tradeNo ? <span className="ml-1.5 text-xs font-normal text-muted">#{position.tradeNo}</span> : null}</th>
            <td><Pill tone={position.side === "long" ? "positive" : position.side === "short" ? "negative" : "neutral"}><span className="capitalize">{position.side}</span></Pill></td>
            <td className={`text-right ${position.pnlPct !== null && position.pnlPct > 0 ? "text-up" : position.pnlPct !== null && position.pnlPct < 0 ? "text-down" : ""}`}>{formatPct(position.pnlPct)}</td>
          </tr>
        ))}
      </tbody>
    </DataTable>
  );
}

function RestingTable({ orders, analyses }: { orders: RestingOrder[]; analyses: Decision[] }) {
  if (!orders.length) return null;
  return (
    <div className="mt-6">
      <Panel title="Resting orders" icon="clock">
        <DataTable label="Resting orders">
          <thead>
            <tr>
              <th scope="col">Coin</th>
              <th scope="col">Side</th>
              <th scope="col" className="text-right">Limit</th>
              <th scope="col" className="text-right">Stop</th>
              <th scope="col">Expires</th>
              <th scope="col">Analysis</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((order) => {
              const analysis = analysisOf(analyses, order.analysisId);
              return (
                <tr key={`${order.pair}-${order.txid || order.limit}`}>
                  <th scope="row" className="font-semibold">{order.symbol}</th>
                  <td className={`capitalize ${sideClass(order.side)}`}>{order.side}</td>
                  <td className="text-right">{formatPrice(order.limit)}</td>
                  <td className="text-right">{formatPrice(order.stop)}</td>
                  <td className="text-muted">{formatWhen(order.expiresAt)}</td>
                  <td className="font-mono text-xs">
                    {analysis ? (
                      <Link href={analysisHref(analysis.analysisNo, analysis.executionId)} className="text-link">
                        {analysisLabel(analysis.analysisNo)}
                      </Link>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </DataTable>
      </Panel>
    </div>
  );
}

function HoldingTable({ holdings, accountName, broker = false }: { holdings: Holding[]; accountName: string; broker?: boolean }) {
  if (!holdings.length) return <Empty>{broker ? "No open broker positions." : "No coins on this account."}</Empty>;
  return (
    <DataTable label={`${accountName} holdings`}>
      <thead>
        <tr>
          <th scope="col">{broker ? "Instrument" : "Coin"}</th>
          <th scope="col">Side</th>
          <th scope="col" className="text-right">Amount</th>
          {broker ? <>
            <th scope="col" className="text-right">Price per share</th>
            <th scope="col" className="text-right">Trading 212 wallet value</th>
          </> : null}
          <th scope="col" className="text-right">EUR</th>
          <th scope="col" className="text-right">USDC</th>
        </tr>
      </thead>
      <tbody>
        {holdings.map((holding, index) => (
          <tr key={`${holding.exchangeId}-${holding.symbol}-${holding.side}-${index}`}>
            <th scope="row" className="font-semibold">{holding.symbol}</th>
            <td className={`capitalize ${sideClass(holding.side)}`}>{holding.side}</td>
            <td className="text-right">{formatAmount(holding.amount)}</td>
            {broker ? <>
              <td className="text-right">{holding.broker?.price != null && holding.broker.priceCurrency ? `${formatPrice(holding.broker.price)} ${holding.broker.priceCurrency}` : "—"}</td>
              <td className="text-right">{holding.broker?.value != null && holding.broker.currency ? `${formatUsdc(holding.broker.value)} ${holding.broker.currency}` : "—"}</td>
            </> : null}
            <td className="text-right">{formatUsdc(holding.valueEur)}</td>
            <td className="text-right">{formatUsdc(holding.valueUsdc)}</td>
          </tr>
        ))}
      </tbody>
    </DataTable>
  );
}

export function PositionsPage() {
  const { state } = useDesk();
  if (!state) return <p className="text-sm text-muted">Loading the desk…</p>;
  return (
    <>
      <PageTitle title="Open positions" eyebrow="Portfolio" />
      <div className="mb-6">
        <Panel title="Exchange balances" icon="wallet"><WealthTable wealth={state.wealth} /></Panel>
      </div>
      <div className="space-y-8">
        {state.wealth.exchanges.map((account) => {
          const trades = state.positions.filter((position) => position.exchangeId === account.id);
          const holdings = state.wealth.holdings.filter((holding) => holding.exchangeId === account.id);
          return (
            <section key={account.id}>
              <div className="mb-3 flex items-center gap-2.5">
                <ExchangeMark id={account.id} />
                <div>
                  <h2 className="font-semibold">{account.name} · {account.id === "kraken" ? "Orbit trades" : "Holdings"}</h2>
                  <p className="text-xs text-muted">{formatUsdc(account.eur)} EUR · {formatUsdc(account.usdc)} USDC</p>
                  <p className={`text-xs ${account.error && !account.broker ? "text-down" : "text-muted"}`}>{account.broker ? <BrokerSource account={account} /> : account.error || account.source}</p>
                </div>
              </div>
              {account.id === "kraken" ? (
                <div className="space-y-4">
                  {trades.map((position) => {
                    const analysis = analysisOf(state.analyses, position.analysisId);
                    return (
                      <article key={position.tradeId} className="surface p-4">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <h3 className="text-sm font-medium">
                            {position.symbol} <span className={`capitalize ${sideClass(position.side)}`}>{position.side}</span>
                          </h3>
                          <p className="font-mono text-xs text-muted">
                            {position.tradeNo ? `#${position.tradeNo}` : "New"}
                            {position.setupType ? ` · ${setupLabel(position.setupType)}` : ""}
                            {position.openedAt ? ` · ${formatWhen(position.openedAt)}` : ""}
                          </p>
                        </div>
                        <p className="mt-2 font-mono text-xs text-muted">
                          Entry {formatPrice(position.entry)} · stop {formatPrice(position.stop)} · target {formatPrice(position.target)} · now {formatPct(position.pnlPct)} · {formatR(position.r)}
                        </p>
                        {position.line ? <p className="mt-3 text-sm leading-6 text-muted">{position.line}</p> : null}
                        {position.thesis ? <p className="mt-2 text-sm leading-6">{position.thesis}</p> : null}
                        {analysis ? <Link className="inline-link mt-2" href={analysisHref(analysis.analysisNo, analysis.executionId)}>Analysis {analysisLabel(analysis.analysisNo)}</Link> : null}
                      </article>
                    );
                  })}
                  {trades.length === 0 ? (
                    <div className="surface p-4">
                      <Empty>No open Orbit trades.</Empty>
                    </div>
                  ) : null}
                </div>
              ) : (
                account.broker && !account.broker.positionsRead ? null : (
                  <div className="surface p-4">
                    <HoldingTable holdings={holdings} accountName={account.name} broker={Boolean(account.broker)} />
                  </div>
                )
              )}
            </section>
          );
        })}
      </div>
      <RestingTable orders={state.resting} analyses={state.analyses} />
    </>
  );
}
