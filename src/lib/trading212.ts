import { Buffer } from "node:buffer";
import type { ExchangeAccount, Holding } from "./types";

type Broker = ExchangeAccount & { broker: NonNullable<ExchangeAccount["broker"]>; holdings: Holding[] };
type UsdcRate = { eurPerUsdc: number; source: "Kraken" | "Bitvavo" };
type Fx = { date: string; rates: Map<string, number> };
type Mode = "live" | "demo";
type Read = { body: unknown; error: null } | { error: string };

const bases = {
  live: "https://live.trading212.com/api/v0/equity",
  demo: "https://demo.trading212.com/api/v0/equity",
};
const ecbUrl = "https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml";
const timeoutMs = 4000;

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" ? value as Record<string, unknown> : {};
}

function number(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function currency(value: unknown): string | null {
  return typeof value === "string" && /^[A-Z]{3}$/.test(value) ? value : null;
}

function account(body: unknown) {
  const row = record(body);
  const quote = currency(row.currency);
  const total = number(row.totalValue);
  const availableCash = number(record(row.cash).availableToTrade);
  return quote && total !== null && availableCash !== null ? { quote, total, availableCash } : null;
}

function positions(body: unknown) {
  if (!Array.isArray(body)) return null;
  const rows = [];
  for (const item of body) {
    const row = record(item);
    const instrument = record(row.instrument);
    const wallet = record(row.walletImpact);
    const amount = number(row.quantity);
    if (typeof instrument.ticker !== "string" || !instrument.ticker.trim() || amount === null) return null;
    if (amount === 0) continue;
    const quote = currency(wallet.currency);
    rows.push({
      ticker: instrument.ticker,
      amount,
      currency: quote,
      value: quote === null ? null : number(wallet.currentValue),
      priceCurrency: currency(instrument.currency),
      price: number(row.currentPrice),
    });
  }
  return rows;
}

// ECB daily XML: each rate is units of foreign currency per EUR.
export function ecbRates(xml: string, now = Date.now()): Fx | null {
  const asOf = xml.match(/<Cube\s+time=['"](\d{4}-\d{2}-\d{2})['"]\s*>/)?.[1];
  if (!asOf) return null;
  const age = now - Date.parse(asOf);
  if (!Number.isFinite(age) || age < 0 || age > 7 * 86400_000) return null;
  const rates = new Map<string, number>();
  for (const [, code, amount] of xml.matchAll(/<Cube\s+currency=['"]([A-Z]{3})['"]\s+rate=['"](\d+(?:\.\d+)?)['"]\s*\/>/g)) {
    const rate = Number(amount);
    if (rate > 0 && Number.isFinite(rate)) rates.set(code, rate);
  }
  return rates.size ? { date: asOf, rates } : null;
}

function equivalents(value: number | null, quote: string | null, fx: Fx | null, usdc: UsdcRate | null) {
  const rate = quote === "EUR" ? 1 : quote ? fx?.rates.get(quote) : undefined;
  const eur = value !== null && rate !== undefined ? number(value / rate) : null;
  return { eur, usdc: eur !== null && usdc && usdc.eurPerUsdc > 0 ? number(eur / usdc.eurPerUsdc) : null };
}

function shell(mode: Mode | null, error: string | null): Broker {
  return {
    id: "trading212",
    name: "Trading 212",
    quote: "",
    connected: false,
    source: `Trading 212${mode ? ` · ${mode}` : ""} · read-only`,
    eur: null,
    usdc: null,
    error,
    holdings: [],
    broker: { mode, total: null, availableCash: null, positionsRead: false, positionsError: null },
  };
}

async function get(fetcher: typeof fetch, url: string, authorization: string): Promise<Read> {
  try {
    const response = await fetcher(url, {
      method: "GET",
      headers: { Authorization: authorization },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) return { error: `HTTP ${response.status}` };
    return { body: await response.json(), error: null };
  } catch {
    return { error: "request failed" };
  }
}

async function readEcb(fetcher: typeof fetch): Promise<Fx | null> {
  try {
    const response = await fetcher(ecbUrl, { next: { revalidate: 3600 }, signal: AbortSignal.timeout(timeoutMs) });
    return response.ok ? ecbRates(await response.text()) : null;
  } catch {
    return null;
  }
}

export function createTrading212Reader(fetcher: typeof fetch = (...args) => fetch(...args)) {
  async function snapshot(mode: Mode, authorization: string) {
    const [summary, portfolio] = await Promise.all([
      get(fetcher, `${bases[mode]}/account/summary`, authorization),
      get(fetcher, `${bases[mode]}/positions`, authorization),
    ]);
    const balance = summary.error === null ? account(summary.body) : null;
    const rows = portfolio.error === null ? positions(portfolio.body) : null;
    return {
      balance,
      rows,
      balanceError: balance ? null : `Trading 212 balance unavailable (${summary.error ?? "invalid response"}).`,
      positionsError: rows ? null : `Trading 212 positions unavailable (${portfolio.error ?? "invalid response"}).`,
    };
  }

  // The summary endpoint allows one read per five seconds per account.
  // Coalesce overlapping desk refreshes without persisting private data in Next's cache.
  let recent: {
    mode: Mode;
    authorization: string;
    expires: number;
    promise: ReturnType<typeof snapshot>;
  } | undefined;

  return async (rate: Promise<UsdcRate | null>, env: Record<string, string | undefined> = process.env): Promise<Broker | null> => {
    const combined = env.TRADING212_CREDENTIALS;
    let key = env.TRADING212_API_KEY?.trim();
    let secret = env.TRADING212_API_SECRET?.trim();
    const mode = env.TRADING212_ENV?.trim() || "live";
    if (combined === undefined && key === undefined && secret === undefined) return null;
    if (mode !== "live" && mode !== "demo") return shell(null, "Trading 212 mode must be live or demo.");
    if (combined !== undefined) {
      const separator = combined.indexOf(":");
      key = separator < 0 ? "" : combined.slice(0, separator).trim();
      secret = separator < 0 ? "" : combined.slice(separator + 1).trim();
    }
    if (!key || !secret || /[:\s]/.test(key) || /\s/.test(secret)) {
      return shell(mode, combined !== undefined
        ? "TRADING212_CREDENTIALS must contain an API key and secret separated by a colon."
        : "Trading 212 requires both a valid API key and secret.");
    }

    const authorization = `Basic ${Buffer.from(`${key}:${secret}`).toString("base64")}`;
    if (!recent || recent.mode !== mode || recent.authorization !== authorization || recent.expires <= Date.now()) {
      recent = { mode, authorization, expires: Date.now() + 5000, promise: snapshot(mode, authorization) };
    }
    const { balance, rows, balanceError, positionsError } = await recent.promise;
    const currencies = new Set(rows?.flatMap((row) => row.currency && row.value !== null ? [row.currency] : []));
    if (balance) currencies.add(balance.quote);
    const [fx, usdc] = await Promise.all([
      [...currencies].some((code) => code !== "EUR") ? readEcb(fetcher) : null,
      rate,
    ]);
    const equity = equivalents(balance?.total ?? null, balance?.quote ?? null, fx, usdc);
    const holdings: Holding[] = (rows ?? []).map(({ ticker, amount, ...broker }) => {
      const { eur, usdc: valueUsdc } = equivalents(broker.value, broker.currency, fx, usdc);
      return { exchangeId: "trading212", symbol: ticker, amount: Math.abs(amount), side: amount < 0 ? "short" : "long", valueEur: eur, valueUsdc, broker };
    });
    const result = shell(mode, balanceError);
    const sources = [result.source];
    if (fx && [...currencies].some((code) => fx.rates.has(code))) sources.push(`ECB reference FX (${fx.date})`);
    if (usdc && (equity.usdc !== null || holdings.some((row) => row.valueUsdc !== null))) sources.push(`${usdc.source} USDC/EUR`);
    return {
      ...result,
      ...equity,
      quote: balance?.quote ?? "",
      connected: balance !== null,
      source: sources.join(" · "),
      holdings,
      broker: { mode, total: balance?.total ?? null, availableCash: balance?.availableCash ?? null, positionsRead: rows !== null, positionsError },
    };
  };
}
