import { createHmac } from "node:crypto";
import type { ExchangeAccount, Holding, WealthState } from "./types";

const stables = new Set(["EUR", "USDC", "USDT", "USD", "DAI"]);

export function bitvavoSign(secret: string, timestamp: number, method: string, path: string, body = ""): string {
  return createHmac("sha256", secret).update(`${timestamp}${method}${path}${body}`).digest("hex");
}

export function okxSign(secret: string, timestamp: string, method: string, path: string, body = ""): string {
  return createHmac("sha256", secret).update(`${timestamp}${method}${path}${body}`).digest("base64");
}

export function krakenEurPerUsdc(body: unknown): number | null {
  if (!body || typeof body !== "object") return null;
  const result = (body as { result?: unknown }).result;
  if (!result || typeof result !== "object") return null;
  const book = result as Record<string, { c?: unknown }>;
  const row = book.USDCEUR || book.USDCZEUR || Object.values(book)[0];
  const last = Array.isArray(row?.c) ? Number(row.c[0]) : NaN;
  return Number.isFinite(last) && last > 0 ? last : null;
}

export function bitvavoEurPerUsdc(body: unknown): number | null {
  const rows = Array.isArray(body) ? body : [body];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const item = row as { market?: unknown; price?: unknown };
    if (item.market !== "USDC-EUR") continue;
    const price = Number(item.price);
    if (Number.isFinite(price) && price > 0) return price;
  }
  return null;
}

export function bitvavoBalances(body: unknown): BalanceRow[] {
  if (!Array.isArray(body)) return [];
  return body.flatMap((row) => {
    if (!row || typeof row !== "object") return [];
    const item = row as { symbol?: unknown; available?: unknown; inOrder?: unknown };
    if (typeof item.symbol !== "string") return [];
    return [{ symbol: item.symbol, available: String(item.available ?? "0"), inOrder: String(item.inOrder ?? "0") }];
  });
}

export function bitvavoPrices(body: unknown): Record<string, number> {
  if (!Array.isArray(body)) return {};
  const prices: Record<string, number> = {};
  for (const row of body) {
    if (!row || typeof row !== "object") continue;
    const item = row as { market?: unknown; price?: unknown };
    if (typeof item.market !== "string") continue;
    const price = Number(item.price);
    if (Number.isFinite(price) && price > 0) prices[item.market] = price;
  }
  return prices;
}

export function okxRows(body: unknown): unknown[] | null {
  if (!body || typeof body !== "object") return null;
  const record = body as { code?: unknown; data?: unknown };
  if (record.code !== undefined && String(record.code) !== "0") return null;
  return Array.isArray(record.data) ? record.data : null;
}

export function okxBalance(body: unknown): { totalEq: string; details: OkxDetail[] } | null {
  const row = okxRows(body)?.[0];
  if (!row || typeof row !== "object") return null;
  const account = row as { totalEq?: unknown; details?: unknown };
  if (typeof account.totalEq !== "string" && typeof account.totalEq !== "number") return null;
  const details = Array.isArray(account.details)
    ? account.details.flatMap((item) => {
        if (!item || typeof item !== "object") return [];
        const detail = item as { ccy?: unknown; eq?: unknown; eqUsd?: unknown };
        if (typeof detail.ccy !== "string") return [];
        return [{ ccy: detail.ccy, eq: String(detail.eq ?? "0"), eqUsd: String(detail.eqUsd ?? "") }];
      })
    : [];
  return { totalEq: String(account.totalEq), details };
}

export function okxPositions(body: unknown): OkxPosition[] {
  const rows = okxRows(body);
  if (!rows) return [];
  return rows.flatMap((row) => {
    if (!row || typeof row !== "object") return [];
    const item = row as { instId?: unknown; pos?: unknown; posSide?: unknown; notionalUsd?: unknown };
    if (typeof item.instId !== "string") return [];
    return [{ instId: item.instId, pos: String(item.pos ?? "0"), posSide: typeof item.posSide === "string" ? item.posSide : undefined, notionalUsd: typeof item.notionalUsd === "string" ? item.notionalUsd : undefined }];
  });
}

export function toUsdc(eur: number | null, eurPerUsdc: number | null): number | null {
  if (eur === null || eurPerUsdc === null || eurPerUsdc <= 0) return null;
  return eur / eurPerUsdc;
}

export function toEur(usdc: number | null, eurPerUsdc: number | null): number | null {
  if (usdc === null || eurPerUsdc === null || eurPerUsdc <= 0) return null;
  return usdc * eurPerUsdc;
}

type BalanceRow = { symbol: string; available: string; inOrder: string };

export function bitvavoAccount(input: {
  balances: BalanceRow[];
  prices: Record<string, number>;
  eurPerUsdc: number | null;
}): { eur: number; usdc: number | null; holdings: Holding[] } {
  let eur = 0;
  const holdings: Holding[] = [];
  for (const row of input.balances) {
    const amount = Number(row.available) + Number(row.inOrder);
    if (!Number.isFinite(amount) || amount === 0) continue;
    if (row.symbol === "EUR") {
      eur += amount;
      continue;
    }
    const market = input.prices[`${row.symbol}-EUR`];
    const valueEur = row.symbol === "USDC" && input.eurPerUsdc !== null ? amount * input.eurPerUsdc : Number.isFinite(market) ? amount * market : null;
    if (valueEur !== null) eur += valueEur;
    if (valueEur !== null && valueEur < 1) continue;
    holdings.push({
      exchangeId: "bitvavo",
      symbol: row.symbol,
      amount,
      side: "spot",
      valueEur,
      valueUsdc: toUsdc(valueEur, input.eurPerUsdc),
    });
  }
  return { eur, usdc: toUsdc(eur, input.eurPerUsdc), holdings };
}

