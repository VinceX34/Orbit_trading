import { ExchangeMark } from "@/components/orbit-icons";
import { DataTable, Empty, Pill } from "@/components/ui";
import { formatUsdc } from "@/lib/format";
import type { WealthState } from "@/lib/types";

function rateLabel(wealth: WealthState) {
  return wealth.eurPerUsdc !== null ? `1 USDC = €${wealth.eurPerUsdc.toFixed(4)}` : "No USDC/EUR rate yet";
}

export function ExchangeCards({ wealth }: { wealth: WealthState }) {
  if (!wealth.exchanges.length) return <Empty>No exchange balances available yet.</Empty>;
  return (
    <>
      <ul className="exchange-grid">
        {wealth.exchanges.map((account) => {
          const eur = formatUsdc(account.eur);
          return (
            <li key={account.id} className="surface exchange-card">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <ExchangeMark id={account.id} />
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold">{account.name}</h3>
                    <p className="text-xs text-muted">{account.quote} quote</p>
                  </div>
                </div>
                {account.error ? <Pill tone="negative" dot>Unavailable</Pill> : account.connected ? <Pill tone="positive" dot>Reported</Pill> : <Pill dot>No balance</Pill>}
              </div>
              <div className="exchange-amounts">
                <p className="text-lg font-semibold tracking-tight">{eur === "—" ? eur : `€${eur}`}</p>
                <p className="text-xs text-muted">{formatUsdc(account.usdc)} USDC</p>
              </div>
              <p className={`mt-1 text-xs leading-5 break-words ${account.error ? "text-down" : "text-muted"}`}>{account.error || account.source}</p>
            </li>
          );
        })}
      </ul>
      <p className="mt-2.5 text-xs leading-5 text-muted">
        {wealth.note ? `${wealth.note.replace(/\.$/, "")} · ` : ""}{rateLabel(wealth)}
      </p>
    </>
  );
}

export function WealthTable({ wealth }: { wealth: WealthState }) {
  return (
    <div>
      <p className="mb-3 text-xs text-muted">
        {wealth.note ? `${wealth.note.replace(/\.$/, "")} · ` : ""}{rateLabel(wealth)}
      </p>
      <DataTable label="Exchange balances">
        <thead>
          <tr>
            <th scope="col">Exchange</th>
            <th scope="col" className="text-right">EUR</th>
            <th scope="col" className="text-right">USDC</th>
            <th scope="col">Source</th>
          </tr>
        </thead>
        <tbody>
          {wealth.exchanges.map((row) => (
            <tr key={row.id}>
              <th scope="row" className="font-semibold">{row.name}</th>
              <td className="text-right">{formatUsdc(row.eur)}</td>
              <td className="text-right">{formatUsdc(row.usdc)}</td>
              <td className={row.error ? "text-down" : "text-muted"}>{row.error || row.source}</td>
            </tr>
          ))}
        </tbody>
      </DataTable>
    </div>
  );
}
