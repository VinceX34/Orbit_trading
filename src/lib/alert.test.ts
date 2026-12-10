import assert from "node:assert/strict";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import test from "node:test";
import { alertRuntimeSource } from "./alert-runtime.ts";
import { alertCode, buildAlertWorkflow, sameAlertWorkflow } from "./alert-workflow.ts";
import { parsePercent } from "./percents.ts";

type Runtime = ReturnType<typeof loadRuntime>;

function loadRuntime() {
  const crypto = { createHash, createHmac, timingSafeEqual };
  const create = new Function(`${alertRuntimeSource}\nreturn createAlertRuntime;`)() as (crypto: typeof crypto) => {
    handle: (raw: unknown, config: { token: string; exchangeId?: string; openPct?: number; closePct?: number; flows?: string; percents?: string }, keys: Record<string, { key: string; secret: string; passphrase?: string } | null>, fetchImpl: typeof fetch, nonce: string) => Promise<Record<string, unknown>>;
    symbolFromTicker: (raw: string) => string | null;
    plan: (input: Record<string, unknown>) => { action: string; quoteAmount: number; amount: number; percent: number; reason: string };
  };
  return create(crypto);
}

const secret = Buffer.from("test-secret").toString("base64");

function callsOf(balance: { symbol: string; available: string; inOrder: string }[] = [{ symbol: "EUR", available: "10000", inOrder: "0" }]) {
  const calls: { url: string; method: string; body?: string }[] = [];
  const fetchImpl = (async (url: string, init?: RequestInit) => {
    const method = init?.method || "GET";
    const body = typeof init?.body === "string" ? init.body : "";
    calls.push({ url: String(url), method, body });
    if (String(url).includes("USDCEUR")) return json({ result: { USDCEUR: { c: ["0.92", "1"] } } });
    if (String(url).includes("api.bitvavo.com/v2/ticker/price")) {
      return json([
        { market: "BTC-EUR", price: "50000" },
        { market: "USDC-EUR", price: "0.92" },
      ]);
    }
    if (String(url).includes("api.kraken.com/0/public/Ticker")) return json({ result: { XXBTZUSDC: { c: ["54000", "1"] } } });
    if (String(url).includes("/v2/balance")) return json(balance);
    if (String(url).includes("/v2/order")) return json({ orderId: "bitvavo-1" });
    if (String(url).includes("/0/private/Balance")) return json({ error: [], result: { USDC: "1000", XXBT: "0.5" } });
    if (String(url).includes("/0/private/AddOrder")) {
      if (body.includes("viqc")) return json({ error: ["EOrder:Invalid volume"], result: {} }, false);
      return json({ error: [], result: { txid: ["kraken-1"] } });
    }
    return json({ error: "missing" }, false);
  }) as typeof fetch;
  return { calls, fetchImpl };
}

function json(body: unknown, ok = true) {
  return { ok, status: ok ? 200 : 400, json: async () => body };
}

test("tickers and percents", () => {
  const runtime = loadRuntime();
  assert.equal(runtime.symbolFromTicker("BINANCE:BTCUSDT"), "BTC");
  assert.equal(runtime.symbolFromTicker("BTC-EUR"), "BTC");
  assert.equal(runtime.symbolFromTicker("XBTUSDC"), "BTC");
  assert.equal(runtime.symbolFromTicker("BITVAVO:ETH-EUR"), "ETH");
  assert.equal(parsePercent("20"), 20);
  assert.equal(parsePercent(50), 50);
  assert.equal(parsePercent(0), null);
  assert.equal(parsePercent(101), null);
  assert.equal(parsePercent(20.5), null);
  const open = runtime.plan({ side: "open", openPct: 20, closePct: 100, closeOverride: null, totalQuote: 10000, freeQuote: 1500, price: 50000, positionAmount: 0 });
  assert.equal(open.action, "buy");
  assert.equal(open.quoteAmount, 1500 * 0.99);
  const close = runtime.plan({ side: "close", openPct: 20, closePct: 100, closeOverride: 50, totalQuote: 10000, freeQuote: 10000, price: 50000, positionAmount: 1 });
  assert.equal(close.action, "sell");
  assert.equal(close.amount, 0.5);
  const missing = runtime.plan({ side: "close", openPct: 20, closePct: 100, closeOverride: null, totalQuote: 10000, freeQuote: 10000, price: 50000, positionAmount: 0 });
  assert.equal(missing.action, "skip");
});