type OkxDetail = { ccy: string; eq: string; eqUsd: string };
type OkxPosition = { instId: string; pos: string; posSide?: string; avgPx?: string; notionalUsd?: string };

export function okxAccount(input: {
  totalEq: string;
  details: OkxDetail[];
  positions: OkxPosition[];
  eurPerUsdc: number | null;
}): { usdc: number | null; eur: number | null; holdings: Holding[] } {
  const usdc = Number(input.totalEq);
  const equity = Number.isFinite(usdc) ? usdc : null;
  const holdings: Holding[] = [];
  for (const row of input.details) {
    if (stables.has(row.ccy)) continue;
    const amount = Number(row.eq);
    const priced = row.eqUsd.trim() === "" ? null : Number(row.eqUsd);
    const valueUsdc = priced !== null && Number.isFinite(priced) ? priced : null;
    if (!Number.isFinite(amount) || amount === 0) continue;
    if (valueUsdc !== null && valueUsdc < 1) continue;
    holdings.push({
      exchangeId: "okx",
      symbol: row.ccy,
      amount,
      side: "spot",
      valueUsdc,
      valueEur: toEur(valueUsdc, input.eurPerUsdc),
    });
  }
  for (const row of input.positions) {
    const amount = Number(row.pos);
    if (!Number.isFinite(amount) || amount === 0) continue;
    const valueUsdc = Number(row.notionalUsd);
    const side = row.posSide === "short" || amount < 0 ? "short" : "long";
    holdings.push({
      exchangeId: "okx",
      symbol: row.instId.split("-")[0] || row.instId,
      amount: Math.abs(amount),
      side,
      valueUsdc: Number.isFinite(valueUsdc) ? Math.abs(valueUsdc) : null,
      valueEur: toEur(Number.isFinite(valueUsdc) ? Math.abs(valueUsdc) : null, input.eurPerUsdc),
    });
  }
  return { usdc: equity, eur: toEur(equity, input.eurPerUsdc), holdings };
}

export function wealthNote(rows: ExchangeAccount[]): string {
  const included = rows.filter((row) => row.eur !== null || row.usdc !== null).map((row) => row.name);
  const missing = rows.filter((row) => row.eur === null && row.usdc === null).map((row) => row.name);
  if (!included.length) return "No exchange has reported a balance yet.";
  if (!missing.length) return included.join(", ");
  return `${included.join(", ")}. ${missing.join(", ")} not in the total.`;
}

export function assembleWealth(input: {
  eurPerUsdc: number | null;
  krakenUsdc: number | null;
  bitvavo: ExchangeAccount & { holdings: Holding[] };
  okx: ExchangeAccount & { holdings: Holding[] };
  trading212?: (ExchangeAccount & { holdings: Holding[] }) | null;
}): WealthState {
  const kraken: ExchangeAccount = {
    id: "kraken",
    name: "Kraken",
    quote: "USDC",
    connected: input.krakenUsdc !== null,
    source: input.krakenUsdc !== null ? "Last Orbit round · desk equity" : "No Orbit round yet",
    usdc: input.krakenUsdc,
    eur: toEur(input.krakenUsdc, input.eurPerUsdc),
    error: null,
  };
  const account = (row: ExchangeAccount): ExchangeAccount => ({
    id: row.id,
    name: row.name,
    quote: row.quote,
    connected: row.connected,
    source: row.source,
    eur: row.eur,
    usdc: row.usdc,
    error: row.error,
    ...(row.broker ? { broker: row.broker } : {}),
  });
  const exchanges = [kraken, account(input.bitvavo), account(input.okx)];
  if (input.trading212) exchanges.push(account(input.trading212));
  const live = exchanges.filter((row) => row.broker?.mode !== "demo");
  const eurRows = live.filter((row) => row.eur !== null);
  const usdcRows = live.filter((row) => row.usdc !== null);
  const note = wealthNote(live);
  const broker = input.trading212;
  const brokerNote = broker?.broker?.mode === "demo" ? "Trading 212 demo is not in the totals."
    : broker?.connected && broker.usdc === null ? `Trading 212 excluded from ${broker.eur === null ? "EUR and USDC" : "USDC"} total due to unavailable FX.`
    : null;
  return {
    eurPerUsdc: input.eurPerUsdc,
    eur: eurRows.length ? eurRows.reduce((sum, row) => sum + (row.eur as number), 0) : null,
    usdc: usdcRows.length ? usdcRows.reduce((sum, row) => sum + (row.usdc as number), 0) : null,
    note: brokerNote ? `${note.replace(/\.$/, "")} · ${brokerNote}` : note,
    exchanges,
    holdings: [...input.bitvavo.holdings, ...input.okx.holdings, ...(broker?.holdings ?? [])],
  };
}

export function emptyWealth(): WealthState {
  return assembleWealth({
    eurPerUsdc: null,
    krakenUsdc: null,
    bitvavo: { id: "bitvavo", name: "Bitvavo", quote: "EUR", connected: false, source: "Keys not set", eur: null, usdc: null, error: null, holdings: [] },
    okx: { id: "okx", name: "OKX", quote: "USDC", connected: false, source: "Keys not set", eur: null, usdc: null, error: null, holdings: [] },
  });
}
