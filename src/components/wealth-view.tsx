import { formatUsdc } from "@/lib/format";
import type { WealthState } from "@/lib/types";

export function WealthTable({ wealth }: { wealth: WealthState }) {
  const rate = wealth.eurPerUsdc !== null ? `1 USDC = €${wealth.eurPerUsdc.toFixed(4)}` : "No USDC/EUR rate yet";
  return (
    <div>
      <p className="mb-3 text-xs text-muted">
        {wealth.note.endsWith(".") ? wealth.note : `${wealth.note}.`} {rate}.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] text-left text-sm">
          <thead className="text-xs text-muted">
            <tr>
              <th className="py-1 pr-3 font-normal">Exchange</th>
              <th className="py-1 pr-3 font-normal">EUR</th>
              <th className="py-1 pr-3 font-normal">USDC</th>
              <th className="py-1 font-normal">Source</th>
            </tr>
          </thead>
          <tbody>
            {wealth.exchanges.map((row) => (
              <tr key={row.id} className="border-t border-line">
                <td className="py-2 pr-3">{row.name}</td>
                <td className="py-2 pr-3 font-mono text-xs">{formatUsdc(row.eur)}</td>
                <td className="py-2 pr-3 font-mono text-xs">{formatUsdc(row.usdc)}</td>
                <td className="py-2 text-xs text-muted">{row.error || row.source}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