test("a buy uses the linked exchange and twenty percent of its wealth", async () => {
  const runtime = loadRuntime();
  const { calls, fetchImpl } = callsOf();
  const outcome = await runtime.handle(
    { body: { token: "test-token", symbol: "BINANCE:BTCUSDT", side: "buy", exchange: "kraken" } },
    { token: "test-token", exchangeId: "bitvavo", openPct: 20, closePct: 100 },
    { kraken: null, bitvavo: { key: "key", secret: "secret" }, okx: null },
    fetchImpl,
    "1000",
  );
  assert.equal(outcome.ok, true);
  assert.equal(outcome.exchange, "bitvavo");
  assert.equal(outcome.symbol, "BTC");
  assert.equal(outcome.side, "buy");
  assert.equal(outcome.quoteAmount, 2000);
  const order = calls.find((call) => call.url.includes("/v2/order"));
  assert.ok(order);
  assert.deepEqual(JSON.parse(order.body || "{}"), { market: "BTC-EUR", side: "buy", orderType: "market", amountQuote: "2000" });
  assert.equal(calls.some((call) => call.url.includes("/0/private/")), false);
});

test("a sell closes the alert percent of the coin and a bad token does not call out", async () => {
  const runtime = loadRuntime();
  const sell = callsOf([
    { symbol: "EUR", available: "1000", inOrder: "0" },
    { symbol: "BTC", available: "1", inOrder: "0" },
  ]);
  const outcome = await runtime.handle(
    { body: { token: "test-token", ticker: "BTC-EUR", side: "sell", closePct: 50 } },
    { token: "test-token", exchangeId: "bitvavo", openPct: 20, closePct: 100 },
    { kraken: null, bitvavo: { key: "key", secret: "secret" }, okx: null },
    sell.fetchImpl,
    "1000",
  );
  assert.equal(outcome.ok, true);
  assert.equal(outcome.side, "sell");
  assert.equal(outcome.amount, 0.5);
  const order = sell.calls.find((call) => call.url.includes("/v2/order"));
  assert.deepEqual(JSON.parse(order?.body || "{}"), { market: "BTC-EUR", side: "sell", orderType: "market", amount: "0.5" });

  const rejected = callsOf();
  const blocked = await runtime.handle(
    { body: { token: "nope", symbol: "BTC", side: "buy" } },
    { token: "test-token", exchangeId: "bitvavo", openPct: 20, closePct: 100 },
    { kraken: null, bitvavo: { key: "key", secret: "secret" }, okx: null },
    rejected.fetchImpl,
    "1000",
  );
  assert.equal(blocked.ok, false);
  assert.equal(blocked.reason, "Rejected.");
  assert.equal(rejected.calls.length, 0);

  const short = await runtime.handle(
    { body: { token: "test-token", symbol: "BTC", side: "short" } },
    { token: "test-token", exchangeId: "bitvavo", openPct: 20, closePct: 100 },
    { kraken: null, bitvavo: { key: "key", secret: "secret" }, okx: null },
    callsOf().fetchImpl,
    "1000",
  );
  assert.equal(short.ok, false);
  assert.match(String(short.reason), /Orbit/);
});

test("kraken falls back from quote volume to base volume", async () => {
  const runtime = loadRuntime();
  const { calls, fetchImpl } = callsOf();
  const outcome = await runtime.handle(
    { body: { token: "test-token", symbol: "BTC", side: "buy" } },
    { token: "test-token", exchangeId: "kraken", openPct: 20, closePct: 100 },
    { kraken: { key: "key", secret }, bitvavo: null, okx: null },
    fetchImpl,
    "5000",
  );
  assert.equal(outcome.ok, true);
  assert.equal(outcome.orderId, "kraken-1");
  const orders = calls.filter((call) => call.url.includes("/AddOrder"));
  assert.equal(orders.length, 2);
  assert.match(orders[0]?.body || "", /oflags=viqc/);
  assert.doesNotMatch(orders[1]?.body || "", /viqc/);
  assert.match(orders[1]?.body || "", /pair=XBTUSDC/);
});

