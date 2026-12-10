import type { ExchangeAccount, Holding, WealthState } from "./types";
import { createTrading212Reader } from "./trading212";
import {
  assembleWealth,
  bitvavoAccount,
  bitvavoBalances,
  bitvavoEurPerUsdc,
  bitvavoPrices,
  bitvavoSign,
  krakenEurPerUsdc,
  okxAccount,
  okxBalance,
  okxPositions,
  okxSign,
} from "./wealth";

const timeoutMs = 8000;
const readTrading212 = createTrading212Reader();

function bitvavoKeys(): { key: string; secret: string } | null {
  const key = process.env.BITVAVO_API_KEY?.trim() || "";
  const secret = process.env.BITVAVO_API_SECRET?.trim() || "";
  if (!key || !secret) return null;
  return { key, secret };
}

function okxKeys(): { key: string; secret: string; passphrase: string } | null {
  const key = process.env.OKX_API_KEY?.trim() || "";
  const secret = process.env.OKX_API_SECRET?.trim() || "";
  const passphrase = process.env.OKX_API_PASSPHRASE?.trim() || "";
  if (!key || !secret || !passphrase) return null;
  return { key, secret, passphrase };
}

async function publicJson(url: string): Promise<unknown | null> {
  try {
    const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(timeoutMs) });
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  }
}

async function usdcRate() {
  const kraken = krakenEurPerUsdc(await publicJson("https://api.kraken.com/0/public/Ticker?pair=USDCEUR"));
  if (kraken) return { eurPerUsdc: kraken, source: "Kraken" as const };
  const bitvavo = bitvavoEurPerUsdc(await publicJson("https://api.bitvavo.com/v2/ticker/price?market=USDC-EUR"));
  return bitvavo ? { eurPerUsdc: bitvavo, source: "Bitvavo" as const } : null;
}

type Read = { ok: true; body: unknown } | { ok: false; status: number };

async function bitvavoGet(path: string, keys: { key: string; secret: string }): Promise<Read> {
  const timestamp = Date.now();
  try {
    const response = await fetch(`https://api.bitvavo.com${path}`, {
      headers: {
        "Bitvavo-Access-Key": keys.key,
        "Bitvavo-Access-Signature": bitvavoSign(keys.secret, timestamp, "GET", path),
        "Bitvavo-Access-Timestamp": String(timestamp),
        "Bitvavo-Access-Window": "10000",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) return { ok: false, status: response.status };
    return { ok: true, body: await response.json() };
  } catch {
    return { ok: false, status: 0 };
  }
}

async function okxGet(path: string, keys: { key: string; secret: string; passphrase: string }): Promise<Read> {
  const timestamp = new Date().toISOString();
  try {
    const response = await fetch(`https://www.okx.com${path}`, {
      headers: {
        "OK-ACCESS-KEY": keys.key,
        "OK-ACCESS-SIGN": okxSign(keys.secret, timestamp, "GET", path),
        "OK-ACCESS-TIMESTAMP": timestamp,
        "OK-ACCESS-PASSPHRASE": keys.passphrase,
      },
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) return { ok: false, status: response.status };
    return { ok: true, body: await response.json() };
  } catch {
    return { ok: false, status: 0 };
  }
}

function offline(id: "bitvavo" | "okx", name: string, quote: string, source: string, error: string | null): ExchangeAccount & { holdings: Holding[] } {
  return { id, name, quote, connected: false, source, eur: null, usdc: null, error, holdings: [] };
}

function refused(name: string, status: number): string {
  return status ? `${name} refused the account (${status}).` : `Could not reach ${name}.`;
}

async function readBitvavo(rate: number | null): Promise<ExchangeAccount & { holdings: Holding[] }> {
  const keys = bitvavoKeys();
  if (!keys) return offline("bitvavo", "Bitvavo", "EUR", "Keys not set", null);
  const [balance, prices] = await Promise.all([bitvavoGet("/v2/balance", keys), publicJson("https://api.bitvavo.com/v2/ticker/price")]);
  if (!balance.ok || !Array.isArray(balance.body)) return offline("bitvavo", "Bitvavo", "EUR", "Account", balance.ok ? "Bitvavo refused the account." : refused("Bitvavo", balance.status));
  const account = bitvavoAccount({ balances: bitvavoBalances(balance.body), prices: bitvavoPrices(prices), eurPerUsdc: rate });
  return { id: "bitvavo", name: "Bitvavo", quote: "EUR", connected: true, source: "Account", eur: account.eur, usdc: account.usdc, error: null, holdings: account.holdings };
}

async function readOkx(rate: number | null): Promise<ExchangeAccount & { holdings: Holding[] }> {
  const keys = okxKeys();
  if (!keys) return offline("okx", "OKX", "USDC", "Keys not set", null);
  const [balance, positions] = await Promise.all([okxGet("/api/v5/account/balance", keys), okxGet("/api/v5/account/positions", keys)]);
  if (!balance.ok) return offline("okx", "OKX", "USDC", "Account", refused("OKX", balance.status));
  const parsed = okxBalance(balance.body);
  if (!parsed) return offline("okx", "OKX", "USDC", "Account", "OKX refused the account.");
  const rows = positions.ok ? okxPositions(positions.body) : [];
  const account = okxAccount({ totalEq: parsed.totalEq, details: parsed.details, positions: rows, eurPerUsdc: rate });
  return {
    id: "okx",
    name: "OKX",
    quote: "USDC",
    connected: true,
    source: "Account · USD as USDC",
    eur: account.eur,
    usdc: account.usdc,
    error: positions.ok ? null : "Could not read OKX positions.",
    holdings: account.holdings,
  };
}

export async function loadWealth(krakenUsdc: number | null): Promise<WealthState> {
  const quote = usdcRate();
  const broker = readTrading212(quote).catch(() => null);
  try {
    const rate = (await quote)?.eurPerUsdc ?? null;
    const [bitvavo, okx] = await Promise.all([readBitvavo(rate), readOkx(rate)]);
    return assembleWealth({ eurPerUsdc: rate, krakenUsdc, bitvavo, okx, trading212: await broker });
  } catch {
    return assembleWealth({
      eurPerUsdc: null,
      krakenUsdc,
      bitvavo: offline("bitvavo", "Bitvavo", "EUR", "Account", "Could not read Bitvavo."),
      okx: offline("okx", "OKX", "USDC", "Account", "Could not read OKX."),
      trading212: await broker,
    });
  }
}