test("the alert uses the exchange saved on the flow", async () => {
  const runtime = loadRuntime();
  const { calls, fetchImpl } = callsOf();
  const outcome = await runtime.handle(
    { body: { token: "test-token", symbol: "BTC", side: "buy" } },
    {
      token: "test-token",
      exchangeId: "kraken",
      openPct: 20,
      closePct: 100,
      flows: JSON.stringify({ "orbit-kraken": "kraken", tradingview: "bitvavo" }),
      percents: JSON.stringify({ kraken: { openPct: 20, closePct: 100 }, bitvavo: { openPct: 10, closePct: 40 }, okx: { openPct: 20, closePct: 100 } }),
    },
    { kraken: null, bitvavo: { key: "key", secret: "secret" }, okx: null },
    fetchImpl,
    "1000",
  );
  assert.equal(outcome.ok, true);
  assert.equal(outcome.exchange, "bitvavo");
  assert.equal(outcome.quoteAmount, 1000);
  const order = calls.find((call) => call.url.includes("/v2/order"));
  assert.equal(JSON.parse(order?.body || "{}").amountQuote, "1000");
});

test("each alert flow keeps its own exchange", async () => {
  const runtime = loadRuntime();
  const { calls, fetchImpl } = callsOf();
  const outcome = await runtime.handle(
    { body: { token: "test-token", symbol: "BTC", side: "buy" } },
    {
      token: "test-token",
      flowId: "tv-abc",
      exchangeId: "kraken",
      openPct: 20,
      closePct: 100,
      flows: JSON.stringify({ tradingview: "kraken", "tv-abc": "bitvavo" }),
      percents: JSON.stringify({ kraken: { openPct: 20, closePct: 100 }, bitvavo: { openPct: 10, closePct: 40 } }),
    },
    { kraken: null, bitvavo: { key: "key", secret: "secret" }, okx: null },
    fetchImpl,
    "1000",
  );
  assert.equal(outcome.ok, true);
  assert.equal(outcome.exchange, "bitvavo");
  assert.equal(outcome.quoteAmount, 1000);
  const order = calls.find((call) => call.url.includes("/v2/order"));
  assert.equal(JSON.parse(order?.body || "{}").amountQuote, "1000");
});

test("the workflow code parses and keeps the token out of the script", () => {
  const code = alertCode();
  new Function(code);
  assert.equal(code.includes("test-token"), false);
  assert.doesNotMatch(code, /Risk Gate|maxSizePct/);
  assert.match(code, /desk\.flowId/);
  assert.match(code, /desk\.exchangeId/);
  const workflow = buildAlertWorkflow({ token: "test-token", name: "TradingView 2", path: "tv-abc", flowId: "tv-abc", exchangeId: "okx", openPct: 20, closePct: 50, tables: { kraken: "kraken-table" } });
  const place = workflow.nodes.find((node) => node.name === "Place Alert");
  assert.equal((place?.parameters as { jsCode?: string }).jsCode?.includes("test-token"), false);
  const config = workflow.nodes.find((node) => node.name === "Alert Config");
  const assignments = (config?.parameters as { assignments?: { assignments?: { name: string; value: unknown }[] } }).assignments?.assignments || [];
  assert.equal(assignments.find((item) => item.name === "flowId")?.value, "tv-abc");
  assert.equal(assignments.find((item) => item.name === "exchangeId")?.value, "okx");
  assert.equal(assignments.find((item) => item.name === "closePct")?.value, 50);
  const webhook = workflow.nodes.find((node) => node.name === "TradingView");
  assert.equal((webhook?.parameters as { path?: string }).path, "tv-abc");
  assert.equal(workflow.name, "TradingView 2");
  assert.equal(workflow.nodes.some((node) => node.name === "Bitvavo Keys"), false);
  assert.equal(sameAlertWorkflow(workflow, workflow), true);
  const drifted = buildAlertWorkflow({ token: "test-token", name: "TradingView 2", path: "tv-abc", flowId: "tv-abc", exchangeId: "bitvavo", openPct: 20, closePct: 50, tables: { kraken: "kraken-table" } });
  assert.equal(sameAlertWorkflow(workflow, drifted), false);
});
